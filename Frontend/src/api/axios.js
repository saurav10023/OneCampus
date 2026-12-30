import axios from "axios";
import { clearAppCache, setCacheScope } from "../lib/appCache";
import { beginSyncActivity } from "../lib/syncActivity";
import { isBackendWarm, markBackendReady } from "./warmup";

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

const SESSION_MAX_IDLE_MS = 365 * 24 * 60 * 60 * 1000;
const LAST_ACTIVE_KEY = "sessionLastActiveAt";
const SESSION_EXPIRED_KEY = "sessionExpiredNotice";
let lastTouchMs = 0;

const decodeJwtExpMs = (token) => {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : "";
    const json = JSON.parse(atob(b64 + pad));
    return typeof json?.exp === "number" ? json.exp * 1000 : null;
  } catch {
    return null;
  }
};

const touchSessionActivity = (force = false) => {
  const now = Date.now();
  if (!force && now - lastTouchMs < 60_000) return;
  lastTouchMs = now;
  storage.set(LAST_ACTIVE_KEY, String(now));
};

const isStoredSessionExpired = () => {
  const token = storage.get("accessToken");
  if (!token) return false;
  const now = Date.now();
  const expMs = decodeJwtExpMs(token);
  if (expMs !== null && now >= expMs) return true;
  const rawLast = storage.get(LAST_ACTIVE_KEY);
  const lastMs = rawLast ? Number(rawLast) : NaN;
  if (Number.isFinite(lastMs) && now - lastMs >= SESSION_MAX_IDLE_MS) return true;
  return false;
};

const setSession = ({ user, accessToken } = {}) => {
  if (accessToken) storage.set("accessToken", accessToken);
  if (user) {
    storage.set("user", JSON.stringify(user));
    setCacheScope(user?._id || user?.id);
  }
  if (accessToken || user) {
    storage.remove(SESSION_EXPIRED_KEY);
    touchSessionActivity(true);
  }
};

const clearSession = () => {
  storage.remove("user");
  storage.remove("accessToken");
  storage.remove(LAST_ACTIVE_KEY);
  lastTouchMs = 0;
  clearAppCache();
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith("offlineQueue:v1:")) localStorage.removeItem(k);
    }
  } catch {
    /* ignore */
  }
  setCacheScope(null);
};

export const hasSessionExpiredNotice = () => storage.get(SESSION_EXPIRED_KEY) === "1";
export const clearSessionExpiredNotice = () => storage.remove(SESSION_EXPIRED_KEY);

const getStoredUser = () => {
  const raw = storage.get("user");
  if (!raw) return null;
  if (isStoredSessionExpired()) {
    clearSession();
    storage.set(SESSION_EXPIRED_KEY, "1");
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed) {
      setCacheScope(parsed?._id || parsed?.id);
      touchSessionActivity();
    }
    return parsed;
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------------------
// Request interceptor: attach token + idempotency key for safe mutation retries
// ---------------------------------------------------------------------------

const MUTATING_METHODS = new Set(["post", "put", "patch", "delete"]);
const INTENT_KEY_TTL_MS = 30 * 1000;
const recentIntentKeys = new Map();

const genIdempotencyKey = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 6)}`;

const isFormDataPayload = (data) => typeof FormData !== "undefined" && data instanceof FormData;

const buildIntentSignature = (config) => {
  const method = String(config.method || "get").toLowerCase();
  const url = String(config.url || "");
  let bodyStr = "";
  if (config.data !== undefined && config.data !== null && !isFormDataPayload(config.data)) {
    try {
      bodyStr = typeof config.data === "string" ? config.data : JSON.stringify(config.data);
    } catch {
      bodyStr = "";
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
  if (!error || error.code === "ERR_CANCELED") return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  const status = error.response?.status;
  return (
    error.code === "ECONNABORTED" ||
    error.code === "ERR_NETWORK" ||
    !error.response ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
};

API.interceptors.request.use(
  (config) => {
    const token = storage.get("accessToken");
    if (token) config.headers.Authorization = `Bearer ${token}`;

    const isGet = !config.method || config.method.toLowerCase() === "get";
    const isHealth = String(config.url || "").includes("/health");
    const browserOffline = typeof navigator !== "undefined" && navigator.onLine === false;

    if (isGet && !isHealth && browserOffline) {
      const err = new Error("Network offline");
      err.config = config;
      err.isOfflineShortCircuit = true;
      return Promise.reject(err);
    }

    if (!isHealth && (!config.timeout || config.timeout === 60000) && isBackendWarm()) {
      config.timeout = isGet ? 8000 : 20000;
    }

    const methodLower = String(config.method || "get").toLowerCase();
    const urlStr = String(config.url || "");
    if (
      MUTATING_METHODS.has(methodLower) &&
      !isFormDataPayload(config.data) &&
      !urlStr.includes("/logout")
    ) {
      config.headers = config.headers || {};
      if (!config.headers["Idempotency-Key"]) {
        const { key, sig } = getOrCreateIntentKey(config);
        config.headers["Idempotency-Key"] = key;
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
// Session expiry
// ---------------------------------------------------------------------------

let expiring = false;
const expireSession = (reason) => {
  if (expiring) return;
  expiring = true;
  // eslint-disable-next-line no-console
  console.warn("[auth] session ended by a 401:", reason);
  clearSession();
  storage.set(SESSION_EXPIRED_KEY, "1");
  window.dispatchEvent(new Event("auth:session-expired"));
  setTimeout(() => {
    expiring = false;
  }, 1000);
};

const AUTH_PATHS = ["/login", "/register", "/logout"];

API.interceptors.response.use(
  (response) => {
    response.config?._endSync?.();
    if (response.config?._intentSig) {
      recentIntentKeys.delete(response.config._intentSig);
    }
    markBackendReady();
    if (storage.get("user")) {
      const refreshedToken = response.headers?.["x-refreshed-token"];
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
    if (status && status !== 502 && status !== 503 && status !== 504) {
      markBackendReady();
    }

    const originalRequest = error.config;

    if (
      originalRequest &&
      !originalRequest._idempotentRetried &&
      !originalRequest._skipIdempotentRetry &&
      MUTATING_METHODS.has(String(originalRequest.method || "").toLowerCase()) &&
      originalRequest.headers?.["Idempotency-Key"] &&
      isRecoverableMutationError(error)
    ) {
      originalRequest._idempotentRetried = true;
      await new Promise((r) => setTimeout(r, 1200));
      return API.request(originalRequest);
    }

    if (!originalRequest || status !== 401) {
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

const isColdBootTransientError = (err) => {
  if (!err || err.code === "ERR_CANCELED" || err.code === "ECONNABORTED") return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  const status = err.response?.status;
  return !err.response || status === 502 || status === 503 || status === 504;
};

const postAuthWithWarmRetry = async (path, payload) => {
  const startedAt = Date.now();
  try {
    return await API.post(path, payload);
  } catch (err) {
    // Retry once if Render's proxy returned a transient boot error within 35s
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
  clearSession();
  setSession({ user, accessToken });
  return { user, accountRestored: Boolean(accountRestored) };
};

export const registerUser = async (payload) => {
  const res = await postAuthWithWarmRetry(`${AUTH_BASE}/register`, payload);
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
