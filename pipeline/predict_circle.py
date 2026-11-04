"""Tree-state overlay for one permit circle.

Usage: python predict_circle.py --id 12345 --lon 27.138 --lat 57.697 --radius-km 3 --out public/tree-cover

Writes OUT/<id>/overlay.png (RGBA, EPSG:4326) and OUT/<id>/meta.json. Picks the newest clear June-August
scene and classifies every 10 m pixel as
open / young / mature. Screening estimate only: see README "Tree cover".
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re

import joblib
import numpy as np
import rasterio
from scipy import ndimage
from rasterio.transform import from_bounds as tf_from_bounds
from rasterio.warp import Resampling, calculate_default_transform, reproject, transform as rtransform, transform_geom

import treecover as tc

HERE = os.path.dirname(os.path.abspath(__file__))
COLORS = {0: (255, 60, 40, 205), 1: (190, 205, 60, 150), 2: (20, 150, 50, 110)}  # open, young, mature
# Bump when a result file changes or was wrong: the server then recomputes results with an older schema instead of reusing them.
RESULT_SCHEMA = 2
MIN_NOTICE_PX = 30  # under 0.3 ha of usable pixels a notice's open share is too noisy to use


def safe_id(pid: str) -> str:
    """Directory name for a notice id; src/services/treeCover.ts applies the same rule."""
    return re.sub(r"[^A-Za-z0-9._-]", "_", pid)


def default_year(today: dt.date) -> int:
    return today.year if today >= dt.date(today.year, 7, 1) else today.year - 1


def pick_scene(lon: float, lat: float, year: int, half_km: float, scene_id: str | None, max_bad: float = 0.10, max_empty: float = 0.15, tries: int = 5 if os.environ.get("EKO_FAST") else 12):
    """Newest scene whose window is clear. Candidates are the `tries` lowest-cloud scenes from the STAC search.
    A circle on a tile edge has empty pixels (no mosaicking yet): allowed up to max_empty and left unclassified."""
    items = tc.search_scenes(lon, lat, f"{year}-06-01", f"{year}-08-31")
    pool = [i for i in items if i["id"] == scene_id] if scene_id else items  # `items` stays whole: neighbours are needed later
    cands = sorted(pool, key=lambda i: i["properties"].get("eo:cloud_cover", 100))[:tries]
    good = []
    for it in cands:
        try:
            wd = tc.scene_window(it, lon, lat, half_km)
            scl = tc.read_scl(it, wd)
        except Exception as e:  # unreadable COG: try the next scene
            print("skip", it["id"], e)
            continue
        bad, empty = tc.bad_share(scl), float((scl == 0).mean())
        if empty < max_empty and bad - empty < max_bad:
            good.append((it["properties"]["datetime"], it, wd, scl, bad))
    if not good:
        raise SystemExit(f"no clear June-August {year} scene over {lon:.4f},{lat:.4f}")
    _, it, wd, scl, bad = max(good, key=lambda g: g[0])
    return it, wd, scl, bad, items


def write_overlay(path: str, cls: np.ndarray, wd: tc.Window2D) -> list[list[float]]:
    """Reproject the class raster to lon/lat and write a transparent RGBA PNG. Returns [[south, west], [north, east]]."""
    left, bottom, right, top = wd.bounds
    dst_tf, w, h = calculate_default_transform(wd.crs, "EPSG:4326", wd.w, wd.h, left, bottom, right, top)
    out = np.full((h, w), 255, np.uint8)
    reproject(cls, out, src_transform=wd.transform, src_crs=wd.crs, dst_transform=dst_tf, dst_crs="EPSG:4326", resampling=Resampling.nearest, src_nodata=255, dst_nodata=255)
    rgba = np.zeros((4, h, w), np.uint8)
    for k, c in COLORS.items():
        m = out == k
        for b in range(4):
            rgba[b][m] = c[b]
    with rasterio.open(path, "w", driver="PNG", height=h, width=w, count=4, dtype="uint8") as d:
        d.write(rgba)
    west, north = dst_tf * (0, 0)
    east, south = dst_tf * (w, h)
    return [[south, west], [north, east]]


def _epsg(item: dict):
    p = item["properties"]
    return p.get("proj:epsg") or p.get("proj:code")


def fill_from_neighbours(stack: np.ndarray, scl: np.ndarray, item: dict, found: list[dict], wd: tc.Window2D):
    """A circle on an image border has no-data strips; the same pass over the neighbouring tile (same day, same map
    projection, so the pixel grids line up) has them. Returns the filled arrays and the ids of the tiles used."""
    day = item["properties"]["datetime"][:10]
    used: list[str] = []
    for other in found:
        if other["id"] == item["id"] or other["properties"]["datetime"][:10] != day or _epsg(other) != _epsg(item):
            continue
        hole = stack[..., 3] <= 0
        if hole.mean() < 0.005:
            break
        try:
            s2, sc2 = tc.read_stack(other, wd), tc.read_scl(other, wd)
        except Exception as e:  # neighbour not readable: the strip just stays unclassified
            print("neighbour tile unreadable", other["id"], e)
            continue
        take = hole & (s2[..., 3] > 0)
        if take.any():
            stack[take] = s2[take]
            scl[take] = sc2[take]
            used.append(other["id"])
    return stack, scl, used


LAYER_COLORS = {
    # Strong colours: the imagery underneath is dark forest, so a faint green disappears into it.
    "trees": (70, 235, 100, 150),
    "open_notice": (255, 140, 0, 240),   # open land inside a notice since 2018
    "open_free": (255, 30, 60, 240),     # open land with no notice: older cuts, natural openings, or model errors
    "outlines": (255, 240, 0, 255),      # outline of all notices since 2018, two pixels wide
}


def edge(m: np.ndarray) -> np.ndarray:
    """One-pixel border of a boolean mask."""
    inner = m.copy()
    for ax in (0, 1):
        inner &= np.roll(m, 1, ax) & np.roll(m, -1, ax)
    return m & ~inner


def write_mask_layers(out_dir: str, masks: dict[str, np.ndarray], wd: tc.Window2D) -> dict[str, str]:
    """One transparent PNG per mask, all on the same lon/lat grid as overlay.png so the UI can toggle them separately."""
    left, bottom, right, top = wd.bounds
    dst_tf, w, h = calculate_default_transform(wd.crs, "EPSG:4326", wd.w, wd.h, left, bottom, right, top)
    files = {}
    for name, mask in masks.items():
        # float with a -1 sentinel: independent of how a GDAL version treats a 0/1 uint8 raster and its nodata
        out = np.full((h, w), -1.0, np.float32)
        reproject(mask.astype(np.float32), out, src_transform=wd.transform, src_crs=wd.crs, dst_transform=dst_tf, dst_crs="EPSG:4326", resampling=Resampling.nearest, src_nodata=-1.0, dst_nodata=-1.0)
        rgba = np.zeros((4, h, w), np.uint8)
        on = out > 0.5
        for b in range(4):
            rgba[b][on] = LAYER_COLORS[name][b]
        fn = f"layer_{name}.png"
        with rasterio.open(os.path.join(out_dir, fn), "w", driver="PNG", height=h, width=w, count=4, dtype="uint8") as d:
            d.write(rgba)
        files[name] = fn
    return files


def run(pid: str, lon: float, lat: float, radius_km: float, out_dir: str, year: int | None, scene_id: str | None, model_path: str) -> dict:
    pid = safe_id(pid)
    os.makedirs(os.path.join(out_dir, pid), exist_ok=True)

    def report(percent: int, label: str, state: str = "running") -> None:
        """progress.json is polled by the UI; written atomically so a poll never sees half a file."""
        path = os.path.join(out_dir, pid, "progress.json")
        json.dump({"state": state, "percent": percent, "label": label}, open(path + ".tmp", "w"))
        os.replace(path + ".tmp", path)

    report(3, "Loading model")
    bundle = joblib.load(model_path)
    year = year or default_year(dt.date.today())
    half_km = radius_km + 0.6
    report(10, "Searching for a clear satellite image")
    item, wd, scl, bad, found = pick_scene(lon, lat, year, half_km, scene_id)
    report(35, f"Downloading image from {item['properties']['datetime'][:10]}")
    stack = tc.read_stack(item, wd)
    stack, scl, extra_tiles = fill_from_neighbours(stack, scl, item, found, wd)
    bad = tc.bad_share(scl)
    report(60, "Reading the height map")
    ok = ~np.isin(scl, tc.BAD_SCL) & (stack[..., 3] > 0)

    # Forest at the height survey (nDSM >= 6 m); fields, bogs and water stay uncoloured. No per-scene calibration:
    # it did not beat raw imagery on held-out data (see README), and a common drift mostly cancels when circles are
    # ranked against a baseline made with the same model and imagery year.
    forest = None
    try:
        half_nd = min(max(tc.ANCHOR_HALF_KM, radius_km + 0.2), 5.2)
        nd = tc.fetch_ndsm(lon, lat, half_km=half_nd, px=min(4000, int(half_nd * 1000)))
        forest = (tc.to_scene_grid(nd["cls"] >= 2, nd["transform"], wd) >= 0.5) & (tc.to_scene_grid(nd["cls"] >= 0, nd["transform"], wd) > 0.9)
    except Exception as e:
        print("forest mask unavailable:", e)

    report(80, "Classifying trees and open land")
    X = tc.features(stack)
    pred = bundle["model"].predict(X.reshape(-1, X.shape[-1])).reshape(wd.h, wd.w).astype(np.uint8)

    (cx,), (cy,) = rtransform("EPSG:4326", wd.crs, [lon], [lat])
    rows, cols = np.mgrid[0:wd.h, 0:wd.w]
    xs, ys = wd.transform * (cols + 0.5, rows + 0.5)
    in_circle = (xs - cx) ** 2 + (ys - cy) ** 2 <= (radius_km * 1000) ** 2
    valid = in_circle & ok & (forest if forest is not None else True)
    cls = np.where(valid, pred, 255).astype(np.uint8)

    # Per notice: how much of its polygon is open now, and where valid final-felling notices still stand under trees.
    report(88, "Checking forest notices against the image")
    image_date = item["properties"]["datetime"][:10]
    notice_stats: dict[str, dict] = {}
    pend = {k: np.zeros((wd.h, wd.w), bool) for k in ("final", "final_after", "thin")}
    any_notice = np.zeros((wd.h, wd.w), bool)  # union of every valid and archived notice since 2018
    try:
        for kind, f in tc.fetch_notices(lon, lat, half_km):
            p = f["properties"]
            try:
                pw = tc.polygon_window(transform_geom("EPSG:4326", wd.crs, f["geometry"]), wd)
            except Exception:
                continue
            if pw is None:
                continue
            rs, cs, pm = pw
            any_notice[rs, cs] |= pm
            usable = pm & ok[rs, cs]
            if int(usable.sum()) >= MIN_NOTICE_PX:
                notice_stats[str(p.get("teatise_nr"))] = {"open": round(float((pred[rs, cs][usable] == 0).mean()), 3), "px": int(usable.sum())}
            if kind == "valid":
                treed = usable & (pred[rs, cs] >= 1)
                code, date = p.get("too_kood"), str(p.get("otsus_kinnitatud_kp") or "")[:10]
                if code in tc.FINAL_FELLING:
                    pend["final"][rs, cs] |= treed
                    if date > image_date:
                        pend["final_after"][rs, cs] |= treed
                elif code in ("HR", "RR"):
                    pend["thin"][rs, cs] |= treed
    except Exception as e:  # WFS down: the map still works, only the notice figures are missing
        print("notices unavailable:", e)

    report(92, "Drawing the map")
    bounds = write_overlay(os.path.join(out_dir, pid, "overlay.png"), cls, wd)
    json.dump(notice_stats, open(os.path.join(out_dir, pid, "notices.json"), "w"))
    layers: dict[str, str] = {}
    try:  # separate toggleable layers; a failure here must not lose the rest of the result
        if os.environ.get("EKO_FAST"):  # baseline runs only need the numbers
            raise RuntimeError("skipped in fast mode")
        layers = write_mask_layers(os.path.join(out_dir, pid), {
            "trees": valid & (pred >= 1),
            "open_notice": valid & (pred == 0) & any_notice,
            "open_free": valid & (pred == 0) & ~any_notice,
            "outlines": ndimage.binary_dilation(edge(any_notice)) & in_circle,
        }, wd)
    except Exception as e:
        print("layer images failed:", e)
    n = max(int(valid.sum()), 1)
    # Shares for every radius the UI slider offers, so the popup can follow the slider without recomputing.
    d2 = (xs - cx) ** 2 + (ys - cy) ** 2
    by_radius = {}
    for r in np.arange(0.5, radius_km + 1e-6, 0.5):
        m = valid & (d2 <= (r * 1000) ** 2)
        k = max(int(m.sum()), 1)
        circle_px = max(int((in_circle & (d2 <= (r * 1000) ** 2)).sum()), 1)
        by_radius[f"{r:g}"] = {
            "forestHa": round(int(m.sum()) / 100, 1),
            **{tc.CLASS_NAMES[c]: round(float((cls[m] == c).sum()) / k, 4) for c in range(3)},
            # share of the whole circle (not just forest) that is mature forest / forest that is now open
            "matureOfCircle": round(float((cls[m] == 2).sum()) / circle_px, 4),
            "openOfCircle": round(float((cls[m] == 0).sum()) / circle_px, 4),
            # Valid notices that have not been cut yet (trees still standing), counted once where they overlap.
            # "AfterImage" = approved after the image date, so it cannot be cut yet.
            "pendingFinalHa": round(float((pend["final"] & m).sum()) / 100, 1),
            "pendingFinalAfterImageHa": round(float((pend["final_after"] & m).sum()) / 100, 1),
            "pendingThinHa": round(float((pend["thin"] & ~pend["final"] & m).sum()) / 100, 1),
        }
    props = item["properties"]
    meta = {
        "schema": RESULT_SCHEMA, "id": pid, "lon": lon, "lat": lat, "radiusKm": radius_km, "bounds": bounds,
        "scene": {"id": item["id"], "date": props["datetime"][:10], "platform": props.get("platform"), "baseline": props.get("s2:processing_baseline"),
                  "cloudCover": props.get("eo:cloud_cover"), "maskedShare": round(bad, 3), "alsoUsedTiles": extra_tiles},
        "model": {"version": bundle["version"], "calibrated": False},
        "shares": {tc.CLASS_NAMES[k]: round(float((cls[valid] == k).sum()) / n, 4) for k in range(3)},
        "sharesByRadiusKm": by_radius,
        "layers": layers,
        "forestMask": forest is not None,
        "forestHa": round(float(valid.sum()) / 100, 1),
        "coverage": round(float((in_circle & ok).sum() / max(in_circle.sum(), 1)), 3),
        "generated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "note": "Screening estimate (about +/-10 points). Shares cover land that was forest at the 2020-23 height survey (forestMask true); the young-forest class is not reliable.",
    }
    json.dump(meta, open(os.path.join(out_dir, pid, "meta.json"), "w"), indent=1)
    report(100, "Done", "done")
    return meta


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", required=True)
    ap.add_argument("--lon", type=float, required=True)
    ap.add_argument("--lat", type=float, required=True)
    ap.add_argument("--radius-km", type=float, default=5.0, help="overlay extent; the UI slider tops out at 5 km")
    ap.add_argument("--out", default=os.path.join(HERE, "..", "public", "tree-cover"))
    ap.add_argument("--year", type=int)
    ap.add_argument("--scene-id", help="use this exact scene (testing, reproducibility)")
    ap.add_argument("--model", default=os.path.join(HERE, "model", f"{tc.MODEL_VERSION}.joblib"))
    a = ap.parse_args()
    meta = run(a.id, a.lon, a.lat, a.radius_km, a.out, a.year, a.scene_id, a.model)
    print(json.dumps({k: meta[k] for k in ("scene", "model", "shares", "coverage")}))


if __name__ == "__main__":
    main()
