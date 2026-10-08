import { HABITAT_LAYER_BY_ID } from '../config/habitatLayers';
import type { HabitatLayerId, PermitProperties } from '../types';
import {
  LEGAL_CORPUS,
  LEGAL_CORPUS_META,
  type CorpusRole,
  type LawChunk,
  type LawTag,
} from '../legal/corpus';

export type LegalRiskLevel = 'high' | 'medium' | 'low' | 'none';
export type RetrievalConfidence = 'high' | 'medium' | 'blocked';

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
  /** Citeable law chunks only (role === law) */
  citations: LawChunk[];
  explainers: LawChunk[];
  procedure: LawChunk[];
  confidence: RetrievalConfidence;
  /** Plain-language template explanation for citizens */
  citizenExplanation: string;
  checklist: { label: string; status: 'flag' | 'ok' | 'unknown'; note: string }[];
  disclaimer: string;
}

/** Habitat-driven primary tags used for the hard retrieval gate. */
export function primaryTagsForPermit(permit: PermitProperties): LawTag[] {
  const layers = permit.conflictLayers ?? [];
  const tags = new Set<LawTag>();
  if (layers.includes('birds')) tags.add('species');
  if (layers.includes('peatlands')) tags.add('peat');
  if (layers.includes('vep')) tags.add('vep');
  if (layers.includes('protected') || layers.includes('hoiuala')) {
    tags.add('protected-area');
  }
  if (layers.includes('natura')) tags.add('natura');
  return [...tags];
}

/** Broader tags for scoring (includes felling/procedure context). */
export function tagsForPermit(permit: PermitProperties): LawTag[] {
  const tags = new Set<LawTag>(['felling', 'procedure', ...primaryTagsForPermit(permit)]);
  const layers = permit.conflictLayers ?? [];
  if (layers.includes('birds')) tags.add('natura');
  if (layers.includes('peatlands')) {
    tags.add('natura');
    tags.add('protected-area');
  }
  if (permit.status === 'conflict' && tags.size <= 2) {
    tags.add('protected-area');
  }
  return [...tags];
}

/**
 * Hard gate: avoid misleading cross-habitat citations
 * (e.g. peat-only must not retrieve Birds Directive-only law).
 */
export function passesTagGate(
  chunk: LawChunk,
  primaryTags: LawTag[],
): boolean {
  if (primaryTags.length === 0) return false;

  // Procedural / how-to explainers apply to any spatial conflict.
  if (chunk.role === 'procedure') return true;
  if (
    chunk.role === 'explainer' &&
    chunk.tags.every((t) => t === 'procedure' || t === 'felling')
  ) {
    return true;
  }

  const hit = chunk.tags.some((t) => primaryTags.includes(t));
  if (!hit) return false;

  // Species-specialised law only when birds/species conflict is present,
  // unless the chunk is also peat-tagged and peat is in play.
  if (chunk.tags.includes('species') && !primaryTags.includes('species')) {
    if (!(chunk.tags.includes('peat') && primaryTags.includes('peat'))) {
      return false;
    }
  }

  // Peat-specialised law only when peatlands are on the map
  // (stops natura-only alerts from pulling peat-habitat).
  if (chunk.tags.includes('peat') && !primaryTags.includes('peat')) {
    return false;
  }

  // VEP-specialised law only when VEP layer is present.
  if (chunk.tags.includes('vep') && !primaryTags.includes('vep')) {
    return false;
  }

  return true;
}

function reasonBoost(chunk: LawChunk, reason: string): number {
  if (!reason.trim()) return 0;
  const r = reason.toLowerCase();
  let boost = 0;
  const sectionKey = chunk.section.toLowerCase().replace(/\s+/g, '');
  if (sectionKey && r.includes(sectionKey.slice(0, 12))) boost += 4;
  // Common Estonian / EN citation cues
  const cues = [
    chunk.actShort.toLowerCase(),
    ...chunk.section.match(/§\s*\d+/gi) ?? [],
    ...chunk.section.match(/art\.?\s*\d+/gi) ?? [],
  ];
  for (const cue of cues) {
    if (cue.length > 2 && r.includes(cue.toLowerCase())) boost += 3;
  }
  if (/natura/i.test(reason) && chunk.tags.includes('natura')) boost += 2;
  if (/linnu|bird|spa|püsielupaik/i.test(reason) && chunk.tags.includes('species')) {
    boost += 2;
  }
  if (/soo|peat|turvas/i.test(reason) && chunk.tags.includes('peat')) boost += 2;
  return boost;
}

function scoreChunk(
  chunk: LawChunk,
  tags: LawTag[],
  query: string,
  reason: string,
): number {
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
  if (tags.includes('vep') && chunk.tags.includes('vep')) score += 3;
  score += reasonBoost(chunk, reason);
  return score;
}

const SCORE_FLOOR = 3;

/**
 * Take top `limit` chunks but guarantee ≥1 hit per primary habitat tag
 * when possible (e.g. birds+peat keeps both species and peat law).
 */
