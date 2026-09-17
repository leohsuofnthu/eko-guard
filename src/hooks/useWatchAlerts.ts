import { useEffect, useRef } from 'react';

import type { Alert } from '../types';

const STORAGE_KEY = 'eko-guard-watch';
const SEEN_KEY = 'eko-guard-seen-conflicts';

export interface WatchSettings {
  enabled: boolean;
  /** Optional Zapier / Make / n8n webhook */
  webhookUrl: string;
  /** Poll interval minutes when watching */
  pollMinutes: number;
}

const DEFAULT_WATCH: WatchSettings = {
  enabled: false,
  webhookUrl: '',
  pollMinutes: 5,
};

export function loadWatchSettings(): WatchSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WATCH;
    return { ...DEFAULT_WATCH, ...(JSON.parse(raw) as Partial<WatchSettings>) };
  } catch {
    return DEFAULT_WATCH;
  }
}

function loadSeen(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function saveSeen(ids: Set<string>) {
  localStorage.setItem(SEEN_KEY, JSON.stringify([...ids]));
}

async function notifyBrowser(title: string, body: string) {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') {
    await Notification.requestPermission();
  }
  if (Notification.permission === 'granted') {
    new Notification(title, { body, icon: '/favicon.svg' });
  }
}

async function pingWebhook(url: string, payload: unknown) {
  if (!url.trim()) return;
  try {
    await fetch(url.trim(), {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.warn('Watch webhook failed', err);
  }
}

/**
 * Watches critical alerts: baselines on enable, then notifies on new IDs.
 * Settings are owned by the parent (App).
 */
export function useWatchAlerts(criticalAlerts: Alert[], settings: WatchSettings) {
  const primed = useRef(false);
  const seenRef = useRef<Set<string>>(loadSeen());

  useEffect(() => {
    if (!settings.enabled) {
      primed.current = false;
      return;
    }

    const criticalIds = criticalAlerts
      .filter((a) => a.severity === 'critical')
      .map((a) => a.id);

    if (!primed.current) {
      for (const id of criticalIds) seenRef.current.add(id);
      saveSeen(seenRef.current);
      primed.current = true;
      return;
    }

    const fresh = criticalIds.filter((id) => !seenRef.current.has(id));
    if (fresh.length === 0) return;

    for (const id of fresh) seenRef.current.add(id);
    saveSeen(seenRef.current);

    const sample = criticalAlerts.find((a) => a.id === fresh[0]);
    void notifyBrowser(
      `EKO-Guard: ${fresh.length} new conflict${fresh.length > 1 ? 's' : ''}`,
      sample?.title ?? 'New permit intersects a protected habitat',
    );
    void pingWebhook(settings.webhookUrl, {
      event: 'eko_guard_new_conflicts',
      count: fresh.length,
      ids: fresh,
      sample,
      at: new Date().toISOString(),
    });
  }, [criticalAlerts, settings.enabled, settings.webhookUrl]);
}
