import { useEffect, useState, useSyncExternalStore } from 'react';
import { ENV } from '@/config/env';

const BASE_URL = (
  ENV.RENDER_API_URL ||
  ENV.API_URL ||
  'https://onecampus-0s7c.onrender.com'
).replace(/\/+$/, '');

// Treat the backend as warm for 3 minutes after any successful /health or API response.
const WARM_TTL_MS = 3 * 60 * 1000;
const HEALTH_TIMEOUT_MS = 35 * 1000;
const RETRY_DELAY_MS = 1200;
const READY_BANNER_MS = 3500;

let state = {
  status: 'idle', // 'idle' | 'warming' | 'ready' | 'unreachable'
  startedAt: 0,
  readyAt: 0,
  showReadyBanner: false,
};

let inflight = null;
let readyBannerTimer = null;
const listeners = new Set();

const emit = () => {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* ignore subscriber errors */
    }
  }
};

const setState = (patch) => {
  state = { ...state, ...patch };
  emit();
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const getSnapshot = () => state;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const pingHealthOnce = async () => {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer = null;
  try {
    const fetchPromise = fetch(`${BASE_URL}/health`, {
      method: 'GET',
      cache: 'no-store',
      ...(controller ? { signal: controller.signal } : {}),
    });
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        if (controller) controller.abort();
        reject(new Error('Warmup timeout'));
      }, HEALTH_TIMEOUT_MS);
    });
    const res = await Promise.race([fetchPromise, timeoutPromise]);
    if (res.ok) return { ok: true, retryable: false };
    return {
      ok: false,
      retryable: res.status === 502 || res.status === 503 || res.status === 504,
    };
  } catch {
    return { ok: false, retryable: true };
  } finally {
    if (timer) clearTimeout(timer);
  }
};

export const isBackendWarm = () =>
  state.status === 'ready' && Date.now() - state.readyAt < WARM_TTL_MS;

export const markBackendReady = () => {
  const now = Date.now();
  const hadSlowWake =
    state.status === 'warming' && state.startedAt > 0 && now - state.startedAt >= 2000;
  if (state.status === 'ready' && now - state.readyAt < 5000) return;

  if (hadSlowWake) {
    if (readyBannerTimer) clearTimeout(readyBannerTimer);
    readyBannerTimer = setTimeout(() => {
      readyBannerTimer = null;
      setState({ showReadyBanner: false });
    }, READY_BANNER_MS);
  }

  setState({
    status: 'ready',
    readyAt: now,
    showReadyBanner: hadSlowWake || state.showReadyBanner,
  });
};

export const warmBackend = ({ force = false } = {}) => {
  if (process.env.JEST_WORKER_ID || !BASE_URL) return Promise.resolve('idle');
  if (!force && isBackendWarm()) return Promise.resolve('ready');
  if (inflight) return inflight;

  const startedAt = Date.now();
  setState({ status: 'warming', startedAt, showReadyBanner: false });

  inflight = (async () => {
    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (isBackendWarm()) return 'ready';
        const result = await pingHealthOnce();
        if (result.ok || isBackendWarm()) {
          markBackendReady();
          return 'ready';
        }
        if (!result.retryable || attempt === 1) break;
        await sleep(RETRY_DELAY_MS);
      }
      if (!isBackendWarm()) {
        setState({ status: 'unreachable' });
      }
      return state.status;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
};

export const useBackendWarmup = ({ autoWarm = false, trackElapsed = false } = {}) => {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (autoWarm) {
      warmBackend();
    }
  }, [autoWarm]);

  useEffect(() => {
    if (!trackElapsed || snap.status !== 'warming' || !snap.startedAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [trackElapsed, snap.status, snap.startedAt]);

  const elapsedSec =
    trackElapsed && snap.status === 'warming' && snap.startedAt
      ? Math.max(0, Math.floor((now - snap.startedAt) / 1000))
      : 0;

  return {
    status: snap.status,
    isWarm: snap.status === 'ready',
    isWarming: snap.status === 'warming',
    showReadyBanner: snap.showReadyBanner,
    elapsedSec,
    warmBackend,
  };
};
