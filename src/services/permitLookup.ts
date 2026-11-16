import type { PermitFeature } from '../types';

/**
 * One notice by number with its geometry, from the valid layer or else the archive (both asked at once), in the shape the scoring code
 * expects. Uses the app's relative /api URL: the servers (MCP, ingest) route it to the public GeoServer with a shim.
 */
export async function loadPermit(id: string): Promise<PermitFeature | null> {
  const safe = id.replace(/[^0-9A-Za-z_-]/g, '');
  const layers = ['metsaregister:teatis', 'metsaregister:teatis_arhiiv'];
  // Both registers are asked at once; the valid one wins when both answer.
  const answers = layers.map(async (layer) => {
    const q = new URLSearchParams({
      service: 'WFS', version: '2.0.0', request: 'GetFeature', outputFormat: 'application/json', srsName: 'EPSG:4326',
      typeNames: layer, count: '1', CQL_FILTER: `teatise_nr='${safe}'`,
    });
    const r = await fetch(`/api/metsaregister/ows?${q}`);
    if (!r.ok) throw new Error(`WFS ${r.status}`);
    return ((await r.json()) as any).features?.[0];
  });
  // Settle both first so a failed archive request never leaves an unhandled rejection.
  const settled = await Promise.allSettled(answers);
  for (const [i, layer] of layers.entries()) {
    const s = settled[i];
    if (s.status === 'rejected') throw s.reason;
    const f = s.value;
    if (!f?.geometry) continue;
    const p = f.properties ?? {};
    const ms = (v: unknown) => {
      const t = Date.parse(String(v ?? ''));
      return Number.isFinite(t) ? t : undefined;
    };
    return {
      type: 'Feature', id: f.id, geometry: f.geometry,
      properties: {
        id: String(p.teatise_nr ?? safe), status: 'safe', type: String(p.too_kood ?? ''), workCode: p.too_kood || undefined,
        area: p.pindala != null ? `${p.pindala} ha` : 'n/a', applicant: p.kinnistu_nimetus || p.metskond || 'Unknown',
        // `metskond` (an RMK region) is filled only for state-forest notices.
        ownership: p.metskond ? 'state' : undefined,
        decision: p.otsus ? String(p.otsus) : undefined,
        reason: typeof p.otsuse_pohjendus === 'string' ? p.otsuse_pohjendus.trim() : undefined,
        volumeM3: p.raiutav_maht != null ? Number(p.raiutav_maht) : undefined,
        approvedAt: String(p.otsus_kinnitatud_kp ?? '').slice(0, 10), approvedAtMs: ms(p.otsus_kinnitatud_kp),
        validUntil: String(p.kehtiv_kuni ?? '').slice(0, 10), validUntilMs: ms(p.kehtiv_kuni),
        _layer: layer.split(':')[1],
      },
    } as unknown as PermitFeature;
  }
  return null;
}
