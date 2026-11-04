"""National baseline for the satellite signals: how much forest is open now, and how much mature forest is left,
around typical Estonian forest. The popup rates a circle against these deciles, like the notice-pressure baseline.

Usage: python baseline.py --n 60 --workers 3 --out baseline_observed.json
Samples random points that were forest at the height survey, runs the same worker the popup uses on each
(about 2-3 minutes each), keeps circles with enough clear coverage, and writes deciles per radius.
Regenerate when the model, the survey or the imagery year changes.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import random
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np

import treecover as tc

HERE = os.path.dirname(os.path.abspath(__file__))
BOX = (21.9, 57.6, 28.0, 59.6)  # lon/lat box around mainland Estonia; sea and bogs are rejected by the forest check
RADII = ("1", "3", "5")


def forest_here(lon: float, lat: float) -> bool:
    """True when most of a 300 m patch was >= 6 m tall at the height survey."""
    try:
        nd = tc.fetch_ndsm(lon, lat, half_km=0.15, px=150)
    except Exception:
        return False
    return float((nd["cls"] >= 2).mean()) >= 0.7


def sample_points(n: int, seed: int) -> list[tuple[float, float]]:
    rng, pts = random.Random(seed), []
    while len(pts) < n:
        lon, lat = rng.uniform(BOX[0], BOX[2]), rng.uniform(BOX[1], BOX[3])
        if forest_here(lon, lat):
            pts.append((round(lon, 5), round(lat, 5)))
            print(f"point {len(pts)}/{n}: {lon:.4f},{lat:.4f}", flush=True)
    return pts


def run_one(i: int, lon: float, lat: float, out: str, year: int | None) -> dict | None:
    cmd = [sys.executable, os.path.join(HERE, "predict_circle.py"), "--id", f"b{i}", "--lon", str(lon), "--lat", str(lat), "--out", out]
    if year:
        cmd += ["--year", str(year)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    path = os.path.join(out, f"b{i}", "meta.json")
    if r.returncode != 0 or not os.path.exists(path):
        print(f"sample {i} failed: {(r.stderr or r.stdout).strip().splitlines()[-1:]}", flush=True)
        return None
    meta = json.load(open(path))
    print(f"sample {i} done: {meta['scene']['date']} open@3km {meta['sharesByRadiusKm']['3']['open']}", flush=True)
    return {"i": i, "lon": lon, "lat": lat, "scene": meta["scene"]["date"], "coverage": meta["coverage"], "by": meta["sharesByRadiusKm"]}


def deciles(vals: list[float]) -> list[float]:
    return [round(float(v), 4) for v in np.percentile(vals, range(0, 101, 10))]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=60)
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--year", type=int)
    ap.add_argument("--out", default="baseline_observed.json")
    ap.add_argument("--work", help="keep each sample's meta.json and notices.json here (default: a temp folder)")
    a = ap.parse_args()
    tmp = a.work or tempfile.mkdtemp(prefix="eko-baseline-")
    os.makedirs(tmp, exist_ok=True)
    pts = sample_points(a.n, a.seed)
    with ThreadPoolExecutor(a.workers) as ex:
        res = [r for r in ex.map(lambda t: run_one(t[0], t[1][0], t[1][1], tmp, a.year), enumerate(pts)) if r]
    keep = [r for r in res if r["coverage"] >= 0.85 and r["by"]["3"]["forestHa"] >= 300]
    print(f"{len(res)} runs, {len(keep)} kept (coverage >= 85 %, >= 300 ha of forest at 3 km)")
    out = {"generated": dt.date.today().isoformat(), "sampleSize": len(keep), "radiiKm": [float(r) for r in RADII], "samples": keep,
           "open": {r: deciles([k["by"][r]["open"] for k in keep]) for r in RADII},
           "matureOfCircle": {r: deciles([k["by"][r]["matureOfCircle"] for k in keep]) for r in RADII},
           # valid final-felling notices still under trees, as a share of the forest in the circle
           "pendingFinal": {r: deciles([k["by"][r]["pendingFinalHa"] / max(k["by"][r]["forestHa"], 1) for k in keep]) for r in RADII}}
    json.dump(out, open(a.out, "w"), indent=1)
    print("wrote", a.out)


if __name__ == "__main__":
    main()
