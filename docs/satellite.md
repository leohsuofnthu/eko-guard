# Satellite check

The tree-cover model behind **Analyze tree cover**: what it does, how it was trained and tested, its limits, and how to
run it. The scores it feeds (satellite-aware tiers) are in [`scoring.md`](scoring.md); running the live service is in
[`operations.md`](operations.md).

**What it does.** **Analyze tree cover** runs a Python job (`pipeline/`) on the latest clear June–August Sentinel-2 image (open AWS Earth Search, no login). It picks the newest of the lowest-cloud candidates, fills any strip beyond an image border from the neighbouring tile of the same pass (same map projection), classifies every 10 m pixel as open (<2 m), young (2–6 m) or mature (≥6 m), and keeps only land that was forest at the Land Board 2020–23 height survey, so fields and bogs are not counted as cleared. It takes 1–3 minutes, almost all of it downloading imagery; results are cached for 30 days.

**What it is.** A gradient-boosted tree classifier (scikit-learn `HistGradientBoosting`, about 2 MB, `pipeline/model/treecover-v3.1.joblib`) on 12 bands, 4 indices and texture, trained on Haanja 2020–2023 against the Land Board nDSM.

| Check | Accuracy |
| --- | --- |
| Held-out blocks, same years | about 86 % |
| Held-out blocks, 2024 | about 81 % |
| Another region (Alutaguse), all years | about 84 % |
| Haanja 2025, an unseen year | about 74 % |

**What it is not.**
- A screening estimate of about ±10 points, and it **runs high in some years**: on 2025 Haanja imagery the model labelled about 46 % of land open against 32 % in the height map, and the same Haanja circle reads 17.5 % open on a 2025 scene and 9.3 % on a 2026 scene. A ranking against a baseline from the same model and year is sturdier than the absolute share.
- **No per-scene calibration.** Rescaling each image with height-map pixels that are certainly tree or certainly open was tried and removed: on held-out data it did not beat raw imagery (new region 80.9 % with it, 83.6 % without), tree-only rescaling fixed Haanja 2025 but dropped the new region to 78.7 %, and dense forest has no certainly-open pixels at all.
- The young-forest class is not learned (recall about 2 %), so the panel shows trees and open only.
- "Open" can be a cut, a meadow or a bog edge. The map shows the state on the image date, not on the permit date.
- A circle whose neighbouring tile uses a different map projection keeps an unclassified strip.
- Checked by eye against 20 patches in one region. It needs a few hundred hand-labelled cuts across years and regions before anyone leans on it.

## Run it locally

```bash
pip install -r pipeline/requirements.txt
python pipeline/server.py --out public/tree-cover      # job server on :8000; `npm run dev` proxies to it
python pipeline/predict_circle.py --id demo --lon 27.138 --lat 57.697   # one circle from the command line
python pipeline/train.py --cache DIR/cache --ref DIR/ref --area haanja  # retrain (needs cached scenes and nDSM PNGs)
```

## Job server API

| Call | Purpose |
| --- | --- |
| `POST /api/tree/jobs` `{id, lon, lat}` | Start a job (or return a cached result). 202 when started, 400 outside Estonia, 429 when the queue or the per-visitor limit is hit |
| `GET /api/tree/jobs/<id>` | `{state: none, running, done or error, percent, label}` |
| `GET /tree-cover/<id>/meta.json`, `notices.json`, `layer_*.png`, `overlay.png` | The finished result |

One job runs at a time. `MAX_QUEUE` (default 6) and `MAX_JOBS_PER_IP_HOUR` (default 6) protect a public endpoint; `CORS_ORIGIN` limits who may call it.
