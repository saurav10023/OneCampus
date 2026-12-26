import { useSyncExternalStore } from 'react';
import API from '../api/axios';
import { getCacheScope, invalidateCachePrefix } from './appCache';
import { statusDelta } from './attendance';

const QUEUE_PREFIX = 'offlineQueue:v1:';
const EMPTY_QUEUE = [];
const listeners = new Set();
let flushingPromise = null;
let lastFlushedAt = 0;
let snapshotCache = { key: '', list: EMPTY_QUEUE };

const queueKey = () => `${QUEUE_PREFIX}${getCacheScope()}`;

const emit = () => {
  snapshotCache = { key: '', list: EMPTY_QUEUE };
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
};

const readQueue = () => {
  const scope = getCacheScope();
  if (scope === 'anon' || typeof localStorage === 'undefined') return EMPTY_QUEUE;
  const k = queueKey();
  if (snapshotCache.key === k) return snapshotCache.list;
  try {
    const raw = localStorage.getItem(k);
    const parsed = raw ? JSON.parse(raw) : EMPTY_QUEUE;
    const list = Array.isArray(parsed) ? parsed : EMPTY_QUEUE;
    snapshotCache = { key: k, list };
    return list;
  } catch {
    return EMPTY_QUEUE;
  }
};

const writeQueue = (list) => {
  const scope = getCacheScope();
  if (scope === 'anon' || typeof localStorage === 'undefined') return;
  try {
    if (list.length) {
      localStorage.setItem(queueKey(), JSON.stringify(list));
    } else {
      localStorage.removeItem(queueKey());
    }
  } catch {
    /* ignore */
  }
  emit();
};

export const isBrowserOffline = () =>
  typeof navigator !== 'undefined' && navigator.onLine === false;

export const isNetworkOfflineError = (err) => {
  if (isBrowserOffline()) return true;
  if (!err || err.code === 'ERR_CANCELED') return false;
  return !err.response;
};

export const getQueuedMarks = (setupId = null) => {
  const all = readQueue();
  if (!setupId) return all;
  const sid = String(setupId);
  return all.filter((item) => String(item.setupId) === sid);
};

export const enqueueOfflineMark = ({
  setupId,
  occurrenceId,
  status,
  override = false,
  date = '',
  subjectId = '',
  attendanceUnits = 1,
  prevStatus = 'pending',
}) => {
  if (!setupId || !occurrenceId) return;
  const list = readQueue();
  const id = `${setupId}:${occurrenceId}`;
  const existing = list.find((item) => item.id === id);
  const entry = {
    id,
    setupId: String(setupId),
    occurrenceId: String(occurrenceId),
    status,
    override: Boolean(override),
    date: String(date || ''),
    subjectId: String(subjectId || ''),
    attendanceUnits: Number(attendanceUnits) || 1,
    prevStatus: existing ? existing.prevStatus : prevStatus || 'pending',
    queuedAt: Date.now(),
  };
  const next = [...list.filter((item) => item.id !== id), entry];
  writeQueue(next);
};

export const clearOfflineQueue = () => {
  if (typeof localStorage !== 'undefined') {
    try {
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(QUEUE_PREFIX)) localStorage.removeItem(k);
      }
    } catch {
      /* ignore */
    }
  }
  emit();
};

export const flushOfflineQueue = async () => {
  if (isBrowserOffline()) return { flushed: 0, remaining: readQueue().length };
  const initial = readQueue();
  if (!initial.length) return { flushed: 0, remaining: 0 };
  if (flushingPromise) return flushingPromise;

  flushingPromise = (async () => {
    let flushed = 0;
    const touchedSetups = new Set();
    const list = [...readQueue()];
    const remaining = [];

    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      try {
        if (item.status === 'pending') {
          await API.delete(`/api/v1/setup/${item.setupId}/occurrences/${item.occurrenceId}/status`);
        } else {
          await API.patch(
            `/api/v1/setup/${item.setupId}/occurrences/${item.occurrenceId}/status`,
            { status: item.status, overrideCancellation: Boolean(item.override) }
          );
        }
        flushed += 1;
        touchedSetups.add(item.setupId);
      } catch (err) {
        const status = err?.response?.status;
        if (status && status >= 400 && status < 500) {
          // Drop permanently invalid/cancelled/unauthorized items so the queue never jams
          touchedSetups.add(item.setupId);
          continue;
        }
        remaining.push(...list.slice(i));
        break;
      }
    }

    writeQueue(remaining);

    if (flushed > 0) {
      lastFlushedAt = Date.now();
      for (const sid of touchedSetups) {
        invalidateCachePrefix(`setup:${sid}:`);
      }
      invalidateCachePrefix('home:');
      emit();
    }

    return { flushed, remaining: remaining.length };
  })().finally(() => {
    flushingPromise = null;
  });

  return flushingPromise;
};

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    flushOfflineQueue().catch(() => {});
  });
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useOfflineQueue = (setupId = null) => {
  const list = useSyncExternalStore(subscribe, readQueue, readQueue);
  const items = setupId ? list.filter((x) => String(x.setupId) === String(setupId)) : list;
  return {
    items,
    count: items.length,
    flushing: Boolean(flushingPromise),
    lastFlushedAt,
    flush: flushOfflineQueue,
  };
};

