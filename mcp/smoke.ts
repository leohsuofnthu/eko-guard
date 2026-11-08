// Smoke test: node dist/smoke.cjs [url]   (server must be running)
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const url = process.argv[2] ?? 'http://127.0.0.1:8787/mcp';
let failed = 0;
const check = (ok: boolean, what: string) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) failed++; };

(async () => {
  const c = new Client({ name: 'cumulus-smoke', version: '0.0.1' });
  await c.connect(new StreamableHTTPClientTransport(new URL(url)));
  const tools = (await c.listTools()).tools.map((t) => t.name).sort();
  for (const t of ['assess_permit', 'find_protected_area', 'geocode_place', 'get_permit', 'permits_near', 'scan_recent_notices', 'search_notices_by_criteria'])
    check(tools.includes(t), `tool ${t} is listed`);
  const res = await c.listResources();
  check(res.resources.some((r) => r.uri === 'forestry://meta/blind-spots'), 'blind-spots resource is listed');
  const bs: any = await c.readResource({ uri: 'forestry://meta/blind-spots' });
  check(String(bs.contents[0].text).includes('HTTP 401'), 'blind-spots text mentions the 401 layers');

  // Reiu case: known notices must be found from coordinate + month
  const r: any = await c.callTool({ name: 'search_notices_by_criteria', arguments: { lat: 58.101, lon: 24.8135, radius_m: 3000, date_from: '2024-01-01', date_to: '2024-01-31' } });
  const j = JSON.parse(r.content[0].text);
  const ids = new Set<string>(j.rows.map((x: any) => x.id));
  for (const id of ['50000678409', '50000678441', '50000678417']) check(ids.has(id), `search finds known Reiu notice ${id}`);

  check(j.rows.every((x: any) => /\/\?permit=\d+$/.test(x.open_in_platform)), 'every search result links to the platform');
  const gp: any = await c.callTool({ name: 'get_permit', arguments: { permit_id: '50000678441' } });
  check(/\/\?permit=50000678441$/.test(JSON.parse(gp.content[0].text).open_in_platform), 'get_permit links to the platform');

  // Designated areas by name: OpenStreetMap does not know "Reiu compensation area", the EELIS lookup does
  const ar: any = await c.callTool({ name: 'search_notices_by_criteria', arguments: { area_name: 'Reiu compensation area', date_from: '2024-01-01', date_to: '2024-01-31' } });
  const aj = JSON.parse(ar.content[0].text);
  check(/Reiu hüvitusala/.test(aj.searched.where), 'area_name resolves to the Reiu compensation area');
  const aIds = new Set<string>(aj.rows.map((x: any) => x.id));
  check(['50000678409', '50000678441', '50000678417'].every((id) => aIds.has(id)), 'search inside the area finds the known Reiu notices');

  // Same look-first rank as the map's rank card, with its reasons
  const as: any = await c.callTool({ name: 'assess_permit', arguments: { permit_id: '50000678441' } });
  const asj = JSON.parse(as.content[0].text);
  check(asj.look_first_rank?.rank > 0 && asj.look_first_rank.why.some((w: string) => /Reiu hüvitusala/.test(w)), 'assess_permit returns the look-first rank and names the compensation area');
  check(/Reiu hüvitusala/.test(asj.suggested_action), 'suggested action points at the dense compensation area');

  const bad: any = await c.callTool({ name: 'search_notices_by_criteria', arguments: {} });
  check(/Too broad|Give a place/.test(bad.content[0].text), 'search with no filters is refused politely');
  await c.close();
  console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
