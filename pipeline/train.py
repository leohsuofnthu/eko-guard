"""Train the tree-state classifier from cached Sentinel-2 scenes and Land Board nDSM labels.

Usage: python train.py --cache DIR --ref DIR --area haanja --out model/treecover_v3.joblib

DIR/cache holds <area>_<year>_<scene>.npz (stack float16 HxWx12, scl, crs, tf, datetime, id) and
DIR/ref holds <area>_ndsm.png + <area>_bbox3301.txt ("minE,minN,maxE,maxN") for a 6x6 km nDSM image.
Training uses scenes up to --max-year and leaves three 2 km blocks out so the reported numbers stay honest.
"""
from __future__ import annotations

import argparse
import glob
import os

import joblib
import numpy as np
from rasterio.transform import Affine, from_origin
from rasterio.warp import transform as rtransform
from sklearn.ensemble import HistGradientBoostingClassifier

import treecover as tc

HELD = {(0, 2), (1, 0), (2, 1)}  # (row, col) of 2 km blocks kept out of training


def load_scenes(cache: str, ref: str, area: str, max_year: int):
    minE, minN, maxE, maxN = [float(v) for v in open(os.path.join(ref, f"{area}_bbox3301.txt")).read().split(",")]
    cls = tc.ndsm_classes(os.path.join(ref, f"{area}_ndsm.png"))
    src_tf = from_origin(minE, maxN, (maxE - minE) / cls.shape[1], (maxN - minN) / cls.shape[0])
    scenes = []
    for fn in sorted(glob.glob(os.path.join(cache, f"{area}_*.npz"))):
        z = np.load(fn, allow_pickle=True)
        date = str(z["datetime"])[:10]
        if int(date[:4]) > max_year:
            continue
        stack = z["stack"].astype(np.float32)
        scl = z["scl"]
        h, w = scl.shape
        wd = tc.Window2D(str(z["crs"]), Affine(*z["tf"]), None, h, w)
        grid = lambda a: tc.to_scene_grid(a, src_tf, wd)
        f0, f1, f2, cov = grid(cls == 0), grid(cls == 1), grid(cls >= 2), grid(cls >= 0)
        label = np.argmax(np.stack([f0, f1, f2]), 0)
        rows, cols = np.mgrid[0:h, 0:w]
        xs, ys = wd.transform * (cols + 0.5, rows + 0.5)
        E, N = rtransform(wd.crs, "EPSG:3301", xs.ravel().tolist(), ys.ravel().tolist())
        E, N = np.array(E).reshape(h, w), np.array(N).reshape(h, w)
        inside = (cov > 0.9) & (E >= minE) & (N >= minN) & (E < minE + 6000) & (N < minN + 6000)
        ok = inside & ~np.isin(scl, tc.BAD_SCL)
        brow = np.clip(((N - minN) // 2000).astype(int), 0, 2)
        bcol = np.clip(((E - minE) // 2000).astype(int), 0, 2)
        held = np.zeros((h, w), bool)
        for r_, c_ in HELD:
            held |= (brow == r_) & (bcol == c_)
        tree_a, open_a = tc.anchor_masks(cls, src_tf, wd, ok & ~held)
        scenes.append(dict(date=date, stack=stack, label=label, ok=ok, held=held, anchors=tc.anchor_means(stack, tree_a, open_a)))
    return scenes


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", required=True)
    ap.add_argument("--ref", required=True)
    ap.add_argument("--area", default="haanja")
    ap.add_argument("--max-year", type=int, default=2023)
    ap.add_argument("--out", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "model", f"{tc.MODEL_VERSION}.joblib"))
    a = ap.parse_args()
    scenes = load_scenes(a.cache, a.ref, a.area, a.max_year)
    assert scenes, "no scenes found"
    refT = np.mean([s["anchors"][0] for s in scenes], 0)
    refO = np.mean([s["anchors"][1] for s in scenes], 0)
    rng = np.random.default_rng(0)
    Xs, ys = [], []
    for s in scenes:
        X = tc.features(tc.calibrate(s["stack"], *s["anchors"], refT, refO))
        ii = np.flatnonzero((s["ok"] & ~s["held"]).ravel())
        ii = rng.choice(ii, size=min(15000, len(ii)), replace=False)
        Xs.append(X.reshape(-1, X.shape[-1])[ii])
        ys.append(s["label"].ravel()[ii])
    model = HistGradientBoostingClassifier(max_iter=300, learning_rate=0.1, random_state=0).fit(np.concatenate(Xs), np.concatenate(ys))
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    joblib.dump(dict(version=tc.MODEL_VERSION, model=model, refT=refT, refO=refO, classes=tc.CLASS_NAMES, trained_on=[s["date"] for s in scenes]), a.out)
    print(f"trained on {len(scenes)} scenes -> {a.out}")


if __name__ == "__main__":
    main()
