import type { Plugin } from 'vite';

/**
 * Lab-only POST /api/explain → local Ollama (via explainHandler).
 * Production Vercel has no Ollama; client keeps template fallback.
 */
export function explainApiPlugin(): Plugin {
  return {
    name: 'eko-explain-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0];
        if (url !== '/api/explain') {
          next();
          return;
        }

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }

        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
          return;
        }

        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          void (async () => {
            try {
              const raw = Buffer.concat(chunks).toString('utf8');
              const body = raw ? JSON.parse(raw) : {};
              const mod = await server.ssrLoadModule('/src/server/explainHandler.ts');
              const result = await mod.handleExplainRequest(body, {
                ollamaBaseUrl: process.env.OLLAMA_BASE_URL,
                ollamaModel: process.env.OLLAMA_MODEL,
              });
              res.statusCode = result.ok ? 200 : 503;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result));
            } catch (err) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  ok: false,
                  error:
                    err instanceof Error ? err.message : 'Explain handler failed',
                  fallback: 'template',
                }),
              );
            }
          })();
        });
      });
    },
  };
}
