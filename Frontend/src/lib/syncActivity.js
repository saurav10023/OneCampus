import { useSyncExternalStore } from "react";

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

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const getSnapshot = () => snapshot;

export const useSyncActivity = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
