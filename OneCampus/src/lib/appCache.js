import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_PREFIX = 'appCache:v1:';
const memory = new Map();
const inflight = new Map();
const invalidationListeners = new Set();
let activeScope = 'anon';

export const subscribeCacheInvalidation = (listener) => {
  if (typeof listener !== 'function') return () => {};
  invalidationListeners.add(listener);
  return () => invalidationListeners.delete(listener);
};

const notifyInvalidation = (prefix) => {
  for (const fn of [...invalidationListeners]) {
    try {
      fn(prefix);
    } catch {
      /* ignore */
    }
  }
};

export const setCacheScope = (userId) => {
  const next = userId ? String(userId) : 'anon';
  if (next !== activeScope) {
    memory.clear();
    inflight.clear();
    activeScope = next;
  }
};

export const getCacheScope = () => activeScope;

const scopedKey = (key) => `${activeScope}:${key}`;

export const getCached = (key, maxAgeMs = Infinity) => {
  const entry = memory.get(scopedKey(key));
  if (!entry) return null;
  if (maxAgeMs < Infinity && Date.now() - entry.ts > maxAgeMs) return null;
  return entry;
};

export const getFreshCached = (key, maxAgeMs = Infinity) => {
  const entry = getCached(key, maxAgeMs);
  return entry ? entry.value : null;
};

export const setCached = (key, value, { persist = false } = {}) => {
  const full = scopedKey(key);
  const entry = { value, ts: Date.now() };
  memory.set(full, entry);
  if (persist && activeScope !== 'anon') {
    AsyncStorage.setItem(`${STORAGE_PREFIX}${full}`, JSON.stringify(entry)).catch(() => {});
  }
  return entry;
};

export const hydrateCached = async (key, maxAgeMs = 1000 * 60 * 60 * 12) => {
  const mem = getCached(key, maxAgeMs);
  if (mem) return mem;
  if (activeScope === 'anon') return null;
  const full = scopedKey(key);
  try {
    const raw = await AsyncStorage.getItem(`${STORAGE_PREFIX}${full}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== 'number') return null;
    if (Date.now() - parsed.ts > maxAgeMs) return null;
    if (!memory.has(full)) memory.set(full, parsed);
    return parsed;
  } catch {
    return null;
  }
};

export const invalidateCachePrefix = (prefix) => {
  const fullPrefix = `${activeScope}:${prefix}`;
  for (const k of [...memory.keys()]) {
    if (k.startsWith(fullPrefix)) memory.delete(k);
  }
  for (const k of [...inflight.keys()]) {
    if (k.startsWith(fullPrefix)) inflight.delete(k);
  }
  if (activeScope !== 'anon') {
    // Also wipe persisted AsyncStorage keys so deleted/archived setups never rehydrate on reload.
    AsyncStorage.removeItem(`${STORAGE_PREFIX}${fullPrefix}`).catch(() => {});
    if (prefix === 'home:' || prefix === 'home:vm') {
      AsyncStorage.removeItem(`${STORAGE_PREFIX}${activeScope}:home:vm`).catch(() => {});
    }
    if (typeof AsyncStorage.getAllKeys === 'function') {
      AsyncStorage.getAllKeys()
        .then((keys) => {
          const drop = keys.filter((k) => k.startsWith(`${STORAGE_PREFIX}${fullPrefix}`));
          if (drop.length && typeof AsyncStorage.multiRemove === 'function') {
            return AsyncStorage.multiRemove(drop);
          }
          return null;
        })
        .catch(() => {});
    }
  }
  notifyInvalidation(prefix);
};

export const clearAppCache = () => {
  const prevScope = activeScope;
  memory.clear();
  inflight.clear();
  activeScope = 'anon';
  if (prevScope !== 'anon') {
    AsyncStorage.removeItem(`${STORAGE_PREFIX}${prevScope}:activeSetup`).catch(() => {});
    AsyncStorage.removeItem(`${STORAGE_PREFIX}${prevScope}:home:vm`).catch(() => {});
    if (typeof AsyncStorage.getAllKeys === 'function') {
      AsyncStorage.getAllKeys()
        .then((keys) => {
          const drop = keys.filter((k) => k.startsWith(`${STORAGE_PREFIX}${prevScope}:`));
          if (drop.length && typeof AsyncStorage.multiRemove === 'function') {
            return AsyncStorage.multiRemove(drop);
          }
          return null;
        })
        .catch(() => {});
    }
  }
  notifyInvalidation('*');
};

export const dedupeInflight = (key, fn) => {
  const full = scopedKey(key);
  if (inflight.has(full)) return inflight.get(full);
  const p = Promise.resolve()
    .then(fn)
    .finally(() => {
      if (inflight.get(full) === p) inflight.delete(full);
    });
  inflight.set(full, p);
  return p;
};

/** Defer secondary background fetches after UI animations/transitions settle (RN 0.81+ safe). */
export const scheduleIdle = (fn, timeoutMs = 220) => {
  const g = typeof global !== 'undefined' ? global : null;
  if (g && typeof g.requestIdleCallback === 'function') {
    const id = g.requestIdleCallback(() => fn(), { timeout: timeoutMs });
    return () => g.cancelIdleCallback?.(id);
  }
  const id = setTimeout(fn, 120);
  return () => clearTimeout(id);
};
