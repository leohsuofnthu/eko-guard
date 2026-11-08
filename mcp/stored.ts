// Tools that read the national copy in Postgres. Registered only when DATABASE_URL is set,
// so the server still runs on public data alone.
import { Pool } from 'pg';
import { z } from 'zod';

import { platform } from './links';
import { coverage, findArea, rankNotices, regionSummary, type Area } from '../ingest/src/queries';

const text = (o: unknown) => ({ content: [{ type: 'text' as const, text: typeof o === 'string' ? o : JSON.stringify(o, null, 1) }] });
const osm = (lat: number, lon: number) => `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=14/${lat.toFixed(5)}/${lon.toFixed(5)}`;
const LICENCE = 'Data: Estonian Forest Register (Metsaregister), Keskkonnaamet/EELIS, Maa- ja Ruumiamet (ETAK) via public WFS, CC BY 4.0. Screening aid only, not a legal finding.';

export function storedPool(url = process.env.DATABASE_URL): Pool | null {
  return url ? new Pool({ connectionString: url, max: 3, statement_timeout: 20_000 }) : null;
}

async function resolve(db: Pool, name?: string): Promise<{ area?: Area; note?: string; error?: string }> {
  if (!name) return {};
  const f = await findArea(db, name);
  if (!f.area) return { error: `No county or municipality called "${name}". Use an Estonian name such as Pärnu, Saare, Harju, Kuusalu vald.` };
  return { area: f.area, note: f.others.length ? `"${name}" matched ${f.area.name}; other matches: ${f.others.join(' | ')}.` : undefined };
}

export function registerStoredTools(s: { registerTool: (...a: any[]) => unknown }, db: Pool) {
  const areaArg = z.string().min(2).max(60).optional().describe('County or municipality name, e.g. "Pärnu" or "Kuusalu vald". Omit for the whole country.');

  s.registerTool('rank_notices', {
    description: 'The triage list: felling notices approved in the last N days in a county or municipality (or the whole country), ranked by the Cumulus screening rank, from the stored national copy (fast, no live fetching). The rank combines how sensitive the place is (protected, Natura, bird, old-forest, compensation areas), how much cutting is already around it, overlap with the spring nesting season without a nesting condition in the decision, and clear-felling. A high rank means "look at this first", never "this permit is unlawful". The answer says how many notices in the window have not been scored yet.',
    inputSchema: {
      area: areaArg,
      days: z.number().int().min(1).max(4000).default(7),
      limit: z.number().int().min(1).max(50).default(15),
      min_sensitivity: z.enum(['low', 'medium', 'high']).optional(),
      only_missing_nesting_condition: z.boolean().default(false).describe('Only notices that overlap 15 Apr–15 Jul with a meaningful share of nesting-sensitive area but whose decision text has no nesting-season condition'),
    },
  }, async (a: any) => {
    const r = await resolve(db, a.area); if (r.error) return text(r.error);
    const [rows, cov] = await Promise.all([
      rankNotices(db, { area: r.area, days: a.days, limit: a.limit, minSensitivity: a.min_sensitivity, onlyMissingCondition: a.only_missing_nesting_condition }),
      coverage(db, r.area, a.days),
    ]);
    return text({
      area: r.area ? `${r.area.name} (${r.area.kind})` : 'Estonia', days: a.days,
      coverage: { ...cov, note: cov.unscored + cov.failed ? `${cov.unscored + cov.failed} of ${cov.notices} notices in this window are not scored yet; they cannot appear below.` : 'All notices in this window are scored.' },
      ranked: rows.map((n: any) => ({
        id: n.id, approved: n.approved, valid_until: n.valid_until, types: n.types, area_ha: n.area_ha, stands: n.stands, owner: n.owner,
        place: [n.settlement, n.municipality, n.county].filter(Boolean).join(', '),
        rank: n.rank, sensitivity: n.sensitivity, why_sensitive: (n.why ?? []).slice(0, 3), inside: n.inside,
        pressure_tier: n.pressure_tier, county_percentile: n.county_percentile, national_percentile: n.pressure_percentile,
        spans_nesting_season: n.spans_nesting_season, missing_nesting_condition: n.missing_condition, clear_felling: n.clear_felling,
        suggested_action: n.action, days_left_to_dispute_estimate: n.days_left, gaps: (n.gaps ?? []).slice(0, 3), map: osm(n.lat, n.lon), open_in_platform: platform(n.id),
      })),
      how_to_go_deeper: 'Call assess_permit with an id for the full live assessment and decision text. Each notice has an open_in_platform link: it opens the notice on the Cumulus map with its layers (old forest, shore zones, nesting peace, nearby cutting) and evidence list.',
      warnings: [r.note, 'Dispute window is an estimate (30 days from approval): check the real deadline in the decision.'].filter(Boolean),
      read_blind_spots_resource: 'forestry://meta/blind-spots', licence: LICENCE,
    });
  });

  s.registerTool('region_summary', {
    description: 'Overview of recent felling in a county or municipality (or the whole country) from the stored national copy: notices and hectares, clear-felling count, how many are scored high/medium/low for pressure and sensitivity, how many overlap the nesting season without a nesting condition, the municipalities with the most area, and how fresh and complete the data is. Use it before rank_notices to see whether a region is worth a closer look.',
    inputSchema: { area: areaArg, days: z.number().int().min(1).max(4000).default(30) },
  }, async (a: any) => {
    const r = await resolve(db, a.area); if (r.error) return text(r.error);
    const [sum, cov] = await Promise.all([regionSummary(db, r.area, a.days), coverage(db, r.area, a.days)]);
    return text({
      area: r.area ? `${r.area.name} (${r.area.kind})` : 'Estonia', days: a.days, ...sum, coverage: cov,
      warnings: [r.note, cov.unscored + cov.failed ? `Tier and nesting counts cover only the ${cov.scored} scored notices of ${cov.notices}.` : null,
        'Counts are of notices approved in the window, by approval date; later changes or annulments are not reflected yet.'].filter(Boolean),
      read_blind_spots_resource: 'forestry://meta/blind-spots', licence: LICENCE,
    });
  });
}
