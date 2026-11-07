# Cumulus MCP server. Build from the repo root (it bundles ../src):
#   fly deploy -c fly.mcp.toml --app cumulus-mcp --remote-only --ha=false
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY mcp/package.json mcp/package-lock.json mcp/
RUN cd mcp && npm ci --ignore-scripts --no-audit --no-fund
COPY src src
COPY ingest/src/queries.ts ingest/src/queries.ts
COPY mcp mcp
RUN cd mcp && npm run build

# Everything is bundled into one file, so the runtime image needs no node_modules.
FROM node:22-slim
WORKDIR /app
COPY --from=build /app/mcp/dist/server.cjs ./server.cjs
ENV NODE_ENV=production PORT=8080
USER node
EXPOSE 8080
CMD ["node", "server.cjs"]
