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
  usedCitationIds: string[];
  disclaimer: string;
  model: string;
}

export interface ExplainFailure {
  ok: false;
  error: string;
  fallback?: 'template';
}

export type ExplainResponse = ExplainSuccess | ExplainFailure;
