import type { HabitatLayerId, PermitProperties } from '../types';
import {
  LEGAL_CORPUS,
  LEGAL_CORPUS_META,
  type LawChunk,
  type LawTag,
} from '../legal/corpus';

export type LegalRiskLevel = 'high' | 'medium' | 'low' | 'none';

export interface LegalFinding {
  id: string;
  severity: LegalRiskLevel;
  title: string;
  detail: string;
}

export interface LegalRiskBrief {
  risk: LegalRiskLevel;
  summary: string;
  findings: LegalFinding[];
  citations: LawChunk[];
  checklist: { label: string; status: 'flag' | 'ok' | 'unknown'; note: string }[];
  disclaimer: string;
}

function tagsForPermit(permit: PermitProperties): LawTag[] {
  const tags = new Set<LawTag>(['felling', 'procedure']);
  const layers = permit.conflictLayers ?? [];
  if (layers.includes('birds')) {
    tags.add('species');
    tags.add('natura');
  }
  if (layers.includes('peatlands')) {
    tags.add('peat');
    tags.add('natura');
    tags.add('protected-area');
  }
  if (permit.status === 'conflict') {
    tags.add('protected-area');
  }
  return [...tags];
}

function scoreChunk(chunk: LawChunk, tags: LawTag[], query: string): number {
  let score = 0;
  for (const t of tags) {
    if (chunk.tags.includes(t)) score += 3;
  }
  const q = query.toLowerCase();
  const hay = `${chunk.title} ${chunk.text} ${chunk.section}`.toLowerCase();
  for (const word of q.split(/\W+/).filter((w) => w.length > 3)) {
    if (hay.includes(word)) score += 1;
  }
  if (tags.includes('species') && chunk.tags.includes('species')) score += 2;
  if (tags.includes('peat') && chunk.tags.includes('peat')) score += 2;
  return score;
}

