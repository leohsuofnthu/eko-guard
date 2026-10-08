/**
 * Golden-set checks for tag-gated retrieval (anti-misleading citations).
 */
import type { HabitatLayerId, PermitProperties } from '../types';
import {
  analyzeLegalRisk,
  applyLlmLawOrder,
  primaryTagsForPermit,
  retrieveLawChunks,
} from '../services/legalAgent';

function stubPermit(
  partial: Partial<PermitProperties> & {
    id: string;
    conflictLayers: HabitatLayerId[];
  },
): PermitProperties {
  return {
    status: 'conflict',
    type: 'Lageraie',
    area: '1.2 ha',
    applicant: 'Test',
    ...partial,
  };
}

function assert(cond: boolean, msg: string, errors: string[]) {
  if (!cond) errors.push(msg);
}

/** Returns error messages; empty array = pass. */
export function runGoldenRetrievalChecks(): string[] {
  const errors: string[] = [];

  {
    const peat = stubPermit({
      id: 'P-PEAT',
      conflictLayers: ['peatlands'],
      conflictZoneName: 'Test soo',
    });
    assert(
      primaryTagsForPermit(peat).includes('peat') &&
        !primaryTagsForPermit(peat).includes('species'),
      'peat-only primary tags should include peat, not species',
      errors,
    );
    const ids = retrieveLawChunks(peat, 8).map((c) => c.id);
    assert(
      !ids.includes('bd-4-birds'),
      `peat-only must not retrieve bd-4-birds; got ${ids.join(',')}`,
      errors,
    );
    assert(
      ids.includes('peat-habitat'),
      `peat-only should retrieve peat-habitat; got ${ids.join(',')}`,
      errors,
    );
  }

  {
    const birds = stubPermit({
      id: 'P-BIRD',
      conflictLayers: ['birds'],
      conflictZoneName: 'Test SPA',
    });
    const ids = retrieveLawChunks(birds, 8).map((c) => c.id);
    assert(
      ids.includes('bd-4-birds') || ids.includes('lks-50-species-sites'),
      `birds-only should retrieve species law; got ${ids.join(',')}`,
      errors,
    );
    assert(
      !ids.includes('peat-habitat'),
      `birds-only must not retrieve peat-habitat; got ${ids.join(',')}`,
      errors,
    );
  }

  {
    const vep = stubPermit({
      id: 'P-VEP',
      conflictLayers: ['vep'],
    });
    assert(
      primaryTagsForPermit(vep).includes('vep'),
      'vep-only primary should include vep',
      errors,
    );
    const ids = retrieveLawChunks(vep, 8).map((c) => c.id);
    assert(
      !ids.includes('bd-4-birds'),
      `vep-only must not retrieve bd-4-birds; got ${ids.join(',')}`,
      errors,
    );
    assert(
      ids.includes('vep-key-habitat'),
      `vep-only should retrieve vep-key-habitat; got ${ids.join(',')}`,
      errors,
    );
    assert(
      !ids.includes('lks-30-conservation-zone'),
      `vep-only should not default to LKS §30; got ${ids.join(',')}`,
      errors,
    );
  }

  {
    const nat = stubPermit({
      id: 'P-NAT',
      conflictLayers: ['natura'],
    });
    const ids = retrieveLawChunks(nat, 8).map((c) => c.id);
    assert(
      ids.includes('hd-6-3') ||
        ids.includes('kehjs-3-natura') ||
        ids.includes('lks-natura-aim'),
      `natura should retrieve AA / KeHJS / LKS Natura; got ${ids.join(',')}`,
      errors,
    );
    assert(
      !ids.includes('peat-habitat'),
      `natura-only must not retrieve peat-habitat; got ${ids.join(',')}`,
      errors,
    );
  }

  {
    const both = stubPermit({
      id: 'P-BOTH',
      conflictLayers: ['birds', 'peatlands'],
    });
    // Default citizen cap (3) must still cover both habitat families.
    const ids = retrieveLawChunks(both, 3).map((c) => c.id);
    assert(
      ids.includes('bd-4-birds') ||
        ids.includes('lks-55-disturbance') ||
        ids.includes('lks-50-species-sites'),
      `birds+peat should keep species law in top-3; got ${ids.join(',')}`,
      errors,
    );
    assert(
      ids.includes('peat-habitat'),
      `birds+peat should keep peat-habitat in top-3 (diversify); got ${ids.join(',')}`,
      errors,
    );
  }

  {
    const safe = stubPermit({
      id: 'P-SAFE',
      status: 'safe',
      conflictLayers: [],
    });
    const brief = analyzeLegalRisk(safe);
    assert(brief.confidence === 'blocked', 'safe permit confidence blocked', errors);
    assert(brief.citations.length === 0, 'safe permit must have no citations', errors);
  }

  {
    const withReason = stubPermit({
      id: 'P-REASON',
      conflictLayers: ['birds'],
      reason: 'Tulenevalt LKS § 50 püsielupaiga kaitserežiimist…',
    });
    const ids = retrieveLawChunks(withReason, 5).map((c) => c.id);
    assert(
      ids.includes('lks-50-species-sites'),
      `reason citing § 50 should boost lks-50; got ${ids.join(',')}`,
      errors,
    );
    const brief = analyzeLegalRisk(withReason);
    assert(brief.confidence === 'high', 'reason present → high confidence', errors);
    assert(brief.citizenExplanation.length > 40, 'citizen explanation non-empty', errors);
    assert(
      brief.citations.length <= 3,
      `citizen-facing law cites capped at 3; got ${brief.citations.length}`,
      errors,
    );
  }

  {
    const birds = stubPermit({
      id: 'P-EX',
      conflictLayers: ['birds'],
      reason: 'Test',
    });
    const brief = analyzeLegalRisk(birds);
    assert(
      brief.citations.every((c) => c.role === 'law'),
      'citations must be law role only',
      errors,
    );
    assert(
      brief.explainers.every((c) => c.role === 'explainer'),
      'explainers must be explainer role',
      errors,
    );
  }

  {
    const thinning = stubPermit({
      id: 'P-THIN',
      conflictLayers: ['birds'],
      type: 'Harvendusraie',
    });
    const clear = stubPermit({
      id: 'P-CLEAR',
      conflictLayers: ['birds'],
      type: 'Lageraie',
    });
    const thinBrief = analyzeLegalRisk(thinning);
    const clearBrief = analyzeLegalRisk(clear);
    assert(
      thinBrief.citations.some((c) => c.tags.includes('species')),
      'thinning birds alert still gets species law',
      errors,
    );
    assert(
      clearBrief.findings.some((f) => f.id === 'lageraie'),
      'clear-cut should flag lageraie finding',
      errors,
    );
  }

  {
    const both = stubPermit({
      id: 'P-LLM-ORDER',
      conflictLayers: ['birds', 'peatlands'],
    });
    const ordered = applyLlmLawOrder(
      both,
      ['peat-habitat', 'bd-4-birds', 'invented-statute', 'lks-4-objects'],
      3,
    ).map((c) => c.id);
    assert(
      !ordered.includes('invented-statute'),
      `LLM order must drop unknown ids; got ${ordered.join(',')}`,
      errors,
    );
    assert(
      ordered.includes('peat-habitat'),
      `LLM order + diversify should keep peat; got ${ordered.join(',')}`,
      errors,
    );
    assert(
      ordered.includes('bd-4-birds') ||
        ordered.includes('lks-55-disturbance') ||
        ordered.includes('lks-50-species-sites'),
      `LLM order + diversify should keep species law; got ${ordered.join(',')}`,
      errors,
    );
    assert(
      ordered[0] === 'peat-habitat',
      `LLM preferred peat-habitat first when gated; got ${ordered.join(',')}`,
      errors,
    );
  }

  return errors;
}
