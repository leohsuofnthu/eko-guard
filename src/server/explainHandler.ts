import {
  LEGAL_CORPUS_BY_ID,
  LEGAL_CORPUS_META,
  type LawChunk,
} from '../legal/corpus';
import type {
  ExplainRequestBody,
  ExplainResponse,
} from '../services/explainTypes';
import {
  analyzeLegalRisk,
  applyLlmLawOrder,
  diversifyByPrimaryTags,
  formatCitation,
  listGatedScored,
  primaryTagsForPermit,
  retrieveExplainers,
  retrieveProcedure,
} from '../services/legalAgent';
import type { PermitProperties } from '../types';

export type {
  ExplainFailure,
  ExplainRequestBody,
  ExplainResponse,
  ExplainSuccess,
} from '../services/explainTypes';

/**
 * Wider gated pool for LLM re-rank + polish (still hard-gated; never whole corpus).
 */
function resolveCandidatePool(permit: PermitProperties): LawChunk[] {
  const primary = primaryTagsForPermit(permit);
  const lawScored = listGatedScored(permit, 'law');
  const lawPool =
    primary.length > 0
      ? diversifyByPrimaryTags(lawScored, primary, 8)
      : lawScored.slice(0, 8).map((x) => x.chunk);
  return [
    ...lawPool,
    ...retrieveExplainers(permit, 4),
    ...retrieveProcedure(permit, 2),
  ];
}

function resolveChunks(
  ids: string[] | undefined,
  permit: PermitProperties,
): LawChunk[] {
  const brief = analyzeLegalRisk(permit);
  if (brief.confidence === 'blocked') return [];

  const pool = resolveCandidatePool(permit);
  if (!ids?.length) return pool;

  const allowed = new Set(pool.map((c) => c.id));
  const resolved: LawChunk[] = [];
  for (const id of ids) {
    if (!allowed.has(id)) continue;
    const chunk = LEGAL_CORPUS_BY_ID[id];
    if (chunk) resolved.push(chunk);
  }
  return resolved.length ? resolved : pool;
}

function buildPrompt(
  permit: PermitProperties,
  chunks: LawChunk[],
  mode: 'explanation' | 'draft' | 'both',
): string {
  const chunkBlock = chunks
    .map(
      (c) =>
        `[id=${c.id} role=${c.role}] ${formatCitation(c)}\n${c.text}\n(source: ${c.url})`,
    )
    .join('\n\n');

  const permitBlock = JSON.stringify(
    {
      id: permit.id,
      type: permit.type,
      area: permit.area,
      status: permit.status,
      conflictLayers: permit.conflictLayers,
      conflictZoneName: permit.conflictZoneName,
      overlapPercent: permit.overlapPercent,
      decision: permit.decision,
      reason: permit.reason?.slice(0, 1200) ?? null,
    },
    null,
    2,
  );

  const lawIds = chunks.filter((c) => c.role === 'law').map((c) => c.id);

  return `You help Estonian citizens and NGOs understand forest-permit conflicts.
You are a TRANSLATOR / RANKER, not a lawyer. Use ONLY the chunks below. Never invent statutes or section numbers.
If evidence is weak, say so. Return STRICT JSON only (no markdown fences).

Mode: ${mode}
Required JSON shape:
{
  "rankedLawIds": ["best-law-id", "..."],
  "explanation": "plain-language why this alert matters (4-8 sentences)",
  "draft": "formal but editable letter to Keskkonnaamet; cite chunk ids like [lks-50-species-sites]",
  "usedCitationIds": ["chunk-id", "..."],
  "disclaimer": "short not-legal-advice line"
}

Rules:
- rankedLawIds: best-first order among role=law ids only (${lawIds.join(', ') || 'none'})
- Do not invent ids; every id must appear in CHUNKS
- If multiple habitats conflict (e.g. birds + peat), keep at least one law id for each habitat family near the top
- usedCitationIds must be a subset of the provided chunk ids
- Prefer role=law for draft citations; role=explainer for citizen tone
- Compare map conflict vs official reason when reason is present
- Do not claim the permit is illegal; ask for suspension / review

PERMIT:
${permitBlock}

CHUNKS:
${chunkBlock}`;
}

