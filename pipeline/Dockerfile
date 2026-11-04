# Tree-cover job server. Build from the repo root:  docker build -f pipeline/Dockerfile -t cumulus-tree .
FROM python:3.12-slim
WORKDIR /app
# rasterio's bundled GDAL needs libexpat, which the slim image leaves out (found on the first deploy).
RUN apt-get update && apt-get install -y --no-install-recommends libexpat1 && rm -rf /var/lib/apt/lists/*
COPY pipeline/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY pipeline/*.py ./
COPY pipeline/model ./model
ENV CORS_ORIGIN=* GDAL_HTTP_MAX_RETRY=3 GDAL_HTTP_RETRY_DELAY=2 CPL_VSIL_CURL_ALLOWED_EXTENSIONS=.tif
EXPOSE 8080
# Results live on a mounted volume so they survive restarts and idle shutdowns.
CMD ["python", "server.py", "--host", "0.0.0.0", "--port", "8080", "--out", "/data/tree-cover"]
