import { area, bbox as turfBbox, booleanPointInPolygon, centroid } from '@turf/turf';

import { MIN_CONCENTRATION_ZONE_HA } from '../config/accumulatedImpact';
import type { PermitFeature, ProtectedZoneCollection, ProtectedZoneFeature } from '../types';
import type { PressureItem } from './pressureLayers';

export interface DesignationConcentration {
  name: string;
  layerId: string;
  zoneHa: number;
  /** Notices (any date since 2018) whose centre lies in the area, as ha and as a share of it. */
  ha2018: number;
  share2018: number;
  ha6m: number;
  share6m: number;
  /** Notices approved in the last 90 days. */
  n90: number;
}

export interface DesignationReading {
  zones: DesignationConcentration[];
  /** Overlapped areas that reach beyond the area we loaded around the permit, so their share cannot be computed. */
  tooLarge: string[];
}

/** The box (west, south, east, north) that the surrounding layers were loaded for. Same maths as bboxParam. */
function loadedBox(lon: number, lat: number, boxKm: number): [number, number, number, number] {
  const dLat = boxKm / 111;
  const dLon = boxKm / (111 * Math.cos((lat * Math.PI) / 180));
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}

const DAY_MS = 86_400_000;

/**
 * For each designated area that contains the permit's centre: how much of it is already under notices.
 * Only areas that fit inside the loaded box are measured; for bigger ones the 3 km pressure tier already says what
 * is going on nearby, and a share of a huge area would be meaningless.
 */
export function designationConcentration(
  focus: PermitFeature,
  zones: ProtectedZoneCollection | null | undefined,
  items: PressureItem[],
  boxKm: number,
  now: number = Date.now(),
): DesignationReading {
  const out: DesignationReading = { zones: [], tooLarge: [] };
  if (!zones) return out;
  const centre = centroid(focus);
  const [lon, lat] = centre.geometry.coordinates;
  const [w, s, e, n] = loadedBox(lon, lat, boxKm);
  const notices = items.filter((i) => i.source === 'permit' && i.id !== focus.properties.id);

  const containing = zones.features.filter((z: ProtectedZoneFeature) => {
    try {
      return booleanPointInPolygon(centre, z);
    } catch {
      return false;
    }
  });

  for (const z of containing) {
    const [zw, zs, ze, zn] = turfBbox(z);
    if (zw < w || zs < s || ze > e || zn > n) {
      out.tooLarge.push(z.properties.name);
      continue;
    }
    const zoneHa = area(z) / 10_000;
    // A patch this small is filled by one or two plots: its share is not a pattern (see MIN_CONCENTRATION_ZONE_HA).
    if (zoneHa < MIN_CONCENTRATION_ZONE_HA) continue;
    let ha2018 = 0;
    let ha6m = 0;
    let n90 = 0;
    for (const it of notices) {
      let inside = false;
      try {
        inside = booleanPointInPolygon([it.lon, it.lat], z);
      } catch {
        inside = false;
      }
      if (!inside) continue;
      const t = it.date ? Date.parse(it.date) : NaN;
      // As of `now`: a notice approved later did not exist yet (matters when replaying an old permit).
      if (Number.isFinite(t) && t > now) continue;
      ha2018 += it.areaHa;
      if (Number.isFinite(t)) {
        if (now - t <= 183 * DAY_MS) ha6m += it.areaHa;
        if (now - t <= 90 * DAY_MS) n90 += 1;
      }
    }
    out.zones.push({
      name: z.properties.name,
      layerId: z.properties.layerId,
      zoneHa,
      ha2018,
      share2018: Math.min(1, ha2018 / zoneHa),
      ha6m,
      share6m: Math.min(1, ha6m / zoneHa),
      n90,
    });
  }
  // Smallest area first: the most specific designation is the most telling one.
  out.zones.sort((a, b) => a.zoneHa - b.zoneHa);
  out.zones = out.zones.slice(0, 2);
  return out;
}