function extractJson(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fence ? fence[1].trim() : trimmed;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export type ExplainProvider = 'ollama' | 'openai';

export interface ExplainRuntimeConfig {
  /** Lab switch: local Ollama vs OpenAI-compatible cloud API. Default ollama. */
  provider?: ExplainProvider;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  openaiApiKey?: string;
  /** e.g. https://api.openai.com/v1 or https://openrouter.ai/api/v1 */
  openaiBaseUrl?: string;
  openaiModel?: string;
}

const SYSTEM =
  'You output only valid JSON for civic forest-alert explanations grounded in provided legal chunks.';

function normalizeProvider(raw: string | undefined): ExplainProvider {
  const p = (raw ?? 'ollama').trim().toLowerCase();
  if (p === 'openai') return 'openai';
  return 'ollama';
}

async function callOllama(
  prompt: string,
  config: ExplainRuntimeConfig,
): Promise<{ text: string; model: string }> {
  const base = (config.ollamaBaseUrl ?? 'http://127.0.0.1:11434').replace(
    /\/$/,
    '',
  );
  const model = config.ollamaModel ?? 'qwen3:4b';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);

  try {
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        stream: false,
        format: 'json',
        options: { temperature: 0.2 },
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Ollama HTTP ${res.status}: ${body.slice(0, 200)}`);
    }

    const data = (await res.json()) as {
      message?: { content?: string };
      response?: string;
    };
    const text = data.message?.content ?? data.response ?? '';
    if (!text.trim()) throw new Error('Ollama returned empty content');
    return { text, model: `ollama:${model}` };
  } finally {
    clearTimeout(timer);
  }
}

/** OpenAI Chat Completions — also works with OpenRouter / compatible proxies. */
async function callOpenAI(
  prompt: string,
  config: ExplainRuntimeConfig,
): Promise<{ text: string; model: string }> {
  const apiKey = config.openaiApiKey?.trim();
  if (!apiKey) {
    throw new Error('Missing OPENAI_API_KEY (set EXPLAIN_PROVIDER=openai)');
  }

  const base = (
    config.openaiBaseUrl ?? 'https://api.openai.com/v1'
  ).replace(/\/$/, '');
  const model = config.openaiModel ?? 'gpt-4o-mini';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);

  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`OpenAI HTTP ${res.status}: ${body.slice(0, 200)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? '';
    if (!text.trim()) throw new Error('OpenAI returned empty content');
    return { text, model: `openai:${model}` };
  } finally {
    clearTimeout(timer);
  }
}

async function callLlm(
  prompt: string,
  config: ExplainRuntimeConfig,
): Promise<{ text: string; model: string }> {
  const provider = normalizeProvider(config.provider);
  if (provider === 'openai') return callOpenAI(prompt, config);
  return callOllama(prompt, config);
}

/** Core explain handler used by Vite lab middleware. */
export async function handleExplainRequest(
  body: ExplainRequestBody,
  runtime: ExplainRuntimeConfig = {},
): Promise<ExplainResponse> {
  const permit = body.permit;
  if (!permit?.id) {
    return { ok: false, error: 'Missing permit in request body' };
  }

  const brief = analyzeLegalRisk(permit);
  if (brief.confidence === 'blocked') {
    return {
      ok: false,
      error: 'Retrieval blocked — refusing LLM polish to avoid misleading citations',
      fallback: 'template',
    };
  }

  const chunks = resolveChunks(body.chunkIds, permit);
  if (chunks.length === 0) {
    return {
      ok: false,
      error: 'No grounded chunks available',
      fallback: 'template',
    };
  }

  const mode = body.mode ?? 'both';
  const allowedIds = new Set(chunks.map((c) => c.id));

  const provider = normalizeProvider(runtime.provider);

  try {
    const { text, model } = await callLlm(
      buildPrompt(permit, chunks, mode),
      { ...runtime, provider },
    );
    const parsed = extractJson(text);
    if (!parsed) {
      return {
        ok: false,
        error: 'Model returned non-JSON; use template draft instead',
        fallback: 'template',
      };
    }

    const rankedRaw = Array.isArray(parsed.rankedLawIds)
      ? (parsed.rankedLawIds as unknown[]).map(String)
      : Array.isArray(parsed.usedCitationIds)
        ? (parsed.usedCitationIds as unknown[]).map(String)
        : [];
    const rankedLawIds = rankedRaw.filter((id) => allowedIds.has(id));

    // Hard gate again: only reorder among already-gated law candidates.
    const lawOrdered = applyLlmLawOrder(
      permit,
      rankedLawIds.length
        ? rankedLawIds
        : chunks.filter((c) => c.role === 'law').map((c) => c.id),
      3,
    );

    const usedRaw = Array.isArray(parsed.usedCitationIds)
      ? (parsed.usedCitationIds as unknown[]).map(String)
      : [];
    const extraIds = usedRaw.filter(
      (id) =>
        allowedIds.has(id) &&
        !lawOrdered.some((c) => c.id === id) &&
        chunks.find((c) => c.id === id)?.role !== 'law',
    );
    const usedCitationIds = [
      ...lawOrdered.map((c) => c.id),
      ...extraIds.slice(0, 2),
    ];

    return {
      ok: true,
      explanation:
        typeof parsed.explanation === 'string' && parsed.explanation.trim()
          ? parsed.explanation.trim()
          : brief.citizenExplanation,
      draft:
        typeof parsed.draft === 'string' && parsed.draft.trim()
          ? parsed.draft.trim()
          : '',
      usedCitationIds,
      rankedLawIds: lawOrdered.map((c) => c.id),
      disclaimer:
        typeof parsed.disclaimer === 'string' && parsed.disclaimer.trim()
          ? parsed.disclaimer.trim()
          : LEGAL_CORPUS_META.disclaimer,
      model,
    };
  } catch (err) {
    const hint =
      provider === 'openai'
        ? 'Check OPENAI_API_KEY / OPENAI_BASE_URL / OPENAI_MODEL'
        : 'Is Ollama running? (ollama serve)';
    const message =
      err instanceof Error
        ? err.name === 'AbortError'
          ? `${provider} timed out`
          : err.message
        : `${provider} request failed`;
    return {
      ok: false,
      error: `${message}. ${hint}`,
      fallback: 'template',
    };
  }
}
