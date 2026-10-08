/**
 * Golden-set checks for tag-gated retrieval (anti-misleading citations).
 */
import type { HabitatLayerId, PermitProperties } from '../types';
import {
  analyzeLegalRisk,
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
      ids.includes('peat-habitat') || ids.includes('lks-natura-aim'),
      `peat-only should retrieve peat/natura habitat law; got ${ids.join(',')}`,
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
    const ids = retrieveLawChunks(vep, 8).map((c) => c.id);
    assert(
      !ids.includes('bd-4-birds'),
      `vep-only must not retrieve bd-4-birds; got ${ids.join(',')}`,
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
      ids.includes('hd-6-3') || ids.includes('kehjs-3-natura'),
      `natura should retrieve AA / KeHJS; got ${ids.join(',')}`,
      errors,
    );
  }

  {
    const both = stubPermit({
      id: 'P-BOTH',
      conflictLayers: ['birds', 'peatlands'],
    });
    const ids = retrieveLawChunks(both, 10).map((c) => c.id);
    assert(
      ids.includes('bd-4-birds') || ids.includes('lks-55-disturbance'),
      `birds+peat should allow species law; got ${ids.join(',')}`,
      errors,
    );
    assert(
      ids.includes('peat-habitat') || ids.includes('lks-hoiuala-logging'),
      `birds+peat should allow peat law; got ${ids.join(',')}`,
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

  return errors;
}
