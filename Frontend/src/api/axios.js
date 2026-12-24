import axios from "axios";
import { clearAppCache, setCacheScope } from "../lib/appCache";

// ---------------------------------------------------------------------------
// Base URL
//
// VITE_API_URL is the backend address, for example https://onecampus-0s7c.onrender.com
// (no trailing slash, no /api/v1). In local development use http://localhost:10000.
// ---------------------------------------------------------------------------

const BASE_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

if (!BASE_URL && import.meta.env.PROD) {
  console.error("[api] VITE_API_URL is empty. Set it in the Vercel project settings and redeploy.");
}

const API = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  timeout: 60000,
});

// ---------------------------------------------------------------------------
// Storage helpers (never throw: storage can be blocked in private mode)
// ---------------------------------------------------------------------------

const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* ignore */
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};

const setSession = ({ user, accessToken } = {}) => {
  if (accessToken) storage.set("accessToken", accessToken);
  if (user) {
    storage.set("user", JSON.stringify(user));
    setCacheScope(user?._id || user?.id);
  }
};

const clearSession = () => {
  storage.remove("user");
  storage.remove("accessToken");
  clearAppCache();
  setCacheScope(null);
};

const getStoredUser = () => {
  const raw = storage.get("user");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed) setCacheScope(parsed?._id || parsed?.id);
    return parsed;
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------------------
// Request interceptor: attach the access token
// ---------------------------------------------------------------------------

API.interceptors.request.use(
  (config) => {
    const token = storage.get("accessToken");
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

// ---------------------------------------------------------------------------
// Session expiry
// ---------------------------------------------------------------------------

let expiring = false;
const expireSession = (reason) => {
  if (expiring) return;
  expiring = true;
  // eslint-disable-next-line no-console
  console.warn("[auth] session ended by a 401:", reason);
  clearSession();
  window.dispatchEvent(new Event("auth:session-expired"));
  setTimeout(() => {
    expiring = false;
  }, 1000);
};

const AUTH_PATHS = ["/login", "/register", "/logout"];

API.interceptors.response.use(
  (response) => response,
  (error) => {
    const originalRequest = error.config;

    if (!originalRequest || error.response?.status !== 401) {
      return Promise.reject(error);
    }

    if (!storage.get("user")) return Promise.reject(error);

    const url = originalRequest.url || "";
    if (AUTH_PATHS.some((p) => url.includes(p))) return Promise.reject(error);

    expireSession(`${(originalRequest.method || "get").toUpperCase()} ${url} -> ${error.response?.data?.message || "no message"}`);
    return Promise.reject(error);
  }
);

// ---------------------------------------------------------------------------
// Auth endpoints (backend: /api/v1/users)
// ---------------------------------------------------------------------------

const AUTH_BASE = "/api/v1/users";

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
  if (accessToken) storage.set("accessToken", accessToken);
  return res.data.data;
};

// ---------------------------------------------------------------------------
// Saved accounts on device for Quick-Fill Login (identifier & display info only)
// ---------------------------------------------------------------------------

const SAVED_ACCOUNTS_KEY = "savedLoginAccounts";
const MAX_SAVED_ACCOUNTS = 5;

const normalizeSavedAccount = (item) => {
  if (!item || typeof item !== "object") return null;
  const identifier = String(item.identifier || "").trim();
  if (!identifier) return null;
  return {
    identifier,
    fullName: String(item.fullName || "").trim(),
    username: String(item.username || "").trim(),
    role: String(item.role || "").trim(),
    savedAt: item.savedAt || new Date().toISOString(),
  };
};

export const getSavedAccounts = async () => {
  try {
    const raw = storage.get(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const hadLegacyPassword = parsed.some((item) => item && typeof item === "object" && "password" in item);
    const clean = parsed.map(normalizeSavedAccount).filter(Boolean).slice(0, MAX_SAVED_ACCOUNTS);
    if (hadLegacyPassword) {
      if (clean.length) storage.set(SAVED_ACCOUNTS_KEY, JSON.stringify(clean));
      else storage.remove(SAVED_ACCOUNTS_KEY);
    }
    return clean;
  } catch {
    return [];
  }
};

export const saveLoginAccount = async ({ identifier, user } = {}) => {
  const cleanId = String(identifier || user?.username || user?.mobile || "").trim();
  if (!cleanId) return getSavedAccounts();

  const existing = await getSavedAccounts();
  const idLower = cleanId.toLowerCase();
  const usernameLower = String(user?.username || "").trim().toLowerCase();

  const entry = {
    identifier: cleanId,
    fullName: String(user?.fullName || "").trim(),
    username: String(user?.username || "").trim(),
    role: String(user?.role || "").trim(),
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

  storage.set(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  return next;
};

export const removeSavedAccount = async (identifier) => {
  const target = String(identifier || "").trim().toLowerCase();
  const existing = await getSavedAccounts();
  const next = existing.filter((a) => a.identifier.toLowerCase() !== target);
  if (next.length) {
    storage.set(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  } else {
    storage.remove(SAVED_ACCOUNTS_KEY);
  }
  return next;
};

const hasStoredToken = () => Boolean(storage.get("accessToken"));

export { getStoredUser, clearSession, hasStoredToken };

export default API;
