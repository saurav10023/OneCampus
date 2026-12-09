import axios from 'axios';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ---------------------------------------------------------------------------
// Base URL
//
// In local development:
//   Android emulator -> http://10.0.2.2:8888
//   iOS simulator    -> http://localhost:8888
// For a physical device on the same Wi-Fi, replace with your machine LAN IP
// (e.g. http://192.168.1.10:8888) or your production Render URL
// (https://onecampus-0s7c.onrender.com).
// ---------------------------------------------------------------------------

export const BASE_URL = __DEV__
  ? Platform.OS === 'android'
    ? 'http://10.0.2.2:8888'
    : 'http://localhost:8888'
  : 'https://onecampus-0s7c.onrender.com';

const API = axios.create({
  baseURL: BASE_URL,
  timeout: 60000, // a Render free-tier cold start can take close to a minute
});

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
        const [storedUser, storedToken] = await Promise.all([
          AsyncStorage.getItem('user'),
          AsyncStorage.getItem('accessToken'),
        ]);
        memCache.user = storedUser || null;
        memCache.accessToken = storedToken || null;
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
  if (user) storage.set('user', JSON.stringify(user));
  if (accessToken) storage.set('accessToken', accessToken);
};

const clearSession = () => {
  storage.remove('user');
  storage.remove('accessToken');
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

export { getStoredUser, clearSession };

export default API;