/** Retrieve top law chunks for a permit conflict context. */
export function retrieveLawChunks(
  permit: PermitProperties,
  limit = 5,
): LawChunk[] {
  const tags = tagsForPermit(permit);
  const query = [
    permit.type,
    permit.conflictZoneName,
    ...(permit.conflictLayers ?? []),
    permit.reason ?? '',
  ].join(' ');

  return [...LEGAL_CORPUS]
    .map((chunk) => ({ chunk, score: scoreChunk(chunk, tags, query) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.chunk);
}

function isClearCut(permit: PermitProperties): boolean {
  return /lageraie|clear-?cut/i.test(permit.type);
}

function layerLabel(id: HabitatLayerId): string {
  return id === 'birds' ? 'EOÜ bird area (EELIS kr_linnuala)' : 'peatland (EELIS sood)';
}

/**
 * Rule-based legal triage grounded in the curated corpus.
 * Does not call an LLM — cites retrieved §§ for human review.
 */
export function analyzeLegalRisk(permit: PermitProperties): LegalRiskBrief {
  const citations = retrieveLawChunks(permit);
  const findings: LegalFinding[] = [];
  const checklist: LegalRiskBrief['checklist'] = [];

  const layers = permit.conflictLayers ?? [];
  const hasConflict = permit.status === 'conflict' || layers.length > 0;
  const clearCut = isClearCut(permit);

  if (!hasConflict) {
    return {
      risk: 'none',
      summary:
        'No spatial intersection with active NGO habitat layers — no automatic legal conflict flagged.',
      findings: [],
      citations: retrieveLawChunks({ ...permit, conflictLayers: ['birds'] }, 2),
      checklist: [
        {
          label: 'Spatial intersection with protected habitat',
          status: 'ok',
          note: 'Not detected under current filters',
        },
      ],
      disclaimer: LEGAL_CORPUS_META.disclaimer,
    };
  }

  findings.push({
    id: 'spatial-hit',
    severity: 'high',
    title: 'Spatial intersection with protected habitat layer',
    detail: `Permit ${permit.id} intersects ${layers.map(layerLabel).join(' and ')}${
      permit.conflictZoneName ? ` (${permit.conflictZoneName})` : ''
    }${
      permit.overlapPercent != null
        ? ` with ~${permit.overlapPercent}% polygon overlap`
        : ''
    }. Under LKS protected-object and Natura rules, significant effects cannot be casually excluded.`,
  });

  checklist.push({
    label: 'Spatial hit on EELIS bird / peatland layer',
    status: 'flag',
    note: layers.map(layerLabel).join(', '),
  });

  if (layers.includes('birds')) {
    findings.push({
      id: 'birds-spa',
      severity: 'high',
      title: 'Possible SPA / species-habitat conflict',
      detail:
        'Bird-area intersection engages Birds Directive Art. 4 duties and LKS species / species-protection site rules. Nesting-season disturbance and habitat deterioration are primary risk vectors.',
    });
    checklist.push({
      label: 'Species / SPA deterioration or disturbance risk',
      status: 'flag',
      note: 'Review nesting period and site protection rules',
    });
  }

  if (layers.includes('peatlands')) {
    findings.push({
      id: 'peat',
      severity: 'high',
      title: 'Peatland / wetland habitat risk',
      detail:
        'Overlap with mapped peatlands raises LKS hoiuala / Natura habitat-function concerns (hydrology, structure, typical species). Clear-cutting or heavy canopy removal heightens this risk.',
    });
    checklist.push({
      label: 'Peatland habitat structure / hydrology',
      status: 'flag',
      note: 'Confirm Natura habitat type and drainage effects',
    });
  }

  if (clearCut) {
    findings.push({
      id: 'lageraie',
      severity: 'high',
      title: 'Clear-cutting (lageraie) in sensitive zone',
      detail:
        'Lageraie is often prohibited by default in limited management zones and is the most aggressive felling type against bird and peatland habitats. Demand explicit legal basis / protection-rule exception.',
    });
    checklist.push({
      label: 'Felling type compatible with zone rules',
      status: 'flag',
      note: permit.type,
    });
  } else {
    checklist.push({
      label: 'Felling type compatible with zone rules',
      status: 'unknown',
      note: permit.type || 'Unknown type — verify against kaitse-eeskiri',
    });
  }

  const hasNaturaCitation = citations.some((c) => c.tags.includes('natura'));
  if (hasNaturaCitation) {
    findings.push({
      id: 'natura-aa',
      severity: 'medium',
      title: 'Natura screening / appropriate assessment gap?',
      detail:
        'KeHJS § 3 (1) 2) and Habitats Directive Art. 6(3) require assessment when significant effects on a Natura site cannot be excluded. Check whether screening or AA exists for this metsateatis.',
    });
    checklist.push({
      label: 'Documented Natura screening / AA',
      status: 'unknown',
      note: 'Not verified in Metsaregister payload — request from board',
    });
  }

  if (permit.reason) {
    checklist.push({
      label: 'Official decision reason reviewed',
      status: 'ok',
      note: 'otsuse põhjendus present — compare to map evidence',
    });
  } else {
    checklist.push({
      label: 'Official decision reason reviewed',
      status: 'unknown',
      note: 'No otsuse põhjendus in payload',
    });
  }

  checklist.push({
    label: 'Site-specific kaitse-eeskiri checked',
    status: 'unknown',
    note: 'Corpus has general LKS rules — confirm local protection rules',
  });

  const highCount = findings.filter((f) => f.severity === 'high').length;
  const risk: LegalRiskLevel =
    highCount >= 2 ? 'high' : highCount === 1 ? 'high' : 'medium';

  const summary =
    risk === 'high'
      ? `High triage risk: ${permit.id} overlaps protected habitat${
          clearCut ? ' with clear-cutting' : ''
        }. Recommend suspension request citing LKS + Natura/KeHJS.`
      : `Elevated triage risk for ${permit.id}. Verify Natura assessment and site rules before accepting the notification as lawful.`;

  return {
    risk,
    summary,
    findings,
    citations,
    checklist,
    disclaimer: LEGAL_CORPUS_META.disclaimer,
  };
}

export function formatCitation(chunk: LawChunk): string {
  return `${chunk.actShort} ${chunk.section} — ${chunk.title}`;
}
