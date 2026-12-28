import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import API, { onNetworkActivity, onSessionCleared, setAxiosOfflineHint } from '@/api/axios';
import { getCacheScope, invalidateCachePrefix } from '@/lib/appCache';
import { kv } from '@/lib/storage';
import { statusDelta } from '@/lib/attendance';

const QUEUE_PREFIX = 'offlineQueue:v1:';
const IDMAP_PREFIX = 'offlineIdMap:v1:';
const CONFLICT_PREFIX = 'offlineConflicts:v1:';
const EMPTY_LIST = [];

const listeners = new Set();
const conflictListeners = new Set();
const conflictModalListeners = new Set();
const netListeners = new Set();

const memQueues = new Map();
const memIdMaps = new Map();
const memConflicts = new Map();

let flushingPromise = null;
let lastFlushedAt = 0;
let networkOffline = false;
const RECONNECT_DELAYS_MS = [2000, 4000, 7000, 12000];
let reconnectTimer = null;
let reconnectAttempt = 0;
let probingPromise = null;
let appStateCurrent = AppState?.currentState || 'active';

const clearReconnectTimer = () => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
};

const keyFor = (prefix, scope = getCacheScope()) => `${prefix}${scope}`;

const emit = () => {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
};

const emitConflicts = () => {
  for (const fn of [...conflictListeners]) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
};

const emitNet = () => {
  for (const fn of [...netListeners]) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
};

export const isBrowserOffline = () =>
  typeof navigator !== 'undefined' && navigator.onLine === false;

export const getNetworkOffline = () => networkOffline || isBrowserOffline();

const scheduleReconnectProbe = () => {
  if (process.env.JEST_WORKER_ID || !networkOffline || appStateCurrent !== 'active') return;
  if (reconnectTimer || probingPromise) return;
  const delay = RECONNECT_DELAYS_MS[Math.min(reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)];
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    probeNetworkStatus().catch(() => {});
  }, delay);
  if (typeof reconnectTimer.unref === 'function') reconnectTimer.unref();
};

export const markNetworkOffline = () => {
  setAxiosOfflineHint(true);
  if (!networkOffline) {
    networkOffline = true;
    reconnectAttempt = 0;
    emitNet();
  }
  scheduleReconnectProbe();
};

export const markNetworkOnline = () => {
  setAxiosOfflineHint(false);
  clearReconnectTimer();
  reconnectAttempt = 0;
  const wasOffline = networkOffline;
  if (networkOffline) {
    networkOffline = false;
    emitNet();
  }
  if (wasOffline && readQueue().length && !flushingPromise) {
    flushOfflineQueue().catch(() => {});
  }
};

export const probeNetworkStatus = async () => {
  if (isBrowserOffline()) return false;
  if (!networkOffline) return true;
  if (probingPromise) return probingPromise;

  probingPromise = API.get('/health', { timeout: 2500 })
    .then(() => {
      markNetworkOnline();
      return true;
    })
    .catch((err) => {
      if (err?.response) {
        markNetworkOnline();
        return true;
      }
      return false;
    })
    .finally(() => {
      probingPromise = null;
      if (networkOffline) scheduleReconnectProbe();
    });

  return probingPromise;
};

const subscribeNet = (fn) => {
  netListeners.add(fn);
  return () => netListeners.delete(fn);
};

export const useNetworkOffline = () =>
  useSyncExternalStore(subscribeNet, getNetworkOffline, getNetworkOffline);

export const useOnReconnect = (cb) => {
  const offline = useNetworkOffline();
  const wasOfflineRef = useRef(offline);
  const cbRef = useRef(cb);
  cbRef.current = cb;
  useEffect(() => {
    if (wasOfflineRef.current && !offline) {
      cbRef.current?.();
    }
    wasOfflineRef.current = offline;
  }, [offline]);
};

export const isNetworkOfflineError = (err) => {
  if (isBrowserOffline()) return true;
  if (!err || err.code === 'ERR_CANCELED') return false;
  return !err.response;
};