export function diversifyByPrimaryTags(
  ranked: { chunk: LawChunk; score: number }[],
  primary: LawTag[],
  limit: number,
): LawChunk[] {
  if (ranked.length === 0 || limit <= 0) return [];

  const picked: LawChunk[] = [];
  const used = new Set<string>();

  for (const tag of primary) {
    if (picked.length >= limit) break;
    const hit = ranked.find(
      (x) => !used.has(x.chunk.id) && x.chunk.tags.includes(tag),
    );
    if (!hit) continue;
    picked.push(hit.chunk);
    used.add(hit.chunk.id);
  }

  for (const x of ranked) {
    if (picked.length >= limit) break;
    if (used.has(x.chunk.id)) continue;
    picked.push(x.chunk);
    used.add(x.chunk.id);
  }

  return picked;
}

/** Gated + scored candidates (deterministic). Empty if no primary habitat tags. */
export function listGatedScored(
  permit: PermitProperties,
  role: CorpusRole,
): { chunk: LawChunk; score: number }[] {
  const primary = primaryTagsForPermit(permit);
  if (primary.length === 0) return [];

  const tags = tagsForPermit(permit);
  const query = [
    permit.type,
    permit.conflictZoneName,
    ...(permit.conflictLayers ?? []),
  ].join(' ');
  const reason = permit.reason ?? '';

  return LEGAL_CORPUS.filter((c) => c.role === role)
    .filter((c) => passesTagGate(c, primary))
    .map((chunk) => ({
      chunk,
      score: scoreChunk(chunk, tags, query, reason),
    }))
    .filter(
      (x) =>
        x.score >= SCORE_FLOOR || role === 'procedure' || role === 'explainer',
    )
    .sort((a, b) => b.score - a.score);
}

function retrieveByRole(
  permit: PermitProperties,
  role: CorpusRole,
  limit: number,
): LawChunk[] {
  const primary = primaryTagsForPermit(permit);
  if (primary.length === 0) return [];
  return diversifyByPrimaryTags(listGatedScored(permit, role), primary, limit);
}

/**
 * Apply LLM-preferred law id order on top of the hard tag gate.
 * Unknown ids are dropped; diversify still keeps ≥1 chunk per primary habitat when possible.
 */
export function applyLlmLawOrder(
  permit: PermitProperties,
  orderedIds: string[],
  limit = 3,
): LawChunk[] {
  const primary = primaryTagsForPermit(permit);
  const scored = listGatedScored(permit, 'law');
  if (scored.length === 0 || limit <= 0) return [];

  const byId = new Map(scored.map((x) => [x.chunk.id, x]));
  const preference: { chunk: LawChunk; score: number }[] = [];
  const used = new Set<string>();
  let rankScore = 10_000;

  for (const id of orderedIds) {
    const hit = byId.get(id);
    if (!hit || used.has(id)) continue;
    preference.push({ chunk: hit.chunk, score: rankScore-- });
    used.add(id);
  }
  for (const x of scored) {
    if (used.has(x.chunk.id)) continue;
    preference.push(x);
  }

  const diversified = diversifyByPrimaryTags(preference, primary, limit);
  // Keep habitat coverage, but present selected cites in LLM preference order.
  const llmRank = new Map(orderedIds.map((id, i) => [id, i]));
  return diversified.slice().sort((a, b) => {
    const ra = llmRank.has(a.id) ? llmRank.get(a.id)! : 10_000;
    const rb = llmRank.has(b.id) ? llmRank.get(b.id)! : 10_000;
    if (ra !== rb) return ra - rb;
    return a.id.localeCompare(b.id);
  });
}

/** Retrieve top law chunks for a permit conflict context (law role only). */
export function retrieveLawChunks(
  permit: PermitProperties,
  limit = 3,
): LawChunk[] {
  return retrieveByRole(permit, 'law', limit);
}

export function retrieveExplainers(
  permit: PermitProperties,
  limit = 3,
): LawChunk[] {
  return retrieveByRole(permit, 'explainer', limit);
}

export function retrieveProcedure(
  permit: PermitProperties,
  limit = 2,
): LawChunk[] {
  const primary = primaryTagsForPermit(permit);
  if (primary.length === 0) return [];
  return LEGAL_CORPUS.filter((c) => c.role === 'procedure').slice(0, limit);
}

export function retrievalConfidence(
  permit: PermitProperties,
  law: LawChunk[],
): RetrievalConfidence {
  const hasConflict =
    permit.status === 'conflict' || (permit.conflictLayers?.length ?? 0) > 0;
  if (!hasConflict) return 'blocked';
  if (law.length === 0) return 'blocked';
  if (permit.reason?.trim()) return 'high';
  return 'medium';
}

