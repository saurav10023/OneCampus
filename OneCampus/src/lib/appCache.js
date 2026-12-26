import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_PREFIX = 'appCache:v1:';
const PERSIST_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_PERSISTED_KEYS = 28;
const PINNED_SUFFIXES = [':activeSetup', ':home:vm'];
const isPinnedStorageKey = (k) =>
  PINNED_SUFFIXES.some((s) => k.endsWith(s)) || k.includes(':offlineBase:');
const memory = new Map();
const inflight = new Map();
const persistedOrder = new Map(); // storageKey -> ts for zero-overhead LRU pruning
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
    persistedOrder.clear();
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

export const prunePersistedPrefix = (prefix, maxKeep) => {
  if (activeScope === 'anon' || !maxKeep || maxKeep < 1) return;
  const fullPrefix = `${STORAGE_PREFIX}${scopedKey(prefix)}`;
  const matches = [];
  for (const [k, ts] of persistedOrder.entries()) {
    if (k.startsWith(fullPrefix)) matches.push({ k, ts });
  }
  if (matches.length <= maxKeep) return;
  matches.sort((a, b) => a.ts - b.ts);
  const drop = matches.slice(0, matches.length - maxKeep);
  for (const item of drop) {
    persistedOrder.delete(item.k);
    const memKey = item.k.slice(STORAGE_PREFIX.length);
    memory.delete(memKey);
    AsyncStorage.removeItem(item.k).catch(() => {});
  }
};

export const setCached = (key, value, { persist = false, maxPrefixKeys = 0, prefixGroup = '' } = {}) => {
  const full = scopedKey(key);
  const ts = Date.now();
  const entry = { value, ts };
  memory.set(full, entry);
  if (persist && activeScope !== 'anon') {
    const storageKey = `${STORAGE_PREFIX}${full}`;
    persistedOrder.set(storageKey, ts);
    AsyncStorage.setItem(storageKey, JSON.stringify(entry)).catch(() => {});
    if (maxPrefixKeys > 0 && prefixGroup) {
      prunePersistedPrefix(prefixGroup, maxPrefixKeys);
    }
    if (persistedOrder.size > MAX_PERSISTED_KEYS) {
      const scopePrefix = `${STORAGE_PREFIX}${activeScope}:`;
      const candidates = [];
      for (const [k, t] of persistedOrder.entries()) {
        if (k.startsWith(scopePrefix) && k !== storageKey && !isPinnedStorageKey(k)) {
          candidates.push({ k, t });
        }
      }
      candidates.sort((a, b) => a.t - b.t);
      const excess = persistedOrder.size - MAX_PERSISTED_KEYS;
      for (const item of candidates.slice(0, excess)) {
        persistedOrder.delete(item.k);
        AsyncStorage.removeItem(item.k).catch(() => {});
      }
    }
  }
  return entry;
};

export const hydrateCached = async (key, maxAgeMs = PERSIST_MAX_AGE_MS) => {
  const mem = getCached(key, maxAgeMs);
  if (mem) return mem;
  if (activeScope === 'anon') return null;
  const full = scopedKey(key);
  const storageKey = `${STORAGE_PREFIX}${full}`;
  try {
    const raw = await AsyncStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== 'number') return null;
    if (Date.now() - parsed.ts > maxAgeMs) return null;
    if (!memory.has(full)) memory.set(full, parsed);
    persistedOrder.set(storageKey, parsed.ts);
    return parsed;
  } catch {
    return null;
  }
};

export const hydratePersistedValue = async (key, maxAgeMs = PERSIST_MAX_AGE_MS) => {
  const entry = await hydrateCached(key, maxAgeMs);
  return entry ? entry.value : null;
};

export const isSameSnapshot = (a, b) => {
  if (a === b) return true;
  if (!a || !b) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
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

export const clearAppCache = ({ preserveOfflineData = false } = {}) => {
  const prevScope = activeScope;
  memory.clear();
  inflight.clear();
  activeScope = 'anon';
  if (prevScope !== 'anon') {
    if (!preserveOfflineData) {
      AsyncStorage.removeItem(`${STORAGE_PREFIX}${prevScope}:activeSetup`).catch(() => {});
      AsyncStorage.removeItem(`${STORAGE_PREFIX}${prevScope}:home:vm`).catch(() => {});
    }
    if (typeof AsyncStorage.getAllKeys === 'function') {
      AsyncStorage.getAllKeys()
        .then((keys) => {
          const drop = keys.filter(
            (k) =>
              k.startsWith(`${STORAGE_PREFIX}${prevScope}:`) &&
              (!preserveOfflineData || !k.endsWith(':offlineBase'))
          );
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
