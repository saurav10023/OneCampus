import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ENV } from '@/config/env';
import { clearAppCache, setCacheScope } from '@/lib/appCache';
import { kv, migrateFromAsyncStorageOnce } from '@/lib/storage';
import { beginSyncActivity, recordLastSyncedAt } from '@/lib/syncActivity';
import { isBackendWarm, markBackendReady } from './warmup';

// ---------------------------------------------------------------------------
// Base URL (locked to Render production URL via .env)
// ---------------------------------------------------------------------------

export const DEFAULT_BASE_URL =
  ENV.RENDER_API_URL || ENV.API_URL || 'https://onecampus-0s7c.onrender.com';

export const API_URL_PRESETS = [
  { key: 'prod', label: 'Render (.env)', url: DEFAULT_BASE_URL },
];

export let BASE_URL = DEFAULT_BASE_URL;

const API = axios.create({
  baseURL: BASE_URL,
  timeout: 60000, // a Render free-tier cold start can take close to a minute
});

export const getApiBaseUrl = () => API.defaults.baseURL || BASE_URL;

export const setApiBaseUrl = async () => {
  BASE_URL = DEFAULT_BASE_URL;
  API.defaults.baseURL = DEFAULT_BASE_URL;
  try {
    await AsyncStorage.removeItem('apiBaseUrl');
  } catch {
    /* ignore */
  }
  return DEFAULT_BASE_URL;
};

// ---------------------------------------------------------------------------
// Storage helpers (in-memory mirror + AsyncStorage persistence)
// ---------------------------------------------------------------------------

const SESSION_MAX_IDLE_MS = 365 * 24 * 60 * 60 * 1000;
const LAST_ACTIVE_KEY = 'sessionLastActiveAt';
let lastTouchMs = 0;

// Pure-JS base64url decoder so JWT exp checks work in Hermes, RN, and Jest without atob.
const decodeJwtExpMs = (token) => {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
    let bits = 0;
    let bitLen = 0;
    let out = '';
    for (let i = 0; i < b64.length; i += 1) {
      const idx = chars.indexOf(b64[i]);
      if (idx === -1) return null;
      bits = (bits << 6) | idx;
      bitLen += 6;
      if (bitLen >= 8) {
        bitLen -= 8;
        out += String.fromCharCode((bits >> bitLen) & 0xff);
      }
    }
    const json = JSON.parse(out);
    return typeof json?.exp === 'number' ? json.exp * 1000 : null;
  } catch {
    return null;
  }
};

const memCache = {
  user: null,
  accessToken: null,
  sessionLastActiveAt: null,
};

let hydrated = false;
let hydratePromise = null;

export const hydrateSession = async () => {
  if (hydrated) return memCache;
  if (!hydratePromise) {
    hydratePromise = (async () => {
      try {
        await migrateFromAsyncStorageOnce();
        const storedUser = kv.getString('user');
        const storedToken = kv.getString('accessToken');
        const storedLastActive = kv.getString(LAST_ACTIVE_KEY);
        memCache.user = storedUser || null;
        memCache.accessToken = storedToken || null;
        memCache.sessionLastActiveAt = storedLastActive || null;

        const now = Date.now();
        const expMs = decodeJwtExpMs(memCache.accessToken);
        const lastMs = memCache.sessionLastActiveAt ? Number(memCache.sessionLastActiveAt) : NaN;
        const expired =
          (expMs !== null && now >= expMs) ||
          (Number.isFinite(lastMs) && now - lastMs >= SESSION_MAX_IDLE_MS);

        if (expired) {
          memCache.user = null;
          memCache.accessToken = null;
          memCache.sessionLastActiveAt = null;
          kv.delete('user');
          kv.delete('accessToken');
          kv.delete(LAST_ACTIVE_KEY);
          clearAppCache();
        } else if (storedUser) {
          try {
            const parsedUser = JSON.parse(storedUser);
            setCacheScope(parsedUser?._id || parsedUser?.id);
          } catch {
            /* ignore */
          }
        }
        AsyncStorage.removeItem('apiBaseUrl').catch(() => {});
        BASE_URL = DEFAULT_BASE_URL;
        API.defaults.baseURL = DEFAULT_BASE_URL;
      } catch {
        /* ignore */
      } finally {
        hydrated = true;
      }
      return memCache;
    })();
  }
  return hydratePromise;
};

const storage = {
  get(key) {
    if (memCache[key] !== null && memCache[key] !== undefined) return memCache[key];
    const direct = kv.getString(key);
    if (direct !== null) memCache[key] = direct;
    return direct;
  },
  set(key, value) {
    memCache[key] = value;
    kv.set(key, value);
  },
  remove(key) {
    memCache[key] = null;
    kv.delete(key);
  },
};

