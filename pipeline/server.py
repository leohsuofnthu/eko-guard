"""Small job server for on-demand tree-cover analysis (standard library only).

  POST /api/tree/jobs        {"id": "...", "lon": 27.1, "lat": 57.7}  -> {"state": ...}  (starts a job, or reuses a cached result)
  GET  /api/tree/jobs/<id>   -> {"state": "none|running|done|error", "percent": 0-100, "label": "..."}
  GET  /tree-cover/<id>/overlay.png | meta.json                        (the finished map)

Run: python server.py --out ../public/tree-cover --port 8000
One job at a time (imagery reads are memory-heavy); further requests wait their turn.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import predict_circle as pc

ESTONIA = (21.5, 57.4, 28.4, 59.9)  # lon/lat box; anything outside is refused
MAX_AGE_DAYS = 30                  # a cached result newer than this is reused
OUT = ""
MAX_QUEUE = int(os.environ.get("MAX_QUEUE", "6"))                      # jobs waiting or running at once
MAX_JOBS_PER_IP_HOUR = int(os.environ.get("MAX_JOBS_PER_IP_HOUR", "6"))
# All visitors together: many addresses cannot keep the machine busy around the clock.
MAX_JOBS_PER_DAY = int(os.environ.get("MAX_JOBS_PER_DAY", "150"))
DAY_JOBS: list[float] = []
HITS: dict[str, list[float]] = {}
LOCK = threading.Semaphore(1)
RUNNING: set[str] = set()


def _read(path: str):
    try:
        return json.load(open(path))
    except (OSError, ValueError):
        return None


def _fresh(pid: str) -> bool:
    import datetime as dt
    meta = _read(os.path.join(OUT, pid, "meta.json"))
    if not meta or meta.get("schema") != pc.RESULT_SCHEMA:
        return False  # missing, or made by an older version of the worker
    age = dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(meta["generated"])
    return age.days < MAX_AGE_DAYS


def _job(pid: str, lon: float, lat: float) -> None:
    prog = os.path.join(OUT, pid, "progress.json")
    try:
        with LOCK:
            pc.run(pid, lon, lat, 5.0, OUT, None, None, os.path.join(pc.HERE, "model", f"{pc.tc.MODEL_VERSION}.joblib"))
    except BaseException as e:  # SystemExit from pick_scene carries the user-facing reason
        os.makedirs(os.path.dirname(prog), exist_ok=True)
        json.dump({"state": "error", "percent": 100, "label": str(e) or type(e).__name__}, open(prog, "w"))
    finally:
        RUNNING.discard(pid)


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, body: bytes, ctype: str = "application/json") -> None:
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", os.environ.get("CORS_ORIGIN", "*"))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(body)

    def _json(self, code: int, obj) -> None:
        self._send(code, json.dumps(obj).encode())

    def do_OPTIONS(self):  # noqa: N802
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", os.environ.get("CORS_ORIGIN", "*"))
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()

    def do_GET(self):  # noqa: N802
        route = self.path.split("?", 1)[0]  # the UI appends ?v=<generated> to bust the browser cache
        m = re.fullmatch(r"/api/tree/jobs/([A-Za-z0-9._-]{1,80})", route)
        if m:
            pid = m.group(1)
            prog = _read(os.path.join(OUT, pid, "progress.json"))
            if pid in RUNNING and not prog:
                prog = {"state": "running", "percent": 1, "label": "Waiting for a free worker"}
            return self._json(200, prog or {"state": "none", "percent": 0, "label": ""})
        m = re.fullmatch(r"/tree-cover/([A-Za-z0-9._-]{1,80})/(overlay\.png|meta\.json|notices\.json|layer_[a-z_]+\.png)", route)
        if m:
            path = os.path.join(OUT, m.group(1), m.group(2))
            if not os.path.isfile(path):
                return self._json(404, {"error": "not computed"})
            return self._send(200, open(path, "rb").read(), "image/png" if path.endswith(".png") else "application/json")
        self._json(404, {"error": "not found"})

    def do_POST(self):  # noqa: N802
        if self.path != "/api/tree/jobs":
            return self._json(404, {"error": "not found"})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0)) or 0))
            pid, lon, lat = pc.safe_id(str(body["id"]))[:80], float(body["lon"]), float(body["lat"])
        except (KeyError, ValueError, TypeError):
            return self._json(400, {"error": "need id, lon, lat"})
        if not (ESTONIA[0] <= lon <= ESTONIA[2] and ESTONIA[1] <= lat <= ESTONIA[3]):
            return self._json(400, {"error": "outside Estonia"})
        if _fresh(pid):
            return self._json(200, {"state": "done", "percent": 100, "label": "Cached"})
        if pid not in RUNNING:
            # Public endpoint: cap the queue and each visitor's new jobs per hour (cached results above are free).
            if len(RUNNING) >= MAX_QUEUE:
                return self._json(429, {"error": "The analysis queue is full. Try again in a few minutes."})
            ip = (self.headers.get("Fly-Client-IP") or self.headers.get("X-Forwarded-For", "").split(",")[0].strip() or self.client_address[0])
            now = time.time()
            recent = [t for t in HITS.get(ip, []) if now - t < 3600]
            if len(recent) >= MAX_JOBS_PER_IP_HOUR:
                return self._json(429, {"error": "Hourly analysis limit reached. Try again later."})
            DAY_JOBS[:] = [t for t in DAY_JOBS if now - t < 86400]
            if len(DAY_JOBS) >= MAX_JOBS_PER_DAY:
                return self._json(429, {"error": "Today's analysis limit is reached. Try again tomorrow."})
            DAY_JOBS.append(now)
            HITS[ip] = recent + [now]
            RUNNING.add(pid)
            prog = os.path.join(OUT, pid, "progress.json")
            if os.path.exists(prog):
                os.remove(prog)  # drop a stale error/done from an earlier run
            threading.Thread(target=_job, args=(pid, lon, lat), daemon=True).start()
        self._json(202, {"state": "running", "percent": 1, "label": "Queued"})


def main() -> None:
    global OUT
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(pc.HERE, "..", "public", "tree-cover"))
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--host", default="127.0.0.1")
    a = ap.parse_args()
    OUT = os.path.abspath(a.out)
    os.makedirs(OUT, exist_ok=True)
    print(f"tree-cover server on http://{a.host}:{a.port}, output {OUT}")
    ThreadingHTTPServer((a.host, a.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