export const overlayQueuedMarksOnClasses = (setupId, classes) => {
  if (!setupId || !Array.isArray(classes) || !classes.length) return classes;
  const queued = getQueuedMarks(setupId);
  if (!queued.length) return classes;
  const byOcc = new Map(queued.map((q) => [q.occurrenceId, q]));
  let changed = false;
  const next = classes.map((c) => {
    const id = String(c?.id ?? c?._id ?? '');
    const q = byOcc.get(id);
    if (!q || c.status === q.status) return c;
    changed = true;
    return { ...c, status: q.status, queuedOffline: true };
  });
  return changed ? next : classes;
};

export const overlayQueuedMarksOnDays = (setupId, days) => {
  if (!setupId || !Array.isArray(days) || !days.length) return days;
  const queued = getQueuedMarks(setupId);
  if (!queued.length) return days;
  let changed = false;
  const next = days.map((day) => {
    const nextClasses = overlayQueuedMarksOnClasses(setupId, day.classes);
    if (nextClasses === day.classes) return day;
    changed = true;
    return { ...day, classes: nextClasses };
  });
  return changed ? next : days;
};

export const overlayQueuedMarksOnAttendance = (setupId, overview, queuedItems = null) => {
  if (!setupId || !overview) return overview;
  const queued = Array.isArray(queuedItems) ? queuedItems : getQueuedMarks(setupId);
  if (!queued.length) return overview;

  let dAttTotal = 0;
  let dHeldTotal = 0;
  const perSubj = new Map();

  for (const q of queued) {
    const d = statusDelta(q.prevStatus, q.status, q.attendanceUnits);
    if (!d.dAtt && !d.dHeld) continue;
    dAttTotal += d.dAtt;
    dHeldTotal += d.dHeld;
    if (q.subjectId) {
      const cur = perSubj.get(q.subjectId) || { dAtt: 0, dHeld: 0 };
      perSubj.set(q.subjectId, { dAtt: cur.dAtt + d.dAtt, dHeld: cur.dHeld + d.dHeld });
    }
  }

  if (!dAttTotal && !dHeldTotal) return overview;

  const adjustObj = (obj, dAtt, dHeld) => {
    if (!obj) return obj;
    const held = Math.max(0, Number(obj.heldUnits ?? obj.held ?? 0) + dHeld);
    const att = Math.max(0, Number(obj.attendedUnits ?? obj.attended ?? 0) + dAtt);
    const pct = held > 0 ? Math.round((att / held) * 1000) / 10 : null;
    return {
      ...obj,
      ...(obj.heldUnits !== undefined ? { heldUnits: held } : { held }),
      ...(obj.attendedUnits !== undefined ? { attendedUnits: att } : { attended: att }),
      ...(pct !== null ? { percentage: pct } : {}),
    };
  };

  const mapRows = (rows) =>
    Array.isArray(rows)
      ? rows.map((r) => {
          const sid = String(r?.subject?._id || r?.subject?.id || r?.subjectId?._id || r?.subjectId || r?._id || r?.id || '');
          const delta = perSubj.get(sid);
          if (!delta) return r;
          return adjustObj(r, delta.dAtt, delta.dHeld);
        })
      : rows;

  return {
    ...overview,
    ...(overview.overall ? { overall: adjustObj(overview.overall, dAttTotal, dHeldTotal) } : {}),
    ...(overview.subjects ? { subjects: mapRows(overview.subjects) } : {}),
    ...(overview.breakdown ? { breakdown: mapRows(overview.breakdown) } : {}),
  };
};
