import { describe, expect, it } from 'vitest';

import { PERMIT_CAP } from '../config/regions';
import { permitFilter, permitsHitsUrl, permitsUrl } from './spatialEngine';

const NOW = Date.parse('2026-11-09T12:00:00Z');
const BOX = "BBOX(shape,21.5,57.5,28.3,59.8,'EPSG:4326')";

describe('the request for notices in a time window', () => {
  it('cuts a window at the day that many days back, inside the region box', () => {
    expect(permitFilter('estonia', '7d', NOW)).toBe(`${BOX} AND otsus_kinnitatud_kp >= '2026-11-02'`);
    expect(permitFilter('estonia', '30d', NOW)).toBe(`${BOX} AND otsus_kinnitatud_kp >= '2026-10-10'`);
    expect(permitFilter('estonia', '90d', NOW)).toBe(`${BOX} AND otsus_kinnitatud_kp >= '2026-08-11'`);
  });

  it('puts no date condition on "any date"', () => {
    expect(permitFilter('estonia', 'all', NOW)).toBe(BOX);
  });

  it('uses the box of the chosen region', () => {
    expect(permitFilter('parnu', '7d', NOW)).toContain("BBOX(shape,23.9,58.05,25.25,58.75,'EPSG:4326')");
  });

  it('asks for the newest PERMIT_CAP notices and keeps the filter in cql_filter, never in a bbox parameter', () => {
    const url = permitsUrl('estonia', '7d', NOW);
    expect(url).toContain(`count=${PERMIT_CAP}`);
    expect(url).toContain('sortBy=otsus_kinnitatud_kp+D');
    expect(url).toContain(`cql_filter=${encodeURIComponent(permitFilter('estonia', '7d', NOW))}`);
    expect(url).not.toMatch(/[?&]bbox=/); // the server rejects a bbox parameter next to cql_filter
  });

  it('asks for a count only to learn how many notices the window holds', () => {
    const url = permitsHitsUrl('estonia', '30d', NOW);
    expect(url).toContain('resultType=hits');
    expect(url).not.toContain('outputFormat');
    expect(url).toContain(`cql_filter=${encodeURIComponent(permitFilter('estonia', '30d', NOW))}`);
  });
});
