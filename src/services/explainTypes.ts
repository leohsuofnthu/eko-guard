import type { PermitProperties } from '../types';

export interface ExplainRequestBody {
  permit: PermitProperties;
  chunkIds?: string[];
  mode?: 'explanation' | 'draft' | 'both';
}

export interface ExplainSuccess {
  ok: true;
  explanation: string;
  draft: string;
  /** Final law (+ related) ids after gated LLM re-rank + diversify. */
  usedCitationIds: string[];
  /** Raw LLM law preference order (subset of gated candidates). */
  rankedLawIds?: string[];
  disclaimer: string;
  model: string;
}

export interface ExplainFailure {
  ok: false;
  error: string;
  fallback?: 'template';
}

export type ExplainResponse = ExplainSuccess | ExplainFailure;