const touchSessionActivity = (force = false) => {
  const now = Date.now();
  if (!force && now - lastTouchMs < 60_000) return;
  lastTouchMs = now;
  storage.set(LAST_ACTIVE_KEY, String(now));
};

const setSession = ({ user, accessToken } = {}) => {
  if (accessToken) storage.set('accessToken', accessToken);
  if (user) {
    setCacheScope(user?._id || user?.id);
    storage.set('user', JSON.stringify(user));
  }
  if (accessToken || user) touchSessionActivity(true);
};

const sessionClearListeners = new Set();

const clearSession = ({ preserveOfflineData = false, userId = null } = {}) => {
  const prevUser = getStoredUser();
  const uid = userId || prevUser?._id || prevUser?.id || '';
  storage.remove('user');
  storage.remove('accessToken');
  storage.remove(LAST_ACTIVE_KEY);
  lastTouchMs = 0;
  clearAppCache({ preserveOfflineData });
  for (const cb of sessionClearListeners) {
    try {
      cb({ preserveOfflineData, userId: uid });
    } catch {
      /* ignore */
    }
  }
  if (!preserveOfflineData) {
    const prefixes = ['offlineQueue:v1:', 'offlineIdMap:v1:', 'offlineConflicts:v1:'];
    for (const k of kv.getAllKeys()) {
      if (prefixes.some((p) => (uid ? k === `${p}${uid}` : k.startsWith(p)))) {
        kv.delete(k);
      }
    }
    if (typeof AsyncStorage.getAllKeys === 'function') {
      AsyncStorage.getAllKeys()
        .then((keys) => {
          const drop = keys.filter((k) =>
            prefixes.some((p) => (uid ? k === `${p}${uid}` : k.startsWith(p)))
          );
          if (drop.length && typeof AsyncStorage.multiRemove === 'function') {
            return AsyncStorage.multiRemove(drop);
          }
          return null;
        })
        .catch(() => {});
    }
  }
};

const getStoredUser = () => {
  const raw = storage.get('user');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------------------
// Session expiry event emitter (replaces window.dispatchEvent on RN)
// ---------------------------------------------------------------------------

const expiredListeners = new Set();
const netActivityListeners = new Set();

export const onSessionExpired = (cb) => {
  expiredListeners.add(cb);
  return () => expiredListeners.delete(cb);
};

export const onNetworkActivity = (cb) => {
  netActivityListeners.add(cb);
  return () => netActivityListeners.delete(cb);
};

export const onSessionCleared = (cb) => {
  sessionClearListeners.add(cb);
  return () => sessionClearListeners.delete(cb);
};

let netOfflineHint = false;

export const setAxiosOfflineHint = (offline) => {
  netOfflineHint = Boolean(offline);
};

const emitNetActivity = (online) => {
  netOfflineHint = !online;
  for (const cb of [...netActivityListeners]) {
    try {
      cb(online);
    } catch {
      /* ignore */
    }
  }
};

// ---------------------------------------------------------------------------
// Request interceptor: attach token, idempotency key & fail fast when offline
// ---------------------------------------------------------------------------

const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);
const INTENT_KEY_TTL_MS = 30 * 1000;
const recentIntentKeys = new Map();

