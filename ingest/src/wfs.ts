/** Read-only access to the public Estonian GeoServer, with retries and paging. No keys, public data. */
export const GS = 'https://gsavalik.envir.ee/geoserver';
const UA = 'cumulus-ingest/0.1 (public-data screening)';

export async function wfs(workspace: string, params: Record<string, string>, tries = 4): Promise<any> {
  const q = new URLSearchParams({ service: 'WFS', version: '2.0.0', request: 'GetFeature', outputFormat: 'application/json', srsName: 'EPSG:4326', ...params });
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`${GS}/${workspace}/ows`, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: q });
      if (r.ok) return await r.json();
      last = new Error(`WFS ${r.status}`);
      if (r.status < 500 && r.status !== 429) break; // a client error will not fix itself
    } catch (e) { last = e; }
    await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
  }
  throw last instanceof Error ? last : new Error(String(last));
}

/** Every feature of a layer, page by page, sorted so that paging is stable. */
export async function wfsAll(workspace: string, typeName: string, params: Record<string, string> = {}, page = 1000, sortBy?: string): Promise<any[]> {
  const out: any[] = [];
  for (let start = 0; ; start += page) {
    const j = await wfs(workspace, { typeNames: typeName, count: String(page), startIndex: String(start), ...(sortBy ? { sortBy } : {}), ...params });
    const feats = j.features ?? [];
    out.push(...feats);
    if (feats.length < page) break;
  }
  return out;
}
