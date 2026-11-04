import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Tree-cover analysis for one permit circle, produced by pipeline/ (see README "Tree cover").
 * Dev: the Vite proxy forwards /api/tree and /tree-cover to the local job server.
 * Production: set VITE_TREECOVER_API to the deployed job server; without it the feature stays hidden.
 */
const API: string | undefined = import.meta.env.VITE_TREECOVER_API ?? (import.meta.env.DEV ? '' : undefined);
export const TREECOVER_ENABLED = API !== undefined;

/** Same rule as pipeline/predict_circle.py safe_id. */
export const safeId = (id: string) => id.replace(/[^A-Za-z0-9._-]/g, '_');

export interface TreeShares {
  forestHa: number;
  open: number;
  young: number;
  mature: number;
  /** Share of the whole circle that is mature forest / open forest land; absent in results made before v3.1. */
  matureOfCircle?: number;
  openOfCircle?: number;
  /** Valid notices not yet cut (trees still standing), counted once where they overlap; absent in older results. */
  pendingFinalHa?: number;
  pendingFinalAfterImageHa?: number;
  pendingThinHa?: number;
}

export interface TreeCoverMeta {
  id: string;
  /** [[south, west], [north, east]] */
  bounds: [[number, number], [number, number]];
  scene: { id: string; date: string; platform?: string; maskedShare: number };
  model: { version: string; calibrated: boolean };
  shares: Omit<TreeShares, 'forestHa'>;
  sharesByRadiusKm: Record<string, TreeShares>;
  /** Separate toggleable images by layer key; absent in results made before layers existed (use overlay.png). */
  layers?: Partial<Record<'trees' | 'open_notice' | 'open_free' | 'outlines', string>>;
  forestMask: boolean;
  generated: string;
  note: string;
}

export type TreeCoverState =
  | { status: 'unavailable' }
  | { status: 'checking' }
  | { status: 'missing' }
  | { status: 'running'; percent: number; label: string }
  | { status: 'ready'; meta: TreeCoverMeta; notices: NoticeOpen }
  | { status: 'error'; message: string };

/** Per notice number: share of its polygon that is open land on the image date (only notices with enough clear pixels). */
export type NoticeOpen = Record<string, { open: number; px: number }>;

async function getNotices(sid: string): Promise<NoticeOpen> {
  try {
    const res = await fetch(`${API}/tree-cover/${sid}/notices.json`);
    return res.ok ? ((await res.json()) as NoticeOpen) : {};
  } catch {
    return {}; // the map and shares still work without per-notice figures
  }
}

/** One image of the result: "overlay.png" (all classes in one, older results) or a file from meta.layers. */
export const resultImageUrl = (meta: TreeCoverMeta, file: string) =>
  `${API}/tree-cover/${safeId(meta.id)}/${file}?v=${encodeURIComponent(meta.generated)}`;

async function getMeta(sid: string): Promise<TreeCoverMeta | null> {
  try {
    const res = await fetch(`${API}/tree-cover/${sid}/meta.json`);
    if (!res.ok) return null;
    return (await res.json()) as TreeCoverMeta; // an HTML fallback page fails to parse and counts as missing
  } catch {
    return null;
  }
}

export function useTreeCover(id: string | null, lon: number, lat: number) {
  const sid = id ? safeId(id) : '';
  const [state, setState] = useState<TreeCoverState>(TREECOVER_ENABLED ? { status: 'checking' } : { status: 'unavailable' });
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    if (!TREECOVER_ENABLED || !id) return;
    setState({ status: 'checking' });
    getMeta(sid).then(async (meta) => {
      const notices = meta ? await getNotices(sid) : {};
      if (alive.current) setState(meta ? { status: 'ready', meta, notices } : { status: 'missing' });
    });
    return () => {
      alive.current = false;
    };
  }, [id, sid]);

  const analyze = useCallback(async () => {
    if (!id) return;
    setState({ status: 'running', percent: 1, label: 'Starting' });
    try {
      const res = await fetch(`${API}/api/tree/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, lon, lat }),
      });
      if (!res.ok && res.status !== 202) {
        const msg = (await res.json().catch(() => null))?.error;
        throw new Error(msg ?? 'The analysis service is not available');
      }
      for (;;) {
        await new Promise((r) => setTimeout(r, 1500));
        if (!alive.current) return;
        const p = await (await fetch(`${API}/api/tree/jobs/${sid}`)).json();
        if (p.state === 'error') throw new Error(p.label || 'Analysis failed');
        if (p.state === 'done') break;
        setState({ status: 'running', percent: p.percent ?? 1, label: p.label ?? '' });
      }
      const meta = await getMeta(sid);
      if (!meta) throw new Error('Result not found');
      const notices = await getNotices(sid);
      if (alive.current) setState({ status: 'ready', meta, notices });
    } catch (e) {
      if (alive.current) setState({ status: 'error', message: e instanceof Error ? e.message : 'Analysis failed' });
    }
  }, [id, sid, lon, lat]);

  return { state, analyze };
}
