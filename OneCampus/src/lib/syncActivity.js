import { useSyncExternalStore } from 'react';
import { getCacheScope } from '@/lib/appCache';
import { kv } from '@/lib/storage';

const LAST_SYNC_PREFIX = 'sync:lastAt:';
let activeRequests = 0;
let lastCompletedAt = 0;
let snapshot = { activeCount: 0, syncing: false, lastCompletedAt: 0 };
const listeners = new Set();

const emit = () => {
  snapshot = {
    activeCount: activeRequests,
    syncing: activeRequests > 0,
    lastCompletedAt,
  };
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
};

export const beginSyncActivity = () => {
  activeRequests += 1;
  emit();
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    activeRequests = Math.max(0, activeRequests - 1);
    if (activeRequests === 0) {
      lastCompletedAt = Date.now();
    }
    emit();
  };
};

export const recordLastSyncedAt = (ts = Date.now()) => {
  const scope = getCacheScope();
  if (!scope || scope === 'anon') return;
  kv.set(`${LAST_SYNC_PREFIX}${scope}`, String(ts));
  lastCompletedAt = ts;
  emit();
};

export const getLastSyncedAt = () => {
  const scope = getCacheScope();
  if (!scope || scope === 'anon') return 0;
  const raw = kv.getString(`${LAST_SYNC_PREFIX}${scope}`);
  const parsed = raw ? Number(raw) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
};

export const formatSyncedAgo = (ts, now = Date.now()) => {
  if (!ts || ts <= 0) return '';
  const diffMin = Math.max(0, Math.floor((now - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
};

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const getSnapshot = () => snapshot;

export const useSyncActivity = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