const readQueue = () => {
  const scope = getCacheScope();
  if (scope === 'anon') return EMPTY_LIST;
  const k = keyFor(QUEUE_PREFIX, scope);
  if (memQueues.has(k)) return memQueues.get(k);
  try {
    const raw = kv.getString(k);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memQueues.set(k, parsed);
        return parsed;
      }
    }
  } catch {
    /* ignore */
  }
  return EMPTY_LIST;
};

const writeQueue = (list) => {
  const scope = getCacheScope();
  if (scope === 'anon') return;
  const k = keyFor(QUEUE_PREFIX, scope);
  if (list.length) {
    memQueues.set(k, list);
    kv.set(k, JSON.stringify(list));
  } else {
    memQueues.delete(k);
    kv.delete(k);
  }
  emit();
};

const readIdMap = () => {
  const scope = getCacheScope();
  if (scope === 'anon') return {};
  const k = keyFor(IDMAP_PREFIX, scope);
  if (memIdMaps.has(k)) return memIdMaps.get(k);
  try {
    const raw = kv.getString(k);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        memIdMaps.set(k, parsed);
        return parsed;
      }
    }
  } catch {
    /* ignore */
  }
  return {};
};

const writeIdMap = (obj) => {
  const scope = getCacheScope();
  if (scope === 'anon') return;
  const k = keyFor(IDMAP_PREFIX, scope);
  if (obj && Object.keys(obj).length) {
    memIdMaps.set(k, obj);
    kv.set(k, JSON.stringify(obj));
  } else {
    memIdMaps.delete(k);
    kv.delete(k);
  }
};

const readConflicts = () => {
  const scope = getCacheScope();
  if (scope === 'anon') return EMPTY_LIST;
  const k = keyFor(CONFLICT_PREFIX, scope);
  if (memConflicts.has(k)) return memConflicts.get(k);
  try {
    const raw = kv.getString(k);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memConflicts.set(k, parsed);
        return parsed;
      }
    }
  } catch {
    /* ignore */
  }
  return EMPTY_LIST;
};

const writeConflicts = (list) => {
  const scope = getCacheScope();
  if (scope === 'anon') return;
  const k = keyFor(CONFLICT_PREFIX, scope);
  if (list.length) {
    memConflicts.set(k, list);
    kv.set(k, JSON.stringify(list));
  } else {
    memConflicts.delete(k);
    kv.delete(k);
  }
  emitConflicts();
};

export const hydrateOfflineQueue = async (scopeOverride = null) => {
  const scope = scopeOverride || getCacheScope();
  if (!scope || scope === 'anon') return EMPTY_LIST;
  const qKey = keyFor(QUEUE_PREFIX, scope);
  const mKey = keyFor(IDMAP_PREFIX, scope);
  const cKey = keyFor(CONFLICT_PREFIX, scope);
  try {
    const rawQ = kv.getString(qKey);
    const rawM = kv.getString(mKey);
    const rawC = kv.getString(cKey);
    if (rawM) {
      const parsedM = JSON.parse(rawM);
      if (parsedM && typeof parsedM === 'object') memIdMaps.set(mKey, parsedM);
    }
    if (rawC) {
      const parsedC = JSON.parse(rawC);
      if (Array.isArray(parsedC) && parsedC.length) {
        memConflicts.set(cKey, parsedC);
        emitConflicts();
      }
    }
    if (rawQ) {
      const parsedQ = JSON.parse(rawQ);
      if (Array.isArray(parsedQ) && parsedQ.length) {
        memQueues.set(qKey, parsedQ);
        emit();
        return parsedQ;
      }
    }
  } catch {
    /* ignore */
  }
  return memQueues.get(qKey) || EMPTY_LIST;
};

export const getOutboxItems = (setupId = null) => {
  const all = readQueue();
  if (!setupId) return all;
  const sid = String(setupId);
  return all.filter((item) => String(item.setupId) === sid);
};

