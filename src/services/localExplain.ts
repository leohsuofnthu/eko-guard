import type { PermitProperties } from '../types';
import type { ExplainResponse, ExplainSuccess } from './explainTypes';
import { analyzeLegalRisk } from './legalAgent';

const FLAG = import.meta.env.VITE_EXPLAIN_API === '1';

export function isLocalExplainEnabled(): boolean {
  return FLAG;
}

function cacheKey(permit: PermitProperties, chunkIds: string[]): string {
  const hash = chunkIds.slice().sort().join(',');
  return `eko-explain:v1:${permit.id}:${hash}:${(permit.reason ?? '').length}`;
}

export async function requestLocalExplain(
  permit: PermitProperties,
  mode: 'explanation' | 'draft' | 'both' = 'both',
): Promise<ExplainResponse> {
  if (!FLAG) {
    return {
      ok: false,
      error: 'Local explain API disabled (set VITE_EXPLAIN_API=1)',
      fallback: 'template',
    };
  }

  const brief = analyzeLegalRisk(permit);
  if (brief.confidence === 'blocked') {
    return {
      ok: false,
      error: 'Retrieval blocked — refusing LLM polish',
      fallback: 'template',
    };
  }

  const chunkIds = [
    ...brief.citations.map((c) => c.id),
    ...brief.explainers.map((c) => c.id),
    ...brief.procedure.map((c) => c.id),
  ];

  const key = cacheKey(permit, chunkIds);
  try {
    const cached = sessionStorage.getItem(key);
    if (cached) {
      const parsed = JSON.parse(cached) as ExplainSuccess;
      if (parsed?.ok && parsed.explanation) return parsed;
    }
  } catch {
    /* ignore cache */
  }

  try {
    const res = await fetch('/api/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ permit, chunkIds, mode }),
    });
    const data = (await res.json()) as ExplainResponse;
    if (data.ok) {
      try {
        sessionStorage.setItem(key, JSON.stringify(data));
      } catch {
        /* quota */
      }
    }
    return data;
  } catch {
    return {
      ok: false,
      error: 'Could not reach /api/explain (dev server + Ollama required)',
      fallback: 'template',
    };
  }
}
