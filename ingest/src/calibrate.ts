// Does the screening rank put contested notices near the top, and how often does it flag ordinary ones?
//   npm run calibrate                      known cases + 48 random control notices
//   npm run calibrate -- --controls 0      only the known cases
// Run from the ingest folder (reads cases/contested.json; change with --cases path).
// Scores through the live path (the same numbers the map shows), nothing is written, no database needed.
import './shim';

import { readFileSync, writeFileSync } from 'node:fs';

import { readStands } from './notices';
import { scoreNotice } from './score';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const CONTROLS = Number(arg('controls', '48'));
const SEED = Number(arg('seed', '7'));
const DAYS = arg('days', '2023-03-14,2023-09-12,2024-02-13,2024-06-18,2025-01-21,2025-05-13').split(',');
const THRESHOLDS = [4, 6, 8, 10];

function rng(seed: number) { let t = seed; return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

type Row = { id: string; label: string; kind: 'case' | 'control'; expect?: string; rank?: number; sens?: string; tier?: string; missing?: boolean; inside?: number; conc?: number; old?: number | null; shore?: number | null; why?: string; parts?: { key: string; points: number }[]; error?: string };

(async () => {
  const cases: { id: string; name: string; expect: string }[] = JSON.parse(readFileSync(arg('cases', 'cases/contested.json'), 'utf8')).cases;
  const controls: { id: string; label: string }[] = [];
  if (CONTROLS > 0) {
    const rand = rng(SEED), per = Math.ceil(CONTROLS / DAYS.length), seen = new Set(cases.map((c) => c.id));
    for (const d of DAYS) {
      const ids = [...new Set((await readStands(d, d, ['valid', 'archive'])).map((s) => s.notice_id))].filter((x) => !seen.has(x));
      for (let k = 0; k < per && ids.length; k++) { const id = ids.splice(Math.floor(rand() * ids.length), 1)[0]; controls.push({ id, label: `random, approved ${d}` }); seen.add(id); }
    }
  }
  const todo: Row[] = [...cases.map((c): Row => ({ id: c.id, label: c.name, kind: 'case', expect: c.expect })), ...controls.map((c): Row => ({ ...c, kind: 'control' }))];
  console.log(`scoring ${cases.length} known cases and ${controls.length} random controls, 3 at a time...`);
  const rows = await pool(todo, 3, async (r) => {
    try { const x = await scoreNotice(null as never, r.id, { dry: true, live: true }); return { ...r, rank: x.rank, sens: x.sensitivity, tier: x.tier, missing: x.missing, inside: x.inside, conc: x.conc, old: x.old, shore: x.shore, why: x.concDetail.join(' | '), parts: x.parts }; }
    catch (e) { return { ...r, error: String((e as Error).message ?? e).slice(0, 80) }; }
  });
  const out = arg('out', '');
  if (out) writeFileSync(out, JSON.stringify(rows)); // per-reason points, so versions can be rescored offline
  const ok = rows.filter((r) => r.rank !== undefined), c = ok.filter((r) => r.kind === 'case'), k = ok.filter((r) => r.kind === 'control');
  console.table(rows.map((r) => ({ id: r.id, kind: r.kind, rank: r.rank, sens: r.sens, tier: r.tier, missing: r.missing, inside: r.inside, conc: r.conc, old: r.old == null ? r.old : +r.old.toFixed(2), shore: r.shore, what: r.label.slice(0, 44), error: r.error })));
  for (const r of c) console.log(`case ${r.id}: ${r.why || 'no designated area measured'}`);
  console.log(`\nscored ${ok.length} of ${rows.length}; failed ${rows.length - ok.length}`);
  const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : 'n/a');
  console.table(THRESHOLDS.map((t) => ({ 'flag if rank >=': t, 'known cases flagged (recall)': `${c.filter((r) => r.rank! >= t).length}/${c.length} ${pct(c.filter((r) => r.rank! >= t).length, c.length)}`, 'random notices flagged': `${k.filter((r) => r.rank! >= t).length}/${k.length} ${pct(k.filter((r) => r.rank! >= t).length, k.length)}` })));
  const rk = k.map((r) => r.rank!).sort((a, b) => a - b);
  if (rk.length) console.log(`random control rank: median ${rk[Math.floor(rk.length / 2)]}, p90 ${rk[Math.floor(rk.length * 0.9)]}, max ${rk[rk.length - 1]}`);
  console.log('Small samples: read these as a first look, not a measured error rate.');
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