export const getQueuedMarks = (setupId = null) =>
  getOutboxItems(setupId).filter((item) => !item.kind || item.kind === 'mark');

export const hasPendingOfflineChanges = (scopeOverride = null) => {
  const scope = scopeOverride || getCacheScope();
  if (!scope || scope === 'anon') return false;
  const list = memQueues.get(keyFor(QUEUE_PREFIX, scope)) || EMPTY_LIST;
  return list.length > 0;
};

export const enqueueOfflineMutation = ({
  kind,
  setupId,
  payload = {},
  tempId = null,
  dedupeKey = null,
}) => {
  if (!kind || !setupId) return null;
  const list = readQueue();
  const id = dedupeKey || `${kind}:${setupId}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
  const entry = {
    id,
    kind,
    setupId: String(setupId),
    payload,
    tempId: tempId || null,
    queuedAt: Date.now(),
  };
  const next = dedupeKey ? [...list.filter((item) => item.id !== dedupeKey), entry] : [...list, entry];
  writeQueue(next);
  return entry;
};

export const enqueueOfflineMark = ({
  setupId,
  occurrenceId,
  status,
  override = false,
  date = '',
  subjectId = '',
  ruleId = '',
  startTime = '',
  className = '',
  attendanceUnits = 1,
  prevStatus = 'pending',
}) => {
  if (!setupId || (!occurrenceId && !ruleId)) return;
  const list = readQueue();
  const occKey = occurrenceId || `pred:${ruleId}:${date}`;
  const id = `${setupId}:${occKey}`;
  const existing = list.find((item) => item.id === id);
  const entry = {
    id,
    kind: 'mark',
    setupId: String(setupId),
    occurrenceId: String(occKey),
    ruleId: ruleId ? String(ruleId) : '',
    startTime: String(startTime || ''),
    className: String(className || ''),
    status,
    override: Boolean(override),
    date: String(date || ''),
    subjectId: String(subjectId || ''),
    attendanceUnits: Number(attendanceUnits) || 1,
    prevStatus: existing ? existing.prevStatus : prevStatus || 'pending',
    payload: {
      occurrenceId: String(occKey),
      ruleId: ruleId ? String(ruleId) : '',
      startTime: String(startTime || ''),
      className: String(className || ''),
      status,
      override: Boolean(override),
      date: String(date || ''),
      subjectId: String(subjectId || ''),
      attendanceUnits: Number(attendanceUnits) || 1,
      prevStatus: existing ? existing.prevStatus : prevStatus || 'pending',
    },
    queuedAt: Date.now(),
  };
  writeQueue([...list.filter((item) => item.id !== id), entry]);
};

export const clearOfflineQueue = ({ userId = null } = {}) => {
  if (userId) {
    const sid = String(userId);
    const qk = keyFor(QUEUE_PREFIX, sid);
    const mk = keyFor(IDMAP_PREFIX, sid);
    const ck = keyFor(CONFLICT_PREFIX, sid);
    memQueues.delete(qk);
    memIdMaps.delete(mk);
    memConflicts.delete(ck);
    kv.delete(qk);
    kv.delete(mk);
    kv.delete(ck);
  } else {
    memQueues.clear();
    memIdMaps.clear();
    memConflicts.clear();
    for (const k of kv.getAllKeys()) {
      if (k.startsWith(QUEUE_PREFIX) || k.startsWith(IDMAP_PREFIX) || k.startsWith(CONFLICT_PREFIX)) {
        kv.delete(k);
      }
    }
  }
  emit();
  emitConflicts();
};

const unwrapData = (res) => res?.data?.data ?? res?.data ?? res;

const resolveTemp = (idMap, val) => {
  if (!val) return val;
  const s = String(val);
  return idMap[s] || s;
};

const pushConflict = (conflict) => {
  const list = readConflicts();
  const next = [...list.filter((c) => c.id !== conflict.id), conflict];
  writeConflicts(next);
};

const findMatchingServerOccurrenceId = async (setupId, item, idMap) => {
  const rawOccId = String(item.occurrenceId || item.payload?.occurrenceId || '');
  if (rawOccId && !rawOccId.startsWith('pred:') && !rawOccId.startsWith('temp:')) {
    return rawOccId;
  }
  const date = String(item.date || item.payload?.date || '').slice(0, 10);
  if (!date) return null;
  const targetRuleId = resolveTemp(idMap, item.ruleId || item.payload?.ruleId);
  const targetSubjectId = resolveTemp(idMap, item.subjectId || item.payload?.subjectId);
  const targetStart = String(item.startTime || item.payload?.startTime || '');

  const res = await API.get(`/api/v1/setup/${setupId}/occurrences`, { params: { from: date, to: date } });
  const d = unwrapData(res);
  const list = Array.isArray(d) ? d : d?.occurrences || [];
  const found = list.find((o) => {
    const rid = String(o?.recurringRuleId?._id ?? o?.recurringRuleId ?? o?.ruleId ?? '');
    if (targetRuleId && rid && rid === targetRuleId) return true;
    const sid = String(o?.subjectId?._id ?? o?.subjectId ?? o?.subject?._id ?? o?.subject ?? '');
    const st = String(o?.plannedStartTime || o?.startTime || '');
    return targetSubjectId && sid === targetSubjectId && (!targetStart || st === targetStart);
  });
  return found ? String(found._id || found.id) : null;
};

const replayItem = async (item, idMap) => {
  const kind = item.kind || 'mark';
  const setupId = resolveTemp(idMap, item.setupId);
  const p = item.payload || {};

  switch (kind) {
    case 'setup_update':
      await API.patch(`/api/v1/setup/${setupId}`, p);
      return;
    case 'setup_archive':
      await API.patch(`/api/v1/setup/${setupId}/archive`);
      return;
    case 'setup_activate':
      await API.patch(`/api/v1/setup/${setupId}/activate`);
      return;
    case 'subject_create': {
      const res = unwrapData(await API.post(`/api/v1/setup/${setupId}/subjects`, p));
      const realId = res?.subject?._id || res?.subject?.id || res?._id || res?.id;
      if (item.tempId && realId) idMap[item.tempId] = String(realId);
      return;
    }
    case 'subject_update': {
      const sid = resolveTemp(idMap, p.subjectId);
      await API.patch(`/api/v1/setup/${setupId}/subjects/${sid}`, p.body);
      return;
    }
    case 'subject_archive': {
      const sid = resolveTemp(idMap, p.subjectId);
      await API.patch(`/api/v1/setup/${setupId}/subjects/${sid}/archive`);
      return;
    }
    case 'subject_restore': {
      const sid = resolveTemp(idMap, p.subjectId);
      await API.patch(`/api/v1/setup/${setupId}/subjects/${sid}/restore`);
      return;
    }
    case 'subject_delete': {
      const sid = resolveTemp(idMap, p.subjectId);
      await API.delete(`/api/v1/setup/${setupId}/subjects/${sid}`, {
        data: { confirmName: p.confirmName },
      });
      return;
    }
    case 'rule_create': {
      const body = { ...p, subjectId: resolveTemp(idMap, p.subjectId) };
      const res = unwrapData(await API.post(`/api/v1/setup/${setupId}/rules`, body));
      const realId = res?.rule?._id || res?.rule?.id || res?._id || res?.id;
      if (item.tempId && realId) idMap[item.tempId] = String(realId);
      return;
    }
    case 'rule_update': {
      const rid = resolveTemp(idMap, p.ruleId);
      const body = p.body?.subjectId ? { ...p.body, subjectId: resolveTemp(idMap, p.body.subjectId) } : p.body;
      await API.patch(`/api/v1/setup/${setupId}/rules/${rid}`, body);
      return;
    }
    case 'rule_delete': {
      const rid = resolveTemp(idMap, p.ruleId);
      await API.delete(`/api/v1/setup/${setupId}/rules/${rid}`, {
        data: { confirm: Boolean(p.confirm) },
      });
      return;
    }
    case 'event_create': {
      const res = unwrapData(await API.post(`/api/v1/setup/${setupId}/calendar-events`, p));
      const realId = res?.event?._id || res?.event?.id || res?._id || res?.id;
      if (item.tempId && realId) idMap[item.tempId] = String(realId);
      return;
    }
    case 'event_update': {
      const eid = resolveTemp(idMap, p.eventId);
      await API.patch(`/api/v1/setup/${setupId}/calendar-events/${eid}`, p.body);
      return;
    }
    case 'event_confirm': {
      const eid = resolveTemp(idMap, p.eventId);
      await API.post(`/api/v1/setup/${setupId}/calendar-events/${eid}/confirm`);
      return;
    }
    case 'event_delete': {
      const eid = resolveTemp(idMap, p.eventId);
      await API.delete(`/api/v1/setup/${setupId}/calendar-events/${eid}`);
      return;
    }
    case 'extra_set': {
      const sid = resolveTemp(idMap, p.subjectId);
      await API.put(`/api/v1/setup/${setupId}/extra-classes/${sid}`, p.body);
      return;
    }
    case 'extra_match': {
      const sid = resolveTemp(idMap, p.subjectId);
      await API.post(`/api/v1/setup/${setupId}/extra-classes/${sid}/match`, p.body);
      return;
    }
    case 'extra_delete': {
      const sid = resolveTemp(idMap, p.subjectId);
      await API.delete(`/api/v1/setup/${setupId}/extra-classes/${sid}`);
      return;
    }
    case 'mark':
    default: {
      const realOccId = await findMatchingServerOccurrenceId(setupId, item, idMap);
      if (!realOccId) {
        const err = new Error('Class no longer exists on the server schedule (it may have been removed or cancelled by your CR).');
        err.response = { status: 404, data: { message: err.message } };
        throw err;
      }
      const nextStatus = item.status ?? p.status;
      if (nextStatus === 'pending') {
        await API.delete(`/api/v1/setup/${setupId}/occurrences/${realOccId}/status`);
      } else {
        await API.patch(`/api/v1/setup/${setupId}/occurrences/${realOccId}/status`, {
          status: nextStatus,
          overrideCancellation: Boolean(item.override ?? p.override),
        });
      }
    }
  }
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
    const idMap = { ...readIdMap() };
    const remaining = [];

    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      try {
        await replayItem(item, idMap);
        flushed += 1;
        touchedSetups.add(resolveTemp(idMap, item.setupId));
      } catch (err) {
        const status = err?.response?.status;
        if (status && status >= 400 && status < 500) {
          const msg = err?.response?.data?.message || err?.message || 'Could not sync offline change.';
          const isMark = !item.kind || item.kind === 'mark';
          const isCancellationConflict =
            isMark &&
            (status === 409 || /cancel|lock|official|withdrawn/i.test(msg));
          pushConflict({
            id: `${item.id}:${Date.now()}`,
            setupId: resolveTemp(idMap, item.setupId),
            kind: isMark ? 'mark_conflict' : 'mutation_conflict',
            title: item.className || item.payload?.title || item.payload?.name || item.kind || 'Class mark',
            date: item.date || item.payload?.date || '',
            attemptedStatus: item.status || item.payload?.status || '',
            occurrenceId: resolveTemp(idMap, item.occurrenceId),
            serverReason: msg,
            canOverride: isCancellationConflict && (item.status || item.payload?.status) !== 'pending',
            item,
            createdAt: Date.now(),
          });
          touchedSetups.add(resolveTemp(idMap, item.setupId));
          continue;
        }
        remaining.push(...list.slice(i));
        break;
      }
    }

    writeIdMap(remaining.length ? idMap : {});
    writeQueue(remaining);

    if (flushed > 0) {
      lastFlushedAt = Date.now();
      for (const sid of touchedSetups) {
        invalidateCachePrefix(`setup:${sid}:`);
      }
      invalidateCachePrefix('home:');
      invalidateCachePrefix('setups:');
      emit();
    }

    return { flushed, remaining: remaining.length };
  })().finally(() => {
    flushingPromise = null;
  });

  return flushingPromise;
};

export const dismissSyncConflict = (conflictId) => {
  writeConflicts(readConflicts().filter((c) => c.id !== conflictId));
};

export const resolveSyncConflict = async (conflictId, mode = 'keep_cr') => {
  const c = readConflicts().find((x) => x.id === conflictId);
  if (!c) return { ok: true };
  if (mode === 'keep_cr' || mode === 'dismiss') {
    dismissSyncConflict(conflictId);
    return { ok: true };
  }
  if (mode === 'override' && c.item) {
    try {
      const setupId = c.setupId;
      const realOccId = await findMatchingServerOccurrenceId(setupId, c.item, readIdMap());
      if (!realOccId) {
        dismissSyncConflict(conflictId);
        return { ok: false, message: 'Class no longer exists on server.' };
      }
      await API.patch(`/api/v1/setup/${setupId}/occurrences/${realOccId}/status`, {
        status: c.attemptedStatus,
        overrideCancellation: true,
      });
      dismissSyncConflict(conflictId);
      invalidateCachePrefix(`setup:${setupId}:`);
      invalidateCachePrefix('home:');
      lastFlushedAt = Date.now();
      emit();
      return { ok: true };
    } catch (err) {
      return { ok: false, message: err?.response?.data?.message || err?.message || 'Could not override.' };
    }
  }
  return { ok: true };
};

if (!process.env.JEST_WORKER_ID && AppState?.addEventListener) {
  AppState.addEventListener('change', (state) => {
    appStateCurrent = state;
    if (state === 'active') {
      if (networkOffline) {
        probeNetworkStatus().catch(() => {});
      } else {
        flushOfflineQueue().catch(() => {});
      }
    } else {
      clearReconnectTimer();
    }
  });
}

if (!process.env.JEST_WORKER_ID && typeof NetInfo?.addEventListener === 'function') {
  try {
    NetInfo.addEventListener((state) => {
      if (state?.isConnected === false || state?.isInternetReachable === false) {
        markNetworkOffline();
      } else if (state?.isConnected && state?.isInternetReachable !== false && networkOffline) {
        probeNetworkStatus().catch(() => {});
      }
    });
  } catch {
    /* ignore */
  }
}

if (!process.env.JEST_WORKER_ID && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('offline', markNetworkOffline);
  window.addEventListener('online', () => {
    probeNetworkStatus().catch(() => {});
  });
}

if (typeof onNetworkActivity === 'function') {
  onNetworkActivity((online) => {
    if (online) markNetworkOnline();
    else markNetworkOffline();
  });
}

if (typeof onSessionCleared === 'function') {
  onSessionCleared(({ preserveOfflineData, userId }) => {
    if (!preserveOfflineData) {
      clearOfflineQueue({ userId: userId || undefined });
    }
  });
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const subscribeConflicts = (fn) => {
  conflictListeners.add(fn);
  return () => conflictListeners.delete(fn);
};

export const openConflictReview = () => {
  for (const fn of [...conflictModalListeners]) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
};

export const subscribeConflictReview = (fn) => {
  conflictModalListeners.add(fn);
  return () => conflictModalListeners.delete(fn);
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

export const useSyncConflicts = (setupId = null) => {
  const list = useSyncExternalStore(subscribeConflicts, readConflicts, readConflicts);
  const items = setupId ? list.filter((x) => String(x.setupId) === String(setupId)) : list;
  return {
    conflicts: items,
    count: items.length,
    dismiss: dismissSyncConflict,
    resolve: resolveSyncConflict,
  };
};

export const overlayQueuedMarksOnClasses = (setupId, classes, queuedItems = null) => {
  if (!setupId || !Array.isArray(classes) || !classes.length) return classes;
  const queued = Array.isArray(queuedItems)
    ? queuedItems.filter((q) => !q.kind || q.kind === 'mark')
    : getQueuedMarks(setupId);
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

export const overlayQueuedMarksOnDays = (setupId, days, queuedItems = null) => {
  if (!setupId || !days) return days;
  const queued = Array.isArray(queuedItems)
    ? queuedItems.filter((q) => !q.kind || q.kind === 'mark')
    : getQueuedMarks(setupId);
  if (!queued.length) return days;
  if (Array.isArray(days)) {
    if (!days.length) return days;
    let changed = false;
    const next = days.map((day) => {
      const nextClasses = overlayQueuedMarksOnClasses(setupId, day.classes, queued);
      if (nextClasses === day.classes) return day;
      changed = true;
      return { ...day, classes: nextClasses };
    });
    return changed ? next : days;
  }
  if (typeof days === 'object') {
    let changed = false;
    const next = {};
    for (const [dateKey, list] of Object.entries(days)) {
      const overlaid = overlayQueuedMarksOnClasses(setupId, list, queued);
      if (overlaid !== list) changed = true;
      next[dateKey] = overlaid;
    }
    return changed ? next : days;
  }
  return days;
};

export const overlayQueuedMarksOnAttendance = (setupId, overview, queuedItems = null) => {
  if (!setupId || !overview) return overview;
  const queued = Array.isArray(queuedItems)
    ? queuedItems.filter((q) => !q.kind || q.kind === 'mark')
    : getQueuedMarks(setupId);
  if (!queued.length) return overview;

  let dAttTotal = 0;
  let dHeldTotal = 0;
  const bySubj = new Map();

  for (const q of queued) {
    const d = statusDelta(q.prevStatus, q.status, q.attendanceUnits);
    if (!d.dAtt && !d.dHeld) continue;
    dAttTotal += d.dAtt;
    dHeldTotal += d.dHeld;
    if (q.subjectId) {
      const cur = bySubj.get(q.subjectId) || { dAtt: 0, dHeld: 0 };
      cur.dAtt += d.dAtt;
      cur.dHeld += d.dHeld;
      bySubj.set(q.subjectId, cur);
    }
  }

  if (!dAttTotal && !dHeldTotal) return overview;

  const patchBucket = (obj, dAtt, dHeld) => {
    if (!obj) return obj;
    const attKey = 'attendedUnits' in obj ? 'attendedUnits' : 'attended';
    const heldKey = 'heldUnits' in obj ? 'heldUnits' : 'held';
    const nextAtt = Math.max(0, Number(obj[attKey] || 0) + dAtt);
    const nextHeld = Math.max(0, Number(obj[heldKey] || 0) + dHeld);
    const nextPct = nextHeld > 0 ? Math.round((nextAtt / nextHeld) * 1000) / 10 : null;
    return {
      ...obj,
      [attKey]: nextAtt,
      [heldKey]: nextHeld,
      ...(attKey !== 'attended' && 'attended' in obj ? { attended: nextAtt } : {}),
      ...(heldKey !== 'held' && 'held' in obj ? { held: nextHeld } : {}),
      percentage: nextPct,
    };
  };

  return {
    ...overview,
    overall: patchBucket(overview.overall, dAttTotal, dHeldTotal),
    subjects: Array.isArray(overview.subjects)
      ? overview.subjects.map((row) => {
          const sid = String(row?.subject?.id ?? row?.subject?._id ?? row?.id ?? row?._id ?? '');
          const delta = bySubj.get(sid);
          return delta ? patchBucket(row, delta.dAtt, delta.dHeld) : row;
        })
      : overview.subjects,
  };
};
