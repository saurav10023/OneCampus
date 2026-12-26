// Client-side memory + localStorage cache scoped by active user ID.
// Powers instant screen transitions + background revalidation matching OneCampus mobile.

const PREFIX = 'appcache:v1:';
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
          entry = parsed;
          memory.set(full, parsed);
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

export const setCached = (key, value, { persist = false } = {}) => {
  const full = scopedKey(key);
  const entry = { v: value, t: Date.now() };
  memory.set(full, entry);
  if (persist && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(full, JSON.stringify(entry));
    } catch {
      /* ignore quota errors */
    }
  }
  return value;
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
