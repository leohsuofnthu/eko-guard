import { loadEnv, type Plugin } from 'vite';

/**
 * Lab-only POST /api/explain → Ollama or OpenAI-compatible API (via explainHandler).
 * Production Vercel has no lab LLM; client keeps template fallback.
 *
 * Switch with EXPLAIN_PROVIDER=ollama | openai in .env
 */
export function explainApiPlugin(): Plugin {
  return {
    name: 'eko-explain-api',
    configureServer(server) {
      // Vite does not put non-VITE_ .env keys on process.env by default.
      const env = loadEnv(server.config.mode, server.config.envDir ?? server.config.root, '');
      const pick = (key: string, fallback = '') =>
        env[key] || process.env[key] || fallback;

      const runtime = {
        provider: pick('EXPLAIN_PROVIDER', 'ollama'),
        ollamaBaseUrl: pick('OLLAMA_BASE_URL', 'http://127.0.0.1:11434'),
        ollamaModel: pick('OLLAMA_MODEL', 'qwen3:4b'),
        openaiApiKey: pick('OPENAI_API_KEY'),
        openaiBaseUrl: pick('OPENAI_BASE_URL', 'https://api.openai.com/v1'),
        openaiModel: pick('OPENAI_MODEL', 'gpt-4o-mini'),
      };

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
              const result = await mod.handleExplainRequest(body, runtime);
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
