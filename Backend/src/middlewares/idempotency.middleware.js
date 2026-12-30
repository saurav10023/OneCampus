import crypto from 'crypto';

const TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ENTRIES = 2000;
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Map<cacheKey, { state: 'in_flight' | 'done', promise?, resolve?, statusCode?, body?, expiresAt }>
const store = new Map();

const pruneExpired = (now = Date.now()) => {
  for (const [k, entry] of store.entries()) {
    if (entry.expiresAt <= now && entry.state !== 'in_flight') {
      store.delete(k);
    }
  }
  while (store.size > MAX_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
  }
};

const getAuthScope = (req) => {
  const auth = req.headers.authorization || req.cookies?.accessToken || '';
  if (auth) {
    return crypto.createHash('sha256').update(String(auth)).digest('hex').slice(0, 16);
  }
  return req.ip || 'anon';
};

/**
 * Idempotency middleware for mutating `/api/v1` requests that carry an `Idempotency-Key` header.
 * - Requests without `Idempotency-Key` (or GET/HEAD/OPTIONS) pass through untouched.
 * - Duplicate in-flight requests coalesce onto the running request's response.
 * - Completed 2xx/4xx JSON responses are replayed without re-executing the controller.
 * - 5xx or aborted requests are cleared so the client can safely retry.
 */
const idempotencyMiddleware = async (req, res, next) => {
  if (!MUTATING_METHODS.has(req.method)) return next();

  const rawKey = req.headers['idempotency-key'];
  const key = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!key || key.length < 6 || key.length > 128) return next();

  // Skip multipart uploads
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (contentType.includes('multipart/form-data')) return next();

  const cacheKey = `${getAuthScope(req)}:${req.method}:${req.originalUrl}:${key}`;
  const now = Date.now();
  const existing = store.get(cacheKey);

  if (existing) {
    if (existing.state === 'in_flight' && existing.promise) {
      const outcome = await existing.promise;
      if (outcome && outcome.statusCode < 500 && !res.headersSent) {
        res.set('X-Idempotent-Replay', 'true');
        return res.status(outcome.statusCode).json(outcome.body);
      }
      // If the first request failed with 5xx or aborted, fall through to execute fresh
    } else if (existing.state === 'done' && existing.expiresAt > now) {
      res.set('X-Idempotent-Replay', 'true');
      return res.status(existing.statusCode).json(existing.body);
    } else {
      store.delete(cacheKey);
    }
  }

  if (store.size >= MAX_ENTRIES) pruneExpired(now);

  let resolveInFlight;
  const inFlightPromise = new Promise((resolve) => {
    resolveInFlight = resolve;
  });

  store.set(cacheKey, {
    state: 'in_flight',
    promise: inFlightPromise,
    expiresAt: now + TTL_MS,
  });

  let settled = false;
  const origJson = res.json.bind(res);

  res.json = (body) => {
    const statusCode = res.statusCode || 200;
    if (!settled) {
      settled = true;
      if (statusCode < 500) {
        store.set(cacheKey, {
          state: 'done',
          statusCode,
          body,
          expiresAt: Date.now() + TTL_MS,
        });
      } else {
        store.delete(cacheKey);
      }
      resolveInFlight({ statusCode, body });
    }
    return origJson(body);
  };

  res.on('close', () => {
    if (!settled) {
      settled = true;
      store.delete(cacheKey);
      resolveInFlight(null);
    }
  });

  return next();
};

export default idempotencyMiddleware;
