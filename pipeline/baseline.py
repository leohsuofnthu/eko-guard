"""Baselines for what the popup compares a permit with: other valid felling notices.

Rating a notice against random forest makes every notice look busy, because notices sit where cutting is approved.
So the sample is a set of randomly chosen valid Metsaregister notices: the circle around each is scored the same way
the popup scores a permit (satellite open share, mature forest left, pending final felling), and the deciles are what
the popup rates against.

Usage: python baseline.py --n 140 --workers 6 --work /tmp/base --out baseline_observed.json
Each sample runs pipeline/predict_circle.py in fast mode (fewer candidate scenes, no layer images); about 1-2 minutes
each. Circles are kept when at least 85 % is clear and at least 300 ha at 3 km was forest at the height survey, and
sample centres are at least 3 km apart. Regenerate when the model, the survey or the imagery year changes.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import os
import random
import re
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
WFS = "https://gsavalik.envir.ee/geoserver/ows"
LAYER = "metsaregister:teatis"  # valid notices
RADII = ("1", "3", "5")
MIN_SEPARATION_KM = 3.0


def _wfs(params: dict, timeout: int = 90) -> bytes:
    q = {"service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": LAYER, **params}
    return urllib.request.urlopen(f"{WFS}?{urllib.parse.urlencode(q)}", timeout=timeout).read()


def km_between(a: tuple[float, float], b: tuple[float, float]) -> float:
    dlat = (a[1] - b[1]) * 111.0
    dlon = (a[0] - b[0]) * 111.0 * math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot(dlat, dlon)


def centre(geom: dict) -> tuple[float, float]:
    """Middle of the geometry's bounding box (good enough to centre a 1-5 km circle)."""
    pts: list = []

    def walk(c):
        if c and isinstance(c[0], (int, float)):
            pts.append(c)
        else:
            for x in c:
                walk(x)

    walk(geom["coordinates"])
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2


def sample_notices(n: int, seed: int) -> list[dict]:
    """n randomly chosen valid notices, at least MIN_SEPARATION_KM apart."""
    hits = _wfs({"resultType": "hits"})
    total = int(re.search(rb'numberMatched="(\d+)"', hits).group(1))
    rng, picked, tried = random.Random(seed), [], set()
    while len(picked) < n and len(tried) < total:
        i = rng.randrange(total)
        if i in tried:
            continue
        tried.add(i)
        try:
            data = json.loads(_wfs({"count": 1, "startIndex": i, "outputFormat": "application/json", "srsName": "EPSG:4326",
                                    "propertyName": "shape,teatise_nr,too_kood,otsus_kinnitatud_kp"}))
            f = data["features"][0]
            lon, lat = centre(f["geometry"])
        except Exception as e:  # a bad page is skipped, the sample just draws another
            print("skip index", i, e, flush=True)
            continue
        if any(km_between((lon, lat), (p["lon"], p["lat"])) < MIN_SEPARATION_KM for p in picked):
            continue
        p = f["properties"]
        picked.append({"lon": round(lon, 5), "lat": round(lat, 5), "nr": str(p.get("teatise_nr")), "code": p.get("too_kood"),
                       "date": str(p.get("otsus_kinnitatud_kp") or "")[:10]})
        print(f"notice {len(picked)}/{n}: {picked[-1]['nr']} {picked[-1]['code']} at {lon:.4f},{lat:.4f}", flush=True)
    return picked


def run_one(i: int, s: dict, out: str, year: int | None) -> dict | None:
    cmd = [sys.executable, os.path.join(HERE, "predict_circle.py"), "--id", f"b{i}", "--lon", str(s["lon"]), "--lat", str(s["lat"]), "--out", out]
    if year:
        cmd += ["--year", str(year)]
    r = subprocess.run(cmd, capture_output=True, text=True, env={**os.environ, "EKO_FAST": "1"})
    folder = os.path.join(out, f"b{i}")
    path = os.path.join(folder, "meta.json")
    if r.returncode != 0 or not os.path.exists(path):
        print(f"sample {i} failed: {(r.stderr or r.stdout).strip().splitlines()[-1:]}", flush=True)
        return None
    json.dump(s, open(os.path.join(folder, "sample.json"), "w"))  # which notice this circle is centred on
    meta = json.load(open(path))
    print(f"sample {i} done: {s['nr']} {meta['scene']['date']} open@3km {meta['sharesByRadiusKm']['3']['open']}", flush=True)
    return {"i": i, **s, "scene": meta["scene"]["date"], "coverage": meta["coverage"], "by": meta["sharesByRadiusKm"]}


def load_finished(work: str) -> list[dict]:
    """Samples whose meta.json and sample.json are both on disk, so a run can be stopped early and still summarised."""
    out = []
    for d in sorted(os.listdir(work)):
        if not re.fullmatch(r"b\d+", d):
            continue
        try:
            meta = json.load(open(os.path.join(work, d, "meta.json")))
            s = json.load(open(os.path.join(work, d, "sample.json")))
        except (OSError, ValueError):
            continue  # still running
        out.append({"i": int(d[1:]), **s, "scene": meta["scene"]["date"], "coverage": meta["coverage"], "by": meta["sharesByRadiusKm"]})
    return out


def deciles(vals: list[float]) -> list[float]:
    return [round(float(v), 4) for v in np.percentile(vals, range(0, 101, 10))]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=140, help="notices to sample; about a third fail the coverage filter")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--seed", type=int, default=11)
    ap.add_argument("--year", type=int)
    ap.add_argument("--out", default="baseline_observed.json")
    ap.add_argument("--work", help="keep each sample's meta.json, notices.json and sample.json here (default: a temp folder)")
    ap.add_argument("--aggregate-only", action="store_true", help="skip sampling and running; summarise the samples already finished in --work")
    a = ap.parse_args()
    tmp = a.work or tempfile.mkdtemp(prefix="cumulus-baseline-")
    os.makedirs(tmp, exist_ok=True)
    if a.aggregate_only:
        res = load_finished(tmp)
    else:
        picked = sample_notices(a.n, a.seed)
        with ThreadPoolExecutor(a.workers) as ex:
            res = [r for r in ex.map(lambda t: run_one(t[0], t[1], tmp, a.year), enumerate(picked)) if r]
    keep = [r for r in res if r["coverage"] >= 0.85 and r["by"]["3"]["forestHa"] >= 300]
    print(f"{len(res)} runs, {len(keep)} kept (coverage >= 85 %, >= 300 ha of forest at 3 km)")
    out = {"generated": dt.date.today().isoformat(), "population": "random valid felling notices", "sampleSize": len(keep),
           "radiiKm": [float(r) for r in RADII], "samples": keep,
           "open": {r: deciles([k["by"][r]["open"] for k in keep]) for r in RADII},
           "matureOfCircle": {r: deciles([k["by"][r]["matureOfCircle"] for k in keep]) for r in RADII},
           # valid final-felling notices still under trees, as a share of the forest in the circle
           "pendingFinal": {r: deciles([k["by"][r]["pendingFinalHa"] / max(k["by"][r]["forestHa"], 1) for k in keep]) for r in RADII}}
    json.dump(out, open(a.out, "w"), indent=1)
    print("wrote", a.out)


if __name__ == "__main__":
    main()
