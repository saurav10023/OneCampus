import axios from 'axios';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ENV } from '@/config/env';
import { clearAppCache, setCacheScope } from '@/lib/appCache';

// ---------------------------------------------------------------------------
// Base URL (configured via .env)
// ---------------------------------------------------------------------------

export const DEFAULT_BASE_URL =
  ENV.API_URL ||
  (__DEV__
    ? Platform.OS === 'android'
      ? ENV.ANDROID_EMULATOR_API_URL
      : ENV.LOCAL_API_URL
    : ENV.RENDER_API_URL);

export const API_URL_PRESETS = [
  ENV.RENDER_API_URL && { key: 'prod', label: 'Render (.env)', url: ENV.RENDER_API_URL },
  ENV.LOCAL_API_URL && { key: 'usb', label: 'USB / ADB (localhost)', url: ENV.LOCAL_API_URL },
  ENV.ANDROID_EMULATOR_API_URL && {
    key: 'emulator',
    label: 'Emulator (10.0.2.2)',
    url: ENV.ANDROID_EMULATOR_API_URL,
  },
].filter(Boolean);

export let BASE_URL = DEFAULT_BASE_URL;

const API = axios.create({
  baseURL: BASE_URL,
  timeout: 60000, // a Render free-tier cold start can take close to a minute
});

const normBaseUrl = (u) => String(u || '').trim().replace(/\/+$/, '');

export const getApiBaseUrl = () => API.defaults.baseURL || BASE_URL;

export const setApiBaseUrl = async (nextUrl) => {
  const clean = normBaseUrl(nextUrl) || DEFAULT_BASE_URL;
  BASE_URL = clean;
  API.defaults.baseURL = clean;
  try {
    if (clean === DEFAULT_BASE_URL) {
      await AsyncStorage.removeItem('apiBaseUrl');
    } else {
      await AsyncStorage.setItem('apiBaseUrl', clean);
    }
  } catch {
    /* ignore */
  }
  return clean;
};

// ---------------------------------------------------------------------------
// Storage helpers (in-memory mirror + AsyncStorage persistence)
// ---------------------------------------------------------------------------

const memCache = {
  user: null,
  accessToken: null,
};

let hydrated = false;
let hydratePromise = null;

export const hydrateSession = async () => {
  if (hydrated) return memCache;
  if (!hydratePromise) {
    hydratePromise = (async () => {
      try {
        const [storedUser, storedToken, storedBaseUrl] = await Promise.all([
          AsyncStorage.getItem('user'),
          AsyncStorage.getItem('accessToken'),
          AsyncStorage.getItem('apiBaseUrl'),
        ]);
        memCache.user = storedUser || null;
        memCache.accessToken = storedToken || null;
        if (storedUser) {
          try {
            const parsedUser = JSON.parse(storedUser);
            setCacheScope(parsedUser?._id || parsedUser?.id);
          } catch {
            /* ignore */
          }
        }
        if (storedBaseUrl) {
          const clean = normBaseUrl(storedBaseUrl);
          if (clean) {
            BASE_URL = clean;
            API.defaults.baseURL = clean;
          }
        }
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
    return memCache[key] ?? null;
  },
  set(key, value) {
    memCache[key] = value;
    AsyncStorage.setItem(key, value).catch(() => {});
  },
  remove(key) {
    memCache[key] = null;
    AsyncStorage.removeItem(key).catch(() => {});
  },
};

const setSession = ({ user, accessToken } = {}) => {
  if (user) {
    setCacheScope(user?._id || user?.id);
    storage.set('user', JSON.stringify(user));
  }
  if (accessToken) storage.set('accessToken', accessToken);
};

const clearSession = () => {
  storage.remove('user');
  storage.remove('accessToken');
  clearAppCache();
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

export const onSessionExpired = (cb) => {
  expiredListeners.add(cb);
  return () => expiredListeners.delete(cb);
};

// ---------------------------------------------------------------------------
// Request interceptor: attach the access token
// ---------------------------------------------------------------------------

API.interceptors.request.use(
  async (config) => {
    if (!hydrated) await hydrateSession();
    const token = storage.get('accessToken');
    if (token) config.headers.Authorization = `Bearer ${token}`;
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
  (response) => response,
  (error) => {
    const originalRequest = error.config;

    if (!originalRequest || error.response?.status !== 401) {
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

export const loginUser = async (credentials) => {
  const res = await API.post(`${AUTH_BASE}/login`, credentials);
  const { user, accessToken, accountRestored } = res.data.data;
  clearSession();
  setSession({ user, accessToken });
  return { user, accountRestored: Boolean(accountRestored) };
};

export const registerUser = async (payload) => {
  const res = await API.post(`${AUTH_BASE}/register`, payload);
  return res.data.data;
};

export const logoutUser = async () => {
  try {
    await API.post(`${AUTH_BASE}/logout`);
  } finally {
    clearSession();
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

export { getStoredUser, clearSession };

export default API;
