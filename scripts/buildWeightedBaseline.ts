/**
 * Rebuilds the notice-pressure baseline after the satellite re-weighting: scores every sampled circle exactly as the
 * popup does, with and without applyNoticeTreeWeights, so the two can be compared on the same stands.
 *
 *   npx tsx scripts/buildWeightedBaseline.ts <work folder of pipeline/baseline.py> [out.json]
 *
 * The work folder holds b<i>/meta.json and b<i>/notices.json for each sampled circle. Needs network access to the
 * Estonian GeoServer (same layers the popup reads). Paste the "weighted" output into WEIGHTED_BASELINE in
 * src/config/nationalBaseline.ts, and the "observed" part of baseline_observed.json into OBSERVED_BASELINE.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Feature, Polygon } from 'geojson';

import { WINDOW_YEAR_OPTIONS } from '../src/config/accumulatedImpact';
import { applyNoticeTreeWeights, computeAccumulatedImpact } from '../src/services/accumulatedImpact';
import { fetchPressureNear } from '../src/services/pressureLayers';
import type { PermitFeature } from '../src/types';

// The popup reaches the GeoServer through a same-origin proxy; from Node go straight to it.
const realFetch = globalThis.fetch;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  return realFetch(url.startsWith('/api/geoserver') ? `https://gsavalik.envir.ee/geoserver${url.slice('/api/geoserver'.length)}` : input, init);
}) as typeof fetch;

const RADII = [1, 3, 5];
const dir = process.argv[2];
const outPath = process.argv[3] ?? 'weighted_baseline.json';
if (!dir) throw new Error('usage: buildWeightedBaseline.ts <work folder> [out.json]');

const focusAt = (lon: number, lat: number, id: string): PermitFeature => {
  const d = 0.0005;
  const geometry: Polygon = { type: 'Polygon', coordinates: [[[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d], [lon - d, lat - d]]] };
  return { type: 'Feature', geometry, properties: { id } } as unknown as Feature<Polygon> as PermitFeature;
};

const deciles = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return Array.from({ length: 11 }, (_, i) => {
    const pos = (i / 10) * (s.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return Math.round((s[lo] + (s[hi] - s[lo]) * (pos - lo)) * 10) / 10;
  });
};

const plain: Record<string, number[]> = {};
const weighted: Record<string, number[]> = {};
let used = 0;

const main = async () => {
  const samples = readdirSync(dir).filter((d) => /^b\d+$/.test(d));
  const rows: { nr: string; lon: number; lat: number; date: string; notices: Record<string, { open: number; px: number }> }[] = [];
  for (const d of samples) {
    try {
      const meta = JSON.parse(readFileSync(join(dir, d, 'meta.json'), 'utf8'));
      if (meta.coverage < 0.85 || meta.sharesByRadiusKm['3'].forestHa < 300) continue; // same filter as baseline.py
      // sample.json names the notice this circle is centred on, so it is left out of its own score like in the popup
      const nr = String(JSON.parse(readFileSync(join(dir, d, 'sample.json'), 'utf8')).nr);
      rows.push({ nr, lon: meta.lon, lat: meta.lat, date: meta.scene.date, notices: JSON.parse(readFileSync(join(dir, d, 'notices.json'), 'utf8')) });
    } catch {
      /* unfinished sample */
    }
  }
  console.log(`${rows.length} usable samples`);

  const scores: Record<string, { plain: number[]; weighted: number[] }> = {};
  for (const row of rows) {
    const data = await fetchPressureNear(row.lon, row.lat, 5, AbortSignal.timeout(120_000));
    if (data.failed.length) {
      console.log(`skipping ${row.lon},${row.lat}: ${data.failed.join(', ')} failed`);
      continue;
    }
    used += 1;
    const focus = focusAt(row.lon, row.lat, row.nr);
    const reweighted = applyNoticeTreeWeights(data.items, row.notices, row.date);
    for (const r of RADII) {
      for (const w of WINDOW_YEAR_OPTIONS) {
        const key = `${r}|${w}`;
        const s = (scores[key] ??= { plain: [], weighted: [] });
        s.plain.push(computeAccumulatedImpact(focus, data.items, { radiusKm: r, windowYears: w }).score);
        s.weighted.push(computeAccumulatedImpact(focus, reweighted, { radiusKm: r, windowYears: w }).score);
      }
    }
  }

  for (const [key, s] of Object.entries(scores)) {
    plain[key] = deciles(s.plain);
    weighted[key] = deciles(s.weighted);
  }
  const out = {
    sampleSize: used,
    generated: new Date().toISOString().slice(0, 10),
    radiiKm: RADII,
    windowsYears: [...WINDOW_YEAR_OPTIONS],
    deciles: weighted,
    unweightedOnTheSameStands: plain,
  };
  writeFileSync(outPath, JSON.stringify(out, null, 1));
  for (const key of ['3|10', '5|10', '3|3']) {
    console.log(`${key}\n  unweighted ${plain[key]?.join(' ')}\n  weighted   ${weighted[key]?.join(' ')}`);
  }
  console.log('wrote', outPath);
};

void main();