/** Short plain-language summary for non-technical users (2–3 sentences). */
export function buildCitizenExplanation(
  permit: PermitProperties,
  explainers: LawChunk[],
  confidence: RetrievalConfidence,
): string {
  if (confidence === 'blocked') {
    return 'The map flagged a possible issue, but we do not have enough matching law text to explain it safely yet. Ask an NGO or the Environmental Board to check before relying on a letter.';
  }

  const layers = permit.conflictLayers ?? [];
  const zone = permit.conflictZoneName ?? 'a protected nature area';
  const layerBits = layers
    .map((id) => HABITAT_LAYER_BY_ID[id]?.label ?? id)
    .join(', ');

  const overlap =
    permit.overlapPercent != null ? ` (about ${permit.overlapPercent}% of the cutting area)` : '';

  const what = `This logging permit overlaps ${zone}${layerBits ? ` — ${layerBits}` : ''}${overlap}.`;
  const why =
    explainers[0]?.text ??
    'Protected nature rules may apply, so the Board should check before cutting goes ahead.';
  const next = permit.reason?.trim()
    ? 'Compare the Board’s written reason with what the map shows. If the habitat is not mentioned, you can ask for a review.'
    : 'The Board’s written reason is not loaded yet — ask for it, then compare it with the map.';

  return `${what} ${why} ${next}`;
}

export function citizenConfidenceLabel(
  confidence: RetrievalConfidence,
): { label: string; hint: string } {
  if (confidence === 'high') {
    return {
      label: 'Checked',
      hint: 'Map match plus Board reason on file',
    };
  }
  if (confidence === 'medium') {
    return {
      label: 'Needs a closer look',
      hint: 'Map match found; Board reason missing or incomplete',
    };
  }
  return {
    label: 'Not ready',
    hint: 'Not enough to draft a letter automatically',
  };
}

function isClearCut(permit: PermitProperties): boolean {
  return /lageraie|clear-?cut/i.test(permit.type);
}

function layerLabel(id: HabitatLayerId): string {
  const def = HABITAT_LAYER_BY_ID[id];
  return def ? `${def.label} (${def.typeName})` : id;
}

/**
 * Rule-based legal triage grounded in the curated corpus.
 * Does not call an LLM — cites retrieved §§ for human review.
 */
export function analyzeLegalRisk(permit: PermitProperties): LegalRiskBrief {
  const citations = retrieveLawChunks(permit);
  const explainers = retrieveExplainers(permit);
  const procedure = retrieveProcedure(permit);
  const confidence = retrievalConfidence(permit, citations);
  const citizenExplanation = buildCitizenExplanation(
    permit,
    explainers,
    confidence,
  );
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
      citations: [],
      explainers: [],
      procedure: [],
      confidence: 'blocked',
      citizenExplanation:
        'No map conflict under current filters. Nothing to translate into an appeal from spatial evidence alone.',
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
    label: 'Spatial hit on EELIS protection layer',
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

  if (layers.includes('vep')) {
    findings.push({
      id: 'vep',
      severity: 'high',
      title: 'Key habitat (VEP) conflict',
      detail:
        'Vääriselupaik intersection is a strong signal that commercial felling may destroy a protected forest habitat structure. Demand site-level verification and any VEP contract / protection exception.',
    });
    checklist.push({
      label: 'VEP key-habitat compatibility',
      status: 'flag',
      note: 'Check VEP status and management restrictions',
    });
  }

  if (layers.includes('natura') || layers.includes('protected') || layers.includes('hoiuala')) {
    findings.push({
      id: 'protected-site',
      severity: 'high',
      title: 'Protected / Natura site regime',
      detail:
        'Intersection with Natura habitat sites, kaitsealad, or hoiualad engages LKS site-protection rules and often Natura screening / assessment duties before felling can proceed lawfully.',
    });
    checklist.push({
      label: 'Site protection / Natura assessment',
      status: 'flag',
      note: 'Confirm zone type and whether screening exists',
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
    label: 'Retrieval confidence',
    status: confidence === 'blocked' ? 'flag' : confidence === 'high' ? 'ok' : 'unknown',
    note:
      confidence === 'blocked'
        ? 'No safe law match — draft blocked'
        : confidence === 'high'
          ? 'Tag-matched law + official reason present'
          : 'Tag-matched law; reason missing or incomplete',
  });

  checklist.push({
    label: 'Site-specific kaitse-eeskiri checked',
    status: 'unknown',
    note: 'Corpus has general LKS rules — confirm local protection rules',
  });

  const highCount = findings.filter((f) => f.severity === 'high').length;
  const risk: LegalRiskLevel =
    confidence === 'blocked'
      ? 'medium'
      : highCount >= 1
        ? 'high'
        : 'medium';

  const summary =
    confidence === 'blocked'
      ? `Spatial conflict on ${permit.id} but retrieval is blocked — verify manually; automatic citations withheld.`
      : risk === 'high'
        ? `High triage risk: ${permit.id} overlaps protected habitat${
            clearCut ? ' with clear-cutting' : ''
          }. Recommend suspension request citing LKS + Natura/KeHJS.`
        : `Elevated triage risk for ${permit.id}. Verify Natura assessment and site rules before accepting the notification as lawful.`;

  return {
    risk,
    summary,
    findings,
    citations: confidence === 'blocked' ? [] : citations,
    explainers,
    procedure,
    confidence,
    citizenExplanation,
    checklist,
    disclaimer: LEGAL_CORPUS_META.disclaimer,
  };
}

export function formatCitation(chunk: LawChunk): string {
  return `${chunk.actShort} ${chunk.section} — ${chunk.title}`;
}
