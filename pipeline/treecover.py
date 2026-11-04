"""Tree-state map from Sentinel-2: open (<2 m), young (2-6 m), mature (>=6 m).

Shared helpers for train.py and predict_circle.py. Imagery: open AWS Earth Search STAC (no login).
Calibration anchors: Land Board nDSM WMS (certain tree / certain open pixels near the circle).
"""
from __future__ import annotations

import json
import os
import tempfile
import urllib.parse
import urllib.request
from dataclasses import dataclass

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import Affine, from_origin
from rasterio.warp import reproject, transform as rtransform
from rasterio.windows import Window, bounds as wbounds, from_bounds
from scipy import ndimage

STAC_URL = "https://earth-search.aws.element84.com/v1/search"
NDSM_WMS = "https://kaart.maaamet.ee/wms/fotokaart"
# Order used for every model feature: B01 B02 B03 B04 B05 B06 B07 B08 B8A B09 B11 B12
BAND_ASSETS = ["coastal", "blue", "green", "red", "rededge1", "rededge2", "rededge3", "nir", "nir08", "nir09", "swir16", "swir22"]
BAD_SCL = [0, 3, 8, 9, 10, 11]  # no data, cloud shadow, cloud medium/high, cirrus, snow
CLASS_NAMES = ["open", "young", "mature"]
# nDSM WMS legend colour -> height class index (0 = <2 m ... 9 = highest)
NDSM_CLASS_RGB = {(255, 255, 255): 0, (128, 172, 89): 1, (159, 194, 89): 2, (195, 216, 89): 3, (234, 242, 89): 4,
                  (255, 241, 89): 5, (255, 210, 89): 6, (255, 183, 89): 7, (255, 153, 89): 8, (255, 111, 89): 9}
MODEL_VERSION = "treecover-v3"
ANCHOR_HALF_KM = 3.0  # the nDSM patch used to find calibration anchors is 6 x 6 km around the circle


