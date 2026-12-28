// Client-side memory + localStorage cache scoped by active user ID.
// Powers instant screen transitions + background revalidation matching OneCampus mobile.

const PREFIX = 'appcache:v1:';
const PERSIST_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_PERSISTED_KEYS = 80;
const PINNED_SUFFIXES = [
  ':activeSetup',
  ':home:vm',
  ':overview:false',
  ':today',
  ':rules',
  ':events',
  ':extra',
  ':official',
  ':subjects:active',
  ':setups:list:all',
];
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

const scopedKey = (key) => `${PREFIX}${activeScope}:${key}`;

export const setCacheScope = (userId) => {
  const next = userId ? String(userId) : 'anon';
  if (next === activeScope) return;
  activeScope = next;
  memory.clear();
  inflight.clear();
};

export const getCacheScope = () => activeScope;

export const getCached = (key, maxAgeMs = Infinity) => {
  const full = scopedKey(key);
  let entry = memory.get(full);
  if (!entry && typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(full);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.v !== undefined && typeof parsed.t === 'number') {
          if (Date.now() - parsed.t <= PERSIST_MAX_AGE_MS) {
            entry = parsed;
            memory.set(full, parsed);
          } else {
            localStorage.removeItem(full);
          }
        }
      }
    } catch {
      /* ignore */
    }
  }
  if (!entry) return null;
  const age = Date.now() - entry.t;
  return {
    value: entry.v,
    updatedAt: entry.t,
    stale: age > maxAgeMs,
  };
};

export const getFreshCached = (key, maxAgeMs = Infinity) => {
  const entry = getCached(key, maxAgeMs);
  return entry && !entry.stale ? entry.value : null;
};

const listPersistedScopeEntries = (prefix = `${PREFIX}${activeScope}:`) => {
  if (typeof localStorage === 'undefined') return [];
  const entries = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      let t = 0;
      try {
        const parsed = JSON.parse(localStorage.getItem(k) || 'null');
        t = typeof parsed?.t === 'number' ? parsed.t : 0;
      } catch {
        t = 0;
      }
      entries.push({ k, t, pinned: PINNED_SUFFIXES.some((s) => k.endsWith(s)) });
    }
  } catch {
    /* ignore */
  }
  return entries.sort((a, b) => a.t - b.t);
};

export const prunePersistedPrefix = (prefix, maxKeep) => {
  if (typeof localStorage === 'undefined' || !maxKeep || maxKeep < 1) return;
  const entries = listPersistedScopeEntries(scopedKey(prefix));
  if (entries.length <= maxKeep) return;
  const toDrop = entries.slice(0, entries.length - maxKeep);
  for (const item of toDrop) {
    try {
      localStorage.removeItem(item.k);
      memory.delete(item.k);
    } catch {
      /* ignore */
    }
  }
};

const evictOldestPersisted = (count = 4) => {
  if (typeof localStorage === 'undefined') return 0;
  const entries = listPersistedScopeEntries().filter((e) => !e.pinned);
  let removed = 0;
  for (const item of entries.slice(0, count)) {
    try {
      localStorage.removeItem(item.k);
      removed += 1;
    } catch {
      /* ignore */
    }
  }
  return removed;
};

export const setCached = (key, value, { persist = false, maxPrefixKeys = 0, prefixGroup = '' } = {}) => {
  const full = scopedKey(key);
  const entry = { v: value, t: Date.now() };
  memory.set(full, entry);
  if (persist && typeof localStorage !== 'undefined' && activeScope !== 'anon') {
    const serialized = JSON.stringify(entry);
    try {
      localStorage.setItem(full, serialized);
    } catch {
      if (evictOldestPersisted(6) > 0) {
        try {
          localStorage.setItem(full, serialized);
        } catch {
          /* ignore quota errors */
        }
      }
    }
    if (maxPrefixKeys > 0 && prefixGroup) {
      prunePersistedPrefix(prefixGroup, maxPrefixKeys);
    }
    const all = listPersistedScopeEntries();
    if (all.length > MAX_PERSISTED_KEYS) {
      const removable = all.filter((e) => !e.pinned && e.k !== full);
      const excess = all.length - MAX_PERSISTED_KEYS;
      for (const item of removable.slice(0, excess)) {
        try {
          localStorage.removeItem(item.k);
        } catch {
          /* ignore */
        }
      }
    }
  }
  return value;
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

export const hydrateCached = async (key) => {
  const full = scopedKey(key);
  const existing = memory.get(full);
  if (existing) return existing.v;
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(full);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.v !== undefined && typeof parsed.t === 'number') {
      memory.set(full, parsed);
      return parsed.v;
    }
  } catch {
    /* ignore */
  }
  return null;
};

export const invalidateCachePrefix = (prefix) => {
  const fullPrefix = scopedKey(prefix);
  for (const key of Array.from(memory.keys())) {
    if (key.startsWith(fullPrefix)) memory.delete(key);
  }
  for (const key of Array.from(inflight.keys())) {
    if (key.startsWith(fullPrefix)) inflight.delete(key);
  }
  if (typeof localStorage !== 'undefined') {
    try {
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(fullPrefix)) localStorage.removeItem(k);
      }
    } catch {
      /* ignore */
    }
  }
  notifyInvalidation(prefix);
};

export const clearAppCache = () => {
  memory.clear();
  inflight.clear();
  if (typeof localStorage !== 'undefined') {
    try {
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PREFIX)) localStorage.removeItem(k);
      }
    } catch {
      /* ignore */
    }
  }
  notifyInvalidation('*');
};

export const dedupeInflight = (key, factory) => {
  const full = scopedKey(key);
  const existing = inflight.get(full);
  if (existing) return existing;
  const promise = Promise.resolve()
    .then(factory)
    .finally(() => {
      if (inflight.get(full) === promise) inflight.delete(full);
    });
  inflight.set(full, promise);
  return promise;
};

export const scheduleIdle = (fn, delayMs = 200) => {
  const id = setTimeout(fn, delayMs);
  return () => clearTimeout(id);
};
