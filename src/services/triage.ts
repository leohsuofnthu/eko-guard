import type { Alert } from '../types';

/**
 * Which permits to look at first. The question is "where could a challenge still change something?", so the order is:
 * permits on protected habitat whose challenge window is closing, then those still open, then the rest. Everything
 * here comes from data already loaded for the list; the per-permit assessment (pressure, birds, context layers) refines it
 * once a permit is opened.
 */
export type TriageBucket = 'urgent' | 'open' | 'closed' | 'clear';

/** A challenge window with this many days or fewer left is "closing". */
export const URGENT_DAYS = 7;

export interface TriageGroup {
  bucket: TriageBucket;
  title: string;
  hint: string;
  alerts: Alert[];
}

export function bucketOf(a: Alert): TriageBucket {
  if (a.severity !== 'critical') return 'clear';
  const d = a.daysLeftToDispute;
  if (d == null) return 'open'; // approval date unknown: cannot rule it out
  if (d <= 0) return 'closed';
  return d <= URGENT_DAYS ? 'urgent' : 'open';
}

const days = (a: Alert) => a.daysLeftToDispute ?? Number.POSITIVE_INFINITY;
const overlap = (a: Alert) => a.overlapPercent ?? 0;
const layers = (a: Alert) => a.conflictLayers?.length ?? 0;

const META: Record<TriageBucket, { title: string; hint: string }> = {
  urgent: { title: 'Closing soon', hint: `On protected habitat, ${URGENT_DAYS} days or fewer left to challenge` },
  open: { title: 'Open to challenge', hint: 'On protected habitat, challenge window still open' },
  closed: { title: 'Window closed', hint: 'On protected habitat, the challenge period has passed' },
  clear: { title: 'No habitat overlap', hint: 'A small sample of permits that do not touch protected habitat' },
};

export function triage(alerts: Alert[]): TriageGroup[] {
  const by: Record<TriageBucket, Alert[]> = { urgent: [], open: [], closed: [], clear: [] };
  for (const a of alerts) by[bucketOf(a)].push(a);

  // Soonest deadline first; among equals the one sitting more on the habitat, then on more habitat types.
  const order = (a: Alert, b: Alert) => days(a) - days(b) || overlap(b) - overlap(a) || layers(b) - layers(a);
  by.urgent.sort(order);
  by.open.sort(order);
  by.closed.sort((a, b) => overlap(b) - overlap(a) || layers(b) - layers(a));

  return (Object.keys(by) as TriageBucket[])
    .map((bucket) => ({ bucket, ...META[bucket], alerts: by[bucket] }))
    .filter((g) => g.alerts.length > 0);
}