# ---------------------------------------------------------------- imagery
def search_scenes(lon: float, lat: float, date_from: str, date_to: str, max_cloud: float = 40, box_deg: float = 0.1) -> list[dict]:
    """Scenes over the point, newest first."""
    body = {"collections": ["sentinel-2-l2a"],
            "bbox": [lon - box_deg, lat - box_deg, lon + box_deg, lat + box_deg],
            "datetime": f"{date_from}T00:00:00Z/{date_to}T23:59:59Z",
            "query": {"eo:cloud_cover": {"lt": max_cloud}}, "limit": 100}
    req = urllib.request.Request(STAC_URL, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    items = json.load(urllib.request.urlopen(req, timeout=60))["features"]
    return sorted(items, key=lambda i: i["properties"]["datetime"], reverse=True)


@dataclass
class Window2D:
    crs: object
    transform: Affine
    bounds: tuple
    h: int
    w: int


def scene_window(item: dict, lon: float, lat: float, half_km: float) -> Window2D:
    with rasterio.open(item["assets"]["red"]["href"]) as red:
        x, y = rtransform("EPSG:4326", red.crs, [lon], [lat])
        r = half_km * 1000
        win = from_bounds(x[0] - r, y[0] - r, x[0] + r, y[0] + r, red.transform)
        win = Window(int(round(win.col_off)), int(round(win.row_off)), int(round(win.width)), int(round(win.height)))
        return Window2D(red.crs, rasterio.windows.transform(win, red.transform), wbounds(win, red.transform), win.height, win.width)


def _read(item: dict, asset: str, wd: Window2D, resampling) -> np.ndarray:
    with rasterio.open(item["assets"][asset]["href"]) as src:
        ww = from_bounds(*wd.bounds, transform=src.transform)
        return src.read(1, window=ww, out_shape=(wd.h, wd.w), resampling=resampling, boundless=True, fill_value=0).astype(np.float32)


def read_scl(item: dict, wd: Window2D) -> np.ndarray:
    return _read(item, "scl", wd, Resampling.nearest).astype(np.uint8)


def read_stack(item: dict, wd: Window2D) -> np.ndarray:
    """H x W x 12 reflectance x 10000. Earth Search COGs are already offset-harmonised: do NOT subtract 1000."""
    return np.stack([np.clip(_read(item, a, wd, Resampling.cubic), 0, None) for a in BAND_ASSETS], -1).astype(np.float32)


def bad_share(scl: np.ndarray) -> float:
    return float(np.isin(scl, BAD_SCL).mean())


# ---------------------------------------------------------------- nDSM anchors
def fetch_ndsm(lon: float, lat: float, half_km: float = ANCHOR_HALF_KM, px: int = 3000) -> dict:
    """Land Board nDSM height classes around a point (the WMS only serves EPSG:3301)."""
    (x,), (y,) = rtransform("EPSG:4326", "EPSG:3301", [lon], [lat])
    r = half_km * 1000
    q = {"service": "WMS", "version": "1.1.1", "request": "GetMap", "layers": "nDSM", "styles": "", "srs": "EPSG:3301",
         "bbox": f"{x - r:.1f},{y - r:.1f},{x + r:.1f},{y + r:.1f}", "width": px, "height": px, "format": "image/png", "transparent": "false"}
    data = urllib.request.urlopen(f"{NDSM_WMS}?{urllib.parse.urlencode(q)}", timeout=180).read()
    return {"cls": ndsm_classes(data), "transform": from_origin(x - r, y + r, 2 * r / px, 2 * r / px)}


def ndsm_classes(png: bytes | str) -> np.ndarray:
    """Palette PNG (bytes or path) -> height class per pixel, -1 where the colour is not in the legend."""
    path = png
    if isinstance(png, bytes):
        fd, path = tempfile.mkstemp(suffix=".png")
        os.write(fd, png)
        os.close(fd)
    try:
        with rasterio.open(path) as s:
            idx = s.read(1)
            cmap = s.colormap(1)
    finally:
        if isinstance(png, bytes):
            os.remove(path)
    lut = np.full(256, -1, int)
    for i, c in cmap.items():
        lut[i] = NDSM_CLASS_RGB.get(tuple(c[:3]), -1)
    return lut[idx]


def to_scene_grid(a: np.ndarray, src_transform: Affine, wd: Window2D) -> np.ndarray:
    out = np.zeros((wd.h, wd.w), np.float32)
    reproject(a.astype(np.float32), out, src_transform=src_transform, src_crs="EPSG:3301", dst_transform=wd.transform, dst_crs=wd.crs, resampling=Resampling.average)
    return out


def anchor_masks(cls: np.ndarray, src_transform: Affine, wd: Window2D, ok: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Certainly tree: >=80 % of the 10 m cell is nDSM class >=6 (15 m+). Certainly open: <=2 % of it is above 2 m."""
    cov = to_scene_grid(cls >= 0, src_transform, wd)
    tall = to_scene_grid(cls >= 6, src_transform, wd)
    above2 = to_scene_grid(cls >= 1, src_transform, wd)
    good = ok & (cov > 0.9)
    return good & (tall >= 0.8), good & (above2 <= 0.02)


def anchor_means(stack: np.ndarray, tree_a: np.ndarray, open_a: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    return (np.array([stack[..., b][tree_a].mean() for b in range(12)]), np.array([stack[..., b][open_a].mean() for b in range(12)]))


def calibrate(stack: np.ndarray, T: np.ndarray, O: np.ndarray, refT: np.ndarray, refO: np.ndarray) -> np.ndarray:
    """Two-anchor linear rescale per band so this scene's tree/open means match the training scenes'."""
    gain = (refT - refO) / np.where(np.abs(T - O) < 1, 1, (T - O))
    return refO + (stack - O) * gain


# ---------------------------------------------------------------- features
def features(stack: np.ndarray) -> np.ndarray:
    """16 spectral features + 8 texture features (5x5 mean/std of four bands, 11x11 means)."""
    r = (stack / 10000.0).astype(np.float32)
    e = 1e-6
    b = lambda i: r[..., i]
    ndvi = (b(7) - b(3)) / (b(7) + b(3) + e)
    nbr = (b(7) - b(11)) / (b(7) + b(11) + e)
    ndmi = (b(7) - b(10)) / (b(7) + b(10) + e)
    bright = (b(1) + b(2) + b(3)) / 3
    base = np.concatenate([r, ndvi[..., None], nbr[..., None], ndmi[..., None], bright[..., None]], -1)
    u = ndimage.uniform_filter

    def ms(a, k):
        m = u(a, k)
        return m, np.sqrt(np.maximum(u(a * a, k) - m * m, 0))

    extra = []
    for a in (ndvi, b(7), b(10), b(3)):
        m, s = ms(a, 5)
        extra += [m, s]
    extra += [u(ndvi, 11), u(b(7), 11)]
    return np.concatenate([base, np.stack(extra, -1).astype(np.float32)], -1)


# ---------------------------------------------------------------- forest notices
WFS_URL = "https://gsavalik.envir.ee/geoserver/ows"
FINAL_FELLING = ("LR", "AR", "VR", "TR")  # final / regeneration fellings; HR, RR (thinning, sanitary) are lighter


def fetch_notices(lon: float, lat: float, half_km: float) -> list[tuple[str, dict]]:
    """Metsaregister notices (valid first, then archived) whose box meets the square around the point.
    A notice in both layers is returned once, as valid."""
    import math

    dlat = half_km / 111
    dlon = half_km / (111 * math.cos(math.radians(lat)))
    bbox = f"{lon - dlon},{lat - dlat},{lon + dlon},{lat + dlat},EPSG:4326"
    out, seen = [], set()
    for kind, layer, count in (("valid", "metsaregister:teatis", 4000), ("archive", "metsaregister:teatis_arhiiv", 8000)):
        q = {"service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": layer, "outputFormat": "application/json",
             "srsName": "EPSG:4326", "count": count, "bbox": bbox, "propertyName": "shape,teatise_nr,pindala,too_kood,otsus_kinnitatud_kp"}
        data = json.load(urllib.request.urlopen(f"{WFS_URL}?{urllib.parse.urlencode(q)}", timeout=120))
        for f in data.get("features", []):
            nr = str((f.get("properties") or {}).get("teatise_nr"))
            if f.get("geometry") and nr not in seen:
                seen.add(nr)
                out.append((kind, f))
    return out


def polygon_window(geom: dict, wd: Window2D):
    """Rasterise one polygon (already in the scene CRS) into its own small window.
    Returns (row slice, col slice, bool mask) or None when it misses the scene."""
    import math

    from rasterio.features import bounds as geom_bounds, rasterize

    win = from_bounds(*geom_bounds(geom), transform=wd.transform)
    r0, c0 = max(int(math.floor(win.row_off)), 0), max(int(math.floor(win.col_off)), 0)
    r1, c1 = min(int(math.ceil(win.row_off + win.height)), wd.h), min(int(math.ceil(win.col_off + win.width)), wd.w)
    if r1 <= r0 or c1 <= c0:
        return None
    m = rasterize([(geom, 1)], out_shape=(r1 - r0, c1 - c0), transform=wd.transform * Affine.translation(c0, r0), fill=0, dtype="uint8").astype(bool)
    return slice(r0, r1), slice(c0, c1), m