const genIdempotencyKey = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 6)}`;

const isFormDataPayload = (data) => typeof FormData !== 'undefined' && data instanceof FormData;

const buildIntentSignature = (config) => {
  const method = String(config.method || 'get').toLowerCase();
  const url = String(config.url || '');
  let bodyStr = '';
  if (config.data !== undefined && config.data !== null && !isFormDataPayload(config.data)) {
    try {
      bodyStr = typeof config.data === 'string' ? config.data : JSON.stringify(config.data);
    } catch {
      bodyStr = '';
    }
  }
  return `${method}:${url}:${bodyStr}`;
};

const getOrCreateIntentKey = (config) => {
  const sig = buildIntentSignature(config);
  const now = Date.now();
  for (const [k, v] of recentIntentKeys.entries()) {
    if (v.expiresAt <= now) recentIntentKeys.delete(k);
  }
  const existing = recentIntentKeys.get(sig);
  if (existing && existing.expiresAt > now) {
    existing.expiresAt = now + INTENT_KEY_TTL_MS;
    return { key: existing.key, sig };
  }
  const key = genIdempotencyKey();
  recentIntentKeys.set(sig, { key, expiresAt: now + INTENT_KEY_TTL_MS });
  return { key, sig };
};

const isRecoverableMutationError = (error) => {
  if (!error || error.code === 'ERR_CANCELED' || error.isOfflineShortCircuit) return false;
  if (netOfflineHint) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const status = error.response?.status;
  return (
    error.code === 'ECONNABORTED' ||
    error.code === 'ERR_NETWORK' ||
    !error.response ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
};

API.interceptors.request.use(
  async (config) => {
    if (!hydrated) await hydrateSession();
    const token = storage.get('accessToken');
    if (token) config.headers.Authorization = `Bearer ${token}`;

    const isGet = !config.method || config.method.toLowerCase() === 'get';
    const isHealth = String(config.url || '').includes('/health');
    const browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    if (isGet && !isHealth && (netOfflineHint || browserOffline)) {
      const err = new Error('Network offline');
      err.config = config;
      err.isOfflineShortCircuit = true;
      return Promise.reject(err);
    }

    if (!isHealth && (!config.timeout || config.timeout === 60000) && isBackendWarm()) {
      config.timeout = isGet ? 7000 : 20000;
    }

    const methodLower = String(config.method || 'get').toLowerCase();
    const urlStr = String(config.url || '');
    if (
      MUTATING_METHODS.has(methodLower) &&
      !isFormDataPayload(config.data) &&
      !urlStr.includes('/logout')
    ) {
      config.headers = config.headers || {};
      if (!config.headers['Idempotency-Key']) {
        const { key, sig } = getOrCreateIntentKey(config);
        config.headers['Idempotency-Key'] = key;
        config._intentSig = sig;
      }
    }

    if (isGet) {
      config._endSync = beginSyncActivity();
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ---------------------------------------------------------------------------
// Session expiry. Sent once, even if several requests fail together.
// ---------------------------------------------------------------------------

let expiring = false;
const expireSession = (reason) => {
  if (expiring) return;
  expiring = true;
  console.warn('[auth] session ended by a 401:', reason);
  clearSession();
  expiredListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      /* ignore */
    }
  });
  setTimeout(() => {
    expiring = false;
  }, 1000);
};

// ---------------------------------------------------------------------------
// Response interceptor: only a real 401 ends the session.
// ---------------------------------------------------------------------------

const AUTH_PATHS = ['/login', '/register', '/logout'];

API.interceptors.response.use(
  (response) => {
    response.config?._endSync?.();
    if (response.config?._intentSig) {
      recentIntentKeys.delete(response.config._intentSig);
    }
    if (
      (!response.config?.method || response.config.method.toLowerCase() === 'get') &&
      String(response.config?.url || '').includes('/setup')
    ) {
      recordLastSyncedAt();
    }
    markBackendReady();
    emitNetActivity(true);
    if (storage.get('user')) {
      const refreshedToken = response.headers?.['x-refreshed-token'];
      if (refreshedToken) {
        setSession({ accessToken: refreshedToken });
      } else if (response.config?.headers?.Authorization) {
        touchSessionActivity();
      }
    }
    return response;
  },
  async (error) => {
    error.config?._endSync?.();
    const status = error.response?.status;
    if (!error.response && error.code !== 'ERR_CANCELED') {
      emitNetActivity(false);
    } else if (status) {
      emitNetActivity(true);
    }
    if (status && status !== 502 && status !== 503 && status !== 504) {
      markBackendReady();
    }

    const originalRequest = error.config;

    if (
      originalRequest &&
      !originalRequest._idempotentRetried &&
      !originalRequest._skipIdempotentRetry &&
      MUTATING_METHODS.has(String(originalRequest.method || '').toLowerCase()) &&
      originalRequest.headers?.['Idempotency-Key'] &&
      isRecoverableMutationError(error)
    ) {
      originalRequest._idempotentRetried = true;
      await new Promise((r) => setTimeout(r, 1200));
      return API.request(originalRequest);
    }

    if (!originalRequest || status !== 401) {
      return Promise.reject(error);
    }

    if (!storage.get('user')) return Promise.reject(error);

    const url = originalRequest.url || '';
    if (AUTH_PATHS.some((p) => url.includes(p))) return Promise.reject(error);

    expireSession(
      `${(originalRequest.method || 'get').toUpperCase()} ${url} -> ${error.response?.data?.message || 'no message'}`
    );
    return Promise.reject(error);
  }
);

// ---------------------------------------------------------------------------
// Auth endpoints (backend: /api/v1/users)
// ---------------------------------------------------------------------------

const AUTH_BASE = '/api/v1/users';

const isColdBootTransientError = (err) => {
  if (!err || err.code === 'ERR_CANCELED' || err.code === 'ECONNABORTED') return false;
  const status = err.response?.status;
  return !err.response || status === 502 || status === 503 || status === 504;
};

const postAuthWithWarmRetry = async (path, payload) => {
  const startedAt = Date.now();
  try {
    return await API.post(path, payload);
  } catch (err) {
    if (!isColdBootTransientError(err) || Date.now() - startedAt > 35000) {
      throw err;
    }
    await new Promise((r) => setTimeout(r, 1500));
    return await API.post(path, payload);
  }
};

export const loginUser = async (credentials) => {
  const res = await postAuthWithWarmRetry(`${AUTH_BASE}/login`, credentials);
  const { user, accessToken, accountRestored } = res.data.data;
  clearSession({ preserveOfflineData: true });
  setSession({ user, accessToken });
  return { user, accountRestored: Boolean(accountRestored) };
};

export const registerUser = async (payload) => {
  const res = await postAuthWithWarmRetry(`${AUTH_BASE}/register`, payload);
  return res.data.data;
};

export const logoutUser = async ({ preserveOfflineData = true } = {}) => {
  const prevUser = getStoredUser();
  const uid = prevUser?._id || prevUser?.id || '';
  try {
    await API.post(`${AUTH_BASE}/logout`);
  } finally {
    clearSession({ preserveOfflineData, userId: uid });
  }
};

export const fetchCurrentUser = async () => {
  const res = await API.get(`${AUTH_BASE}/me`);
  const user = res.data.data;
  setSession({ user });
  return user;
};

export const changePassword = async ({ currentPassword, newPassword }) => {
  const res = await API.patch(`${AUTH_BASE}/me/password`, { currentPassword, newPassword });
  const { accessToken } = res.data.data ?? {};
  if (accessToken) storage.set('accessToken', accessToken);
  return res.data.data;
};

// ---------------------------------------------------------------------------
// Saved accounts on Android / device for One-Tap Login
// ---------------------------------------------------------------------------

const SAVED_ACCOUNTS_KEY = 'savedLoginAccounts';
const MAX_SAVED_ACCOUNTS = 5;

const normalizeSavedAccount = (item) => {
  if (!item || typeof item !== 'object') return null;
  const identifier = String(item.identifier || '').trim();
  const password = String(item.password || '');
  if (!identifier || !password) return null;
  return {
    identifier,
    password,
    fullName: String(item.fullName || '').trim(),
    username: String(item.username || '').trim(),
    role: String(item.role || '').trim(),
    savedAt: item.savedAt || new Date().toISOString(),
  };
};

export const getSavedAccounts = async () => {
  try {
    const raw = await AsyncStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeSavedAccount).filter(Boolean).slice(0, MAX_SAVED_ACCOUNTS);
  } catch {
    return [];
  }
};

export const saveLoginAccount = async ({ identifier, password, user } = {}) => {
  const cleanId = String(identifier || user?.username || user?.mobile || '').trim();
  const cleanPw = String(password || '');
  if (!cleanId || !cleanPw) return getSavedAccounts();

  const existing = await getSavedAccounts();
  const idLower = cleanId.toLowerCase();
  const usernameLower = String(user?.username || '').trim().toLowerCase();

  const entry = {
    identifier: cleanId,
    password: cleanPw,
    fullName: String(user?.fullName || '').trim(),
    username: String(user?.username || '').trim(),
    role: String(user?.role || '').trim(),
    savedAt: new Date().toISOString(),
  };

  const next = [
    entry,
    ...existing.filter((a) => {
      const aId = a.identifier.toLowerCase();
      const aUser = a.username.toLowerCase();
      return aId !== idLower && (!usernameLower || (aUser !== usernameLower && aId !== usernameLower));
    }),
  ].slice(0, MAX_SAVED_ACCOUNTS);

  try {
    await AsyncStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
};

export const removeSavedAccount = async (identifier) => {
  const target = String(identifier || '').trim().toLowerCase();
  const existing = await getSavedAccounts();
  const next = existing.filter((a) => a.identifier.toLowerCase() !== target);
  try {
    if (next.length) {
      await AsyncStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
    } else {
      await AsyncStorage.removeItem(SAVED_ACCOUNTS_KEY);
    }
  } catch {
    /* ignore */
  }
  return next;
};

const hasStoredToken = () => Boolean(storage.get('accessToken'));

export { getStoredUser, clearSession, hasStoredToken };

export default API;
