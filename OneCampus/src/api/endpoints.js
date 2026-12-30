import API from './axios';
import { dedupeInflight, getCached, getFreshCached, hydrateCached, hydratePersistedValue, invalidateCachePrefix, setCached } from '@/lib/appCache';
import {
  enqueueOfflineMutation,
  getOutboxItems,
  isNetworkOfflineError,
} from '@/lib/offlineQueue';
import {
  getBaseSnapshot,
  hydrateBaseSnapshot,
  projectSetupState,
  recordOccurrencesInBase,
  updateBaseSnapshot,
} from '@/lib/offlineEngine';
import { addDays, todayInZone } from '@/lib/dates';

const V1 = '/api/v1';
const S = (setupId) => `${V1}/setup/${setupId}`;
const USER_BASE = `${V1}/users`;

const makeTempId = (prefix) => `temp:${prefix}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;

const projectFor = async (setupId, opts = {}) => {
  const base = (await hydrateBaseSnapshot(setupId)) || getBaseSnapshot(setupId);
  if (!base && !opts.allowEmpty) return null;
  return projectSetupState(setupId, base, getOutboxItems(setupId), opts);
};

const occListFromRes = (res) => {
  if (Array.isArray(res)) return res;
  for (const x of [res, res?.data, res?.data?.data]) {
    if (Array.isArray(x?.occurrences)) return x.occurrences;
  }
  return [];
};

const occDateIso = (o) => String(o?.date ?? o?.occurrenceDate ?? o?.day ?? '').slice(0, 10);

const recordRangeInBase = (setupId, res, from, to) => {
  const grouped = {};
  if (from && to) {
    let cur = from;
    let guard = 0;
    while (cur <= to && guard < 400) {
      guard += 1;
      grouped[cur] = [];
      cur = addDays(cur, 1);
    }
  }
  for (const o of occListFromRes(res)) {
    const d = occDateIso(o);
    if (!d) continue;
    if (!grouped[d]) grouped[d] = [];
    grouped[d].push(o);
  }
  recordOccurrencesInBase(setupId, grouped);
};

const prefetchedAt = new Map();
export const prefetchSetupOfflinePack = async (setup) => {
  if (process.env.JEST_WORKER_ID || !setup?._id || setup.status === 'archived') return;
  const id = setup._id;
  const last = prefetchedAt.get(id) || 0;
  if (Date.now() - last < 5 * 60 * 1000) return;
  prefetchedAt.set(id, Date.now());
  try {
    updateBaseSnapshot(id, { setup });
    const today = todayInZone(setup.timezone);
    const from = addDays(today, -7);
    const to = addDays(today, 21);
    await Promise.allSettled([
      API.get(`${S(id)}/subjects`, { params: { limit: 100, sort: 'name' } }).then((r) => {
        const list = asList(r?.data?.data, 'subjects');
        if (list.length || r?.data?.data?.subjects) updateBaseSnapshot(id, { subjects: list });
      }),
      API.get(`${S(id)}/rules`).then((r) => {
        const list = asList(r?.data?.data, 'rules');
        updateBaseSnapshot(id, { rules: list });
      }),
      API.get(`${S(id)}/calendar-events`).then((r) => {
        const list = asList(r?.data?.data, 'events');
        updateBaseSnapshot(id, { events: list });
      }),
      API.get(`${S(id)}/extra-classes`).then((r) => {
        const list = asList(r?.data?.data, 'adjustments', 'extraClasses');
        updateBaseSnapshot(id, { extras: list });
      }),
      API.get(`${S(id)}/occurrences`, { params: { from, to } }).then((r) => {
        recordRangeInBase(id, r?.data?.data, from, to);
      }),
    ]);
  } catch {
    /* background warm only */
  }
};

const unwrap = (res) => res.data.data;

export const asList = (d, ...keys) => {
  if (Array.isArray(d)) return d;
  for (const k of [...keys, 'items', 'results', 'docs']) {
    if (Array.isArray(d?.[k])) return d[k];
  }
  return [];
};

export const pick = (d, key) => d?.[key] ?? d;

export const toDateInput = (d) => (d ? String(d).slice(0, 10) : '');

export const errMsg = (e, fallback = 'Something went wrong') => {
  const d = e?.response?.data;
  if (!d || typeof d === 'string') {
    const status = e?.response?.status;
    if (status === 502 || status === 503 || status === 504) {
      return 'The server is still waking up. Please try again in a few seconds.';
    }
    if (e?.code === 'ECONNABORTED') {
      return 'The server took too long to respond while waking up. Please try again.';
    }
    if (e?.message === 'Network Error' && !e?.response) {
      return 'Could not reach the server. Check your connection or try again in a moment.';
    }
    return e?.message || fallback;
  }
  const extra = Array.isArray(d.errors) && d.errors.length ? ` (${d.errors.join(', ')})` : '';
  return `${d.message || fallback}${extra}`;
};

export const errDetails = (e, fallback = 'Something went wrong') => {
  const cfg = e?.config || {};
  const base = String(cfg.baseURL || '').replace(/\/+$/, '');
  const path = String(cfg.url || '');
  const url = path.startsWith('http') ? path : `${base}${path}` || '(unknown URL)';
  const method = String(cfg.method || 'GET').toUpperCase();
  const status = e?.response?.status
    ? `${e.response.status}${e.response.statusText ? ` ${e.response.statusText}` : ''}`
    : 'No HTTP response';
  const nativeRaw =
    typeof e?.request?._response === 'string' && e.request._response.trim()
      ? e.request._response.trim()
      : '';
  const body =
    e?.response?.data !== undefined
      ? typeof e.response.data === 'string'
        ? e.response.data
        : JSON.stringify(e.response.data)
      : '';

  return {
    message: errMsg(e, fallback),
    code: e?.code || e?.name || 'ERROR',
    status,
    request: `${method} ${url}`,
    raw: body || nativeRaw || e?.message || fallback,
  };
};

// ---------------------------------------------------------------------------
// Setups  (/setup)
// ---------------------------------------------------------------------------

export const getCachedActiveSetup = (maxAgeMs = 120000, { freshOnly = false } = {}) =>
  (freshOnly ? getFreshCached('activeSetup', maxAgeMs) : getCached('activeSetup', maxAgeMs)?.value) || null;
export const hydrateActiveSetup = async (maxAgeMs = 1000 * 60 * 60 * 12) =>
  (await hydrateCached('activeSetup', maxAgeMs))?.value || null;

export const invalidateSetupData = (id) => {
  if (id) invalidateCachePrefix(`setup:${id}:`);
  invalidateCachePrefix('home:');
};

export const invalidateSetupCache = (id) => {
  invalidateCachePrefix('activeSetup');
  invalidateCachePrefix('setups:list');
  invalidateSetupData(id);
};

export const getCachedSetupsList = (status = '', maxAgeMs = 300000, { freshOnly = false } = {}) =>
  (freshOnly
    ? getFreshCached(`setups:list:${status || 'all'}`, maxAgeMs)
    : getCached(`setups:list:${status || 'all'}`, maxAgeMs)?.value) || null;

export const getCachedSetupOverview = (id, includeArchived = false, maxAgeMs = 120000, { freshOnly = false } = {}) =>
  (freshOnly
    ? getFreshCached(`setup:${id}:overview:${Boolean(includeArchived)}`, maxAgeMs)
    : getCached(`setup:${id}:overview:${Boolean(includeArchived)}`, maxAgeMs)?.value) || null;

const applySetupOutboxToList = (list) => {
  const outbox = getOutboxItems();
  if (!outbox.length || !Array.isArray(list)) return list;
  const activatedId = [...outbox].reverse().find((i) => i.kind === 'setup_activate')?.setupId;
  return list.map((s) => {
    const sid = String(s._id);
    const items = outbox.filter((i) => String(i.setupId) === sid);
    if (!items.length && !activatedId) return s;
    let next = { ...s };
    for (const it of items) {
      if (it.kind === 'setup_update') next = { ...next, ...(it.payload || {}) };
      if (it.kind === 'setup_archive') next = { ...next, status: 'archived' };
      if (it.kind === 'setup_activate') next = { ...next, status: 'active' };
    }
    if (activatedId && sid === String(activatedId) && next.status !== 'archived') {
      next.isActive = true;
    }
    return next;
  });
};

export const setupsApi = {
  list: async (status) => {
    const key = `setups:list:${status || 'all'}`;
    return dedupeInflight(`${key}:req`, async () => {
      try {
        const list = asList(unwrap(await API.get(`${V1}/setup`, { params: status ? { status } : {} })), 'setups');
        setCached(key, list, { persist: !status });
        for (const s of list) {
          if (s?._id && s.status !== 'archived') updateBaseSnapshot(s._id, { setup: s });
        }
        return list;
      } catch (e) {
        if (isNetworkOfflineError(e)) {
          const cached = getCached(key)?.value || (await hydratePersistedValue(key)) || getCached('setups:list:all')?.value || (await hydratePersistedValue('setups:list:all'));
          if (Array.isArray(cached)) {
            const projected = applySetupOutboxToList(cached);
            return status ? projected.filter((s) => s.status === status) : projected;
          }
        }
        throw e;
      }
    });
  },
  active: async () => {
    try {
      const setup = pick(unwrap(await API.get(`${V1}/setup/active`)), 'setup');
      if (setup?._id) updateBaseSnapshot(setup._id, { setup });
      return setup;
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        const cached = getCachedActiveSetup() || (await hydrateActiveSetup());
        if (cached?.setup?._id) {
          const proj = await projectFor(cached.setup._id, { allowEmpty: true, fallbackSetup: cached.setup });
          return proj?.setup || cached.setup;
        }
      }
      throw e;
    }
  },
  get: async (id) => {
    try {
      const setup = pick(unwrap(await API.get(S(id))), 'setup');
      if (setup?._id && setup.status !== 'archived') updateBaseSnapshot(id, { setup });
      return setup;
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        const proj = await projectFor(id);
        if (proj?.setup) return proj.setup;
        const list = getCached('setups:list:all')?.value || (await hydratePersistedValue('setups:list:all'));
        const hit = Array.isArray(list) ? list.find((s) => String(s._id) === String(id)) : null;
        if (hit) return applySetupOutboxToList([hit])[0];
      }
      throw e;
    }
  },
  create: async (body) => {
    const res = unwrap(await API.post(`${V1}/setup`, body));
    invalidateSetupCache(res?.archivedSetupId);
    return res;
  },
  update: async (id, body) => {
    try {
      const res = unwrap(await API.patch(S(id), body));
      invalidateSetupCache(id);
      if (res?.setup) updateBaseSnapshot(id, { setup: res.setup });
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'setup_update', setupId: id, payload: body });
      const proj = await projectFor(id, { allowEmpty: true });
      const cachedDetail = getCached(`setup:${id}:detail`)?.value;
      const merged = { ...(proj?.setup || cachedDetail || { _id: id }), ...body, offlinePending: true };
      setCached(`setup:${id}:detail`, merged, { persist: merged.status !== 'archived' });
      const cachedActive = getCachedActiveSetup();
      if (cachedActive?.setup?._id === id) {
        setCached('activeSetup', { ...cachedActive, setup: merged }, { persist: true });
      }
      return { setup: merged, offlineQueued: true };
    }
  },
  archive: async (id) => {
    try {
      const res = unwrap(await API.patch(`${S(id)}/archive`));
      invalidateSetupCache(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'setup_archive', setupId: id, payload: {} });
      const proj = await projectFor(id, { allowEmpty: true });
      return { setup: { ...(proj?.setup || { _id: id }), status: 'archived' }, offlineQueued: true };
    }
  },
  activate: async (id) => {
    try {
      const res = unwrap(await API.patch(`${S(id)}/activate`));
      invalidateSetupCache(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'setup_activate', setupId: id, payload: {} });
      const list = getCached('setups:list:all')?.value || (await hydratePersistedValue('setups:list:all')) || [];
      const found = list.find((s) => String(s._id) === String(id)) || (await projectFor(id))?.setup || { _id: id };
      const activated = { ...found, status: 'active' };
      setCached('activeSetup', { setup: activated, noSetup: false, hasSetups: true, redirectTo: '' }, { persist: true });
      return { setup: activated, offlineQueued: true };
    }
  },
  deleteImpact: async (id) => pick(unwrap(await API.get(`${S(id)}/delete-impact`)), 'impact'),
  remove: async (id, confirmName, alsoUnpublish) => {
    const res = unwrap(
      await API.delete(S(id), {
        data: { confirmName, ...(alsoUnpublish === undefined ? {} : { alsoUnpublish }) },
      })
    );
    invalidateSetupCache(id);
    return res;
  },
};

/**
 * Resolves the user's current active setup, or determines whether they have
 * existing inactive setups (`/setups`) or none yet (`/onboarding/setup`).
 */
export const resolveActiveSetup = async () =>
  dedupeInflight('activeSetup:req', async () => {
    try {
      const setup = await setupsApi.active();
      if (setup && setup._id) {
        const result = { setup, noSetup: false, hasSetups: true, redirectTo: '' };
        setCached('activeSetup', result, { persist: true });
        prefetchSetupOfflinePack(setup);
        return result;
      }
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        const cached = getCachedActiveSetup() || (await hydrateActiveSetup());
        if (cached) {
          if (cached.setup?._id) {
            const proj = await projectFor(cached.setup._id, { allowEmpty: true, fallbackSetup: cached.setup });
            return { ...cached, setup: proj?.setup || cached.setup };
          }
          return cached;
        }
      }
      if (e?.response?.status !== 404) throw e;
    }

    const list = await setupsApi.list();
    const setupsCount = list.length;
    const archivedCount = list.filter((s) => s.status === 'archived').length;
    const activatableCount = setupsCount - archivedCount;
    const hasSetups = setupsCount > 0;
    const result = {
      setup: null,
      noSetup: true,
      hasSetups,
      setupsCount,
      archivedCount,
      activatableCount,
      redirectTo: hasSetups ? '/setups' : '/onboarding/setup',
    };
    setCached('activeSetup', result);
    return result;
  });

// ---------------------------------------------------------------------------
// Official schedule join  (/setup/:id/official)
// ---------------------------------------------------------------------------

const O = (id) => `${S(id)}/official`;
const listSchedules = async (id) => asList(unwrap(await API.get(`${O(id)}/schedules`)), 'schedules');
const previewJoin = async (id, body) => pick(unwrap(await API.post(`${O(id)}/join-preview`, body)), 'preview');

export const officialApi = {
  status: async (id) => unwrap(await API.get(O(id))),
  schedules: listSchedules,
  listJoinable: listSchedules,
  preview: previewJoin,
  previewJoin,
  join: async (id, body) => {
    const res = unwrap(await API.post(`${O(id)}/join`, { confirm: true, ...body }));
    invalidateSetupCache(id);
    return res;
  },
  previewChangeGroups: async (id, body) => pick(unwrap(await API.post(`${O(id)}/change-groups-preview`, body)), 'preview'),
  changeGroups: async (id, body) => {
    const res = unwrap(await API.post(`${O(id)}/change-groups`, { confirm: true, ...body }));
    invalidateSetupCache(id);
    return res;
  },
  leave: async (id, body = {}) => {
    const res = unwrap(await API.post(`${O(id)}/leave`, { confirm: true, ...body }));
    invalidateSetupCache(id);
    return res;
  },
  sync: async (id) => {
    const res = unwrap(await API.post(`${O(id)}/sync`));
    invalidateSetupCache(id);
    return res;
  },
  updates: async (id) => asList(unwrap(await API.get(`${O(id)}/updates`)), 'updates'),
  readAll: async (id) => {
    const res = unwrap(await API.post(`${O(id)}/updates/read-all`));
    invalidateSetupData(id);
    return res;
  },
  read: async (id, updateId) => {
    const res = unwrap(await API.post(`${O(id)}/updates/${updateId}/read`));
    invalidateSetupData(id);
    return res;
  },
  accept: async (id, updateId, body = {}) => {
    const res = unwrap(await API.post(`${O(id)}/updates/${updateId}/accept`, body));
    invalidateSetupCache(id);
    return res;
  },
  dismiss: async (id, updateId) => {
    const res = unwrap(await API.post(`${O(id)}/updates/${updateId}/dismiss`));
    invalidateSetupData(id);
    return res;
  },
  optOuts: async (id) => asList(unwrap(await API.get(`${O(id)}/opt-outs`)), 'optOuts', 'items'),
  restore: async (id, kind, itemId) => {
    const res = unwrap(await API.delete(`${O(id)}/opt-outs/${kind}/${itemId}`));
    invalidateSetupData(id);
    return res;
  },
};

// ---------------------------------------------------------------------------
// Subjects  (/setup/:id/subjects)
// ---------------------------------------------------------------------------

const mergeListByOfflineSubjects = async (id, query, liveSubjects) => {
  if (!query?.isActive) {
    updateBaseSnapshot(id, { subjects: liveSubjects });
  } else {
    const prev = getBaseSnapshot(id)?.subjects;
    if (!Array.isArray(prev) || !prev.length) updateBaseSnapshot(id, { subjects: liveSubjects });
  }
  if (!getOutboxItems(id).length) return liveSubjects;
  const proj = await projectFor(id);
  return proj?.subjects || liveSubjects;
};

export const subjectsApi = {
  list: async (id, query) => {
    try {
      const res = unwrap(await API.get(`${S(id)}/subjects`, { params: query }));
      const subjects = await mergeListByOfflineSubjects(id, query, res?.subjects || []);
      return { ...(res || {}), subjects };
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        const proj = await projectFor(id);
        if (proj) {
          let list = proj.subjects || [];
          if (query?.isActive === true) list = list.filter((s) => s.isActive !== false);
          else if (query?.isActive === false) list = list.filter((s) => s.isActive === false);
          if (query?.sort === 'name') list = [...list].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
          const hasAnySubjects = Boolean(proj.cached?.subjects || proj.subjects?.length);
          return { subjects: list, offline: true, uncached: !hasAnySubjects };
        }
      }
      throw e;
    }
  },
  create: async (id, body) => {
    try {
      const res = unwrap(await API.post(`${S(id)}/subjects`, body));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      const tempId = makeTempId('subj');
      enqueueOfflineMutation({ kind: 'subject_create', setupId: id, payload: body, tempId });
      const created = { _id: tempId, id: tempId, isActive: true, ...body, offlinePending: true };
      return { subject: created, offlineQueued: true };
    }
  },
  update: async (id, subjectId, body) => {
    try {
      const res = unwrap(await API.patch(`${S(id)}/subjects/${subjectId}`, body));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'subject_update', setupId: id, payload: { subjectId, body } });
      return { subject: { _id: subjectId, id: subjectId, ...body, offlinePending: true }, offlineQueued: true };
    }
  },
  archive: async (id, subjectId) => {
    try {
      const res = unwrap(await API.patch(`${S(id)}/subjects/${subjectId}/archive`));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'subject_archive', setupId: id, payload: { subjectId } });
      return { ok: true, offlineQueued: true };
    }
  },
  restore: async (id, subjectId) => {
    try {
      const res = unwrap(await API.patch(`${S(id)}/subjects/${subjectId}/restore`));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'subject_restore', setupId: id, payload: { subjectId } });
      return { ok: true, offlineQueued: true };
    }
  },
  deleteImpact: async (id, subjectId) => {
    try {
      return pick(unwrap(await API.get(`${S(id)}/subjects/${subjectId}/delete-impact`)), 'impact');
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      const proj = await projectFor(id);
      const classes = proj
        ? Object.values(proj.daysByDate || {}).flat().filter((c) => String(c.subjectId?._id ?? c.subjectId) === String(subjectId)).length
        : 0;
      return { classes };
    }
  },
  remove: async (id, subjectId, confirmName) => {
    try {
      const res = unwrap(await API.delete(`${S(id)}/subjects/${subjectId}`, { data: { confirmName } }));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'subject_delete', setupId: id, payload: { subjectId, confirmName } });
      return { ok: true, offlineQueued: true };
    }
  },
};

// ---------------------------------------------------------------------------
// Weekly rules  (/setup/:id/rules)
// ---------------------------------------------------------------------------

export const rulesApi = {
  list: async (id, query) => {
    try {
      const list = asList(unwrap(await API.get(`${S(id)}/rules`, { params: query })), 'rules');
      updateBaseSnapshot(id, { rules: list });
      if (!getOutboxItems(id).length) return list;
      const proj = await projectFor(id);
      return proj?.rules || list;
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        const proj = await projectFor(id);
        if (proj) {
          const list = proj.rules || [];
          if (!proj.cached?.rules && !list.length) {
            return Object.assign([], { _offline: true, _offlineUncached: true });
          }
          return list;
        }
      }
      throw e;
    }
  },
  create: async (id, body) => {
    try {
      const res = unwrap(await API.post(`${S(id)}/rules`, body));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      const tempId = makeTempId('rule');
      enqueueOfflineMutation({ kind: 'rule_create', setupId: id, payload: body, tempId });
      return { rule: { _id: tempId, id: tempId, isActive: true, ...body, offlinePending: true }, offlineQueued: true };
    }
  },
  update: async (id, ruleId, body) => {
    try {
      const res = unwrap(await API.patch(`${S(id)}/rules/${ruleId}`, body));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'rule_update', setupId: id, payload: { ruleId, body } });
      return { rule: { _id: ruleId, id: ruleId, ...body, offlinePending: true }, offlineQueued: true };
    }
  },
  deleteImpact: async (id, ruleId) => {
    try {
      return pick(unwrap(await API.get(`${S(id)}/rules/${ruleId}/delete-impact`)), 'impact');
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      const proj = await projectFor(id);
      const matching = proj
        ? Object.values(proj.daysByDate || {}).flat().filter((c) => String(c.recurringRuleId || c.ruleId) === String(ruleId))
        : [];
      const recordedClasses = matching.filter((c) => c.status && c.status !== 'pending' && c.status !== 'cancelled').length;
      return { classes: matching.length, recordedClasses };
    }
  },
  remove: async (id, ruleId, confirm = false) => {
    try {
      const res = unwrap(await API.delete(`${S(id)}/rules/${ruleId}`, { data: { confirm } }));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'rule_delete', setupId: id, payload: { ruleId, confirm } });
      return { ok: true, offlineQueued: true };
    }
  },
};

// ---------------------------------------------------------------------------
// Occurrences + attendance marking  (/setup/:id/occurrences)
// ---------------------------------------------------------------------------

const weekBounds = (dateIso, weekStart = 1) => {
  const base = new Date(`${dateIso}T00:00:00Z`);
  const diff = (base.getUTCDay() - weekStart + 7) % 7;
  const wStart = addDays(dateIso, -diff);
  const wEnd = addDays(wStart, 6);
  return { wStart, wEnd };
};

export const occurrencesApi = {
  today: async (id, date) => {
    try {
      const res = unwrap(await API.get(`${S(id)}/occurrences/today`, { params: date ? { date } : {} }));
      if (res?.date) recordOccurrencesInBase(id, [res]);
      if (!getOutboxItems(id).length) return res;
      const targetDate = res?.date || date || todayInZone();
      const proj = await projectFor(id, { from: targetDate, to: targetDate });
      return proj ? { ...res, classes: proj.daysByDate[targetDate] || res?.classes || [] } : res;
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        const proj = await projectFor(id);
        if (proj) {
          const hasSchedule = Boolean(
            proj.cached?.rules ||
              proj.cached?.days ||
              proj.rules?.length ||
              Object.values(proj.daysByDate || {}).some((l) => l?.length)
          );
          if (!hasSchedule) throw e;
          const tz = proj.setup?.timezone;
          const today = todayInZone(tz);
          const targetDate = date || today;
          const ranged = await projectFor(id, { from: targetDate, to: targetDate });
          return {
            date: targetDate,
            isToday: targetDate === today,
            classes: ranged?.daysByDate?.[targetDate] || [],
            offline: true,
          };
        }
      }
      throw e;
    }
  },
  week: async (id, date, weekStart = 1) => {
    try {
      const res = unwrap(await API.get(`${S(id)}/occurrences/week`, { params: { ...(date ? { date } : {}), weekStart } }));
      if (Array.isArray(res?.days)) recordOccurrencesInBase(id, res.days);
      if (!getOutboxItems(id).length || !res?.weekStart || !res?.weekEnd) return res;
      const proj = await projectFor(id, { from: res.weekStart, to: res.weekEnd });
      if (!proj) return res;
      return {
        ...res,
        days: (res.days || []).map((d) => ({ ...d, classes: proj.daysByDate[d.date] || d.classes || [] })),
      };
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        const baseProj = await projectFor(id);
        if (baseProj) {
          const hasSchedule = Boolean(
            baseProj.cached?.rules ||
              baseProj.cached?.days ||
              baseProj.rules?.length ||
              Object.values(baseProj.daysByDate || {}).some((l) => l?.length)
          );
          if (!hasSchedule) throw e;
          const tz = baseProj.setup?.timezone;
          const today = todayInZone(tz);
          const anchor = date || today;
          const { wStart, wEnd } = weekBounds(anchor, weekStart);
          const ranged = await projectFor(id, { from: wStart, to: wEnd });
          const days = Array.from({ length: 7 }, (_, i) => {
            const d = addDays(wStart, i);
            return {
              date: d,
              isToday: d === today,
              classes: ranged?.daysByDate?.[d] || [],
            };
          });
          return { weekStart: wStart, weekEnd: wEnd, days, offline: true };
        }
      }
      throw e;
    }
  },
  range: async (id, params) => {
    try {
      const res = unwrap(await API.get(`${S(id)}/occurrences`, { params }));
      recordRangeInBase(id, res, params?.from, params?.to);
      if (!getOutboxItems(id).length || !params?.from || !params?.to) return res;
      const proj = await projectFor(id, { from: params.from, to: params.to });
      if (!proj) return res;
      const occurrences = Object.entries(proj.daysByDate || {}).flatMap(([d, list]) =>
        list.map((c) => ({
          ...c,
          _id: c.id || c._id,
          date: d,
          subject: (c.subject && typeof c.subject === 'object') ? c.subject : c.subjectId,
        }))
      );
      return { occurrences };
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        const proj = await projectFor(id, { from: params?.from, to: params?.to });
        if (proj) {
          const hasSchedule = Boolean(
            proj.cached?.rules ||
              proj.cached?.days ||
              proj.rules?.length ||
              Object.values(proj.daysByDate || {}).some((l) => l?.length)
          );
          if (!hasSchedule) throw e;
          const occurrences = Object.entries(proj.daysByDate || {}).flatMap(([d, list]) =>
            list.map((c) => ({
              ...c,
              _id: c.id || c._id,
              date: d,
              subject: (c.subject && typeof c.subject === 'object') ? c.subject : c.subjectId,
            }))
          );
          return { occurrences, offline: true };
        }
      }
      throw e;
    }
  },
  mark: async (id, occurrenceId, status, overrideCancellation = false) => {
    const res = unwrap(await API.patch(`${S(id)}/occurrences/${occurrenceId}/status`, { status, overrideCancellation }));
    invalidateSetupData(id);
    return res;
  },
  bulkMark: async (id, body) => {
    const res = unwrap(await API.patch(`${S(id)}/occurrences/status`, body));
    invalidateSetupData(id);
    return res;
  },
  clear: async (id, occurrenceId) => {
    const res = unwrap(await API.delete(`${S(id)}/occurrences/${occurrenceId}/status`));
    invalidateSetupData(id);
    return res;
  },
};

// ---------------------------------------------------------------------------
// Attendance analytics + college-record (ERP) match
// ---------------------------------------------------------------------------

export const attendanceApi = {
  overview: async (id, includeArchived = false) => {
    const key = `setup:${id}:overview:${Boolean(includeArchived)}`;
    return dedupeInflight(`${key}:req`, async () => {
      try {
        const res = unwrap(await API.get(`${S(id)}/attendance`, { params: { includeArchived } }));
        if (!includeArchived) updateBaseSnapshot(id, { overview: res });
        setCached(key, res, { persist: !includeArchived });
        if (!includeArchived && getOutboxItems(id).length) {
          const proj = await projectFor(id);
          if (proj?.overview) return proj.overview;
        }
        return res;
      } catch (e) {
        if (isNetworkOfflineError(e)) {
          const proj = await projectFor(id);
          const hasOverview = Boolean(proj?.cached?.overview || proj?.cached?.days || proj?.overview?.subjects?.length);
          if (proj?.overview && hasOverview) {
            if (includeArchived) return proj.overview;
            return {
              ...proj.overview,
              subjects: (proj.overview.subjects || []).filter((r) => r.subject?.isActive !== false),
            };
          }
        }
        throw e;
      }
    });
  },
  bunk: async (id, query) => unwrap(await API.get(`${S(id)}/attendance/bunk`, { params: query })),
};

export const extraApi = {
  matchCollege: async (id, subjectId, body) => {
    try {
      const res = unwrap(await API.post(`${S(id)}/extra-classes/${subjectId}/match`, body));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      const base = (await hydrateBaseSnapshot(id)) || getBaseSnapshot(id);
      const ovRow = (base?.overview?.subjects || []).find((row) => String(row?.subject?.id ?? row?.subject?._id ?? '') === String(subjectId));
      const ttAttended = Number(ovRow?.timetable?.attendedUnits ?? 0);
      const ttHeld = Number(ovRow?.timetable?.heldUnits ?? 0);
      enqueueOfflineMutation({
        kind: 'extra_match',
        setupId: id,
        payload: { subjectId, body, ttAttended, ttHeld },
      });
      const proj = await projectFor(id);
      const adj = proj?.extras?.find((x) => String(x.subjectId?._id ?? x.subjectId) === String(subjectId)) || null;
      return { adjustment: adj, offlineQueued: true };
    }
  },
  set: async (id, subjectId, body) => {
    try {
      const res = unwrap(await API.put(`${S(id)}/extra-classes/${subjectId}`, body));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'extra_set', setupId: id, payload: { subjectId, body } });
      return { adjustment: { subjectId, ...body, offlinePending: true }, offlineQueued: true };
    }
  },
  remove: async (id, subjectId) => {
    try {
      const res = unwrap(await API.delete(`${S(id)}/extra-classes/${subjectId}`));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'extra_delete', setupId: id, payload: { subjectId } });
      return { ok: true, offlineQueued: true };
    }
  },
  list: async (id) => {
    try {
      const res = unwrap(await API.get(`${S(id)}/extra-classes`));
      const list = asList(res, 'adjustments', 'extraClasses');
      updateBaseSnapshot(id, { extras: list });
      if (!getOutboxItems(id).length) return res;
      const proj = await projectFor(id);
      return { ...(res || {}), adjustments: proj?.extras || list };
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        const proj = await projectFor(id);
        if (proj) return { adjustments: proj.extras || [], offline: true };
      }
      throw e;
    }
  },
};

// ---------------------------------------------------------------------------
// Calendar events  (/setup/:id/calendar-events)
// ---------------------------------------------------------------------------

export const eventsApi = {
  list: async (id, params) => {
    try {
      const list = asList(unwrap(await API.get(`${S(id)}/calendar-events`, { params })), 'events');
      if (!params) updateBaseSnapshot(id, { events: list });
      if (!getOutboxItems(id).length) return list;
      const proj = await projectFor(id);
      return proj?.events || list;
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        const proj = await projectFor(id);
        if (proj) {
          const list = proj.events || [];
          if (!proj.cached?.events && !list.length) {
            return Object.assign([], { _offline: true, _offlineUncached: true });
          }
          return list;
        }
      }
      throw e;
    }
  },
  create: async (id, body) => {
    try {
      const res = unwrap(await API.post(`${S(id)}/calendar-events`, body));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      const tempId = makeTempId('event');
      enqueueOfflineMutation({ kind: 'event_create', setupId: id, payload: body, tempId });
      return {
        event: {
          _id: tempId,
          id: tempId,
          ...body,
          source: 'manual',
          confirmed: true,
          confirmedAt: new Date().toISOString(),
          offlinePending: true,
        },
        offlineQueued: true,
      };
    }
  },
  update: async (id, eventId, body) => {
    try {
      const res = unwrap(await API.patch(`${S(id)}/calendar-events/${eventId}`, body));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'event_update', setupId: id, payload: { eventId, body } });
      return { event: { _id: eventId, id: eventId, ...body, offlinePending: true }, offlineQueued: true };
    }
  },
  confirm: async (id, eventId) => {
    try {
      const res = unwrap(await API.post(`${S(id)}/calendar-events/${eventId}/confirm`));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'event_confirm', setupId: id, payload: { eventId } });
      return { ok: true, offlineQueued: true };
    }
  },
  remove: async (id, eventId) => {
    try {
      const res = unwrap(await API.delete(`${S(id)}/calendar-events/${eventId}`));
      invalidateSetupData(id);
      return res;
    } catch (e) {
      if (!isNetworkOfflineError(e)) throw e;
      enqueueOfflineMutation({ kind: 'event_delete', setupId: id, payload: { eventId } });
      return { ok: true, offlineQueued: true };
    }
  },
};

// ---------------------------------------------------------------------------
// Profile  (/users/me) - supports React Native { uri, type, name } avatar files
// ---------------------------------------------------------------------------

export const collegesApi = {
  list: async () => asList(unwrap(await API.get(`${USER_BASE}/colleges`)), 'colleges'),
};

export const profileApi = {
  update: async (fields, avatarFile) => {
    const fd = new FormData();
    Object.entries(fields).forEach(([k, v]) => v !== undefined && fd.append(k, String(v)));
    if (avatarFile) {
      fd.append('avatar', {
        uri: avatarFile.uri,
        type: avatarFile.type || 'image/jpeg',
        name: avatarFile.fileName || avatarFile.name || 'avatar.jpg',
      });
    }
    const res = unwrap(
      await API.patch(`${USER_BASE}/me`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    );
    invalidateSetupCache();
    return res;
  },
  requestDeletion: async () => unwrap(await API.delete(`${USER_BASE}/me`)),
};

// ---------------------------------------------------------------------------
// Admin: user management  (/admin/users)  -- admin role only
// ---------------------------------------------------------------------------

const AU = `${V1}/admin/users`;
const AUser = (username) => `${AU}/${encodeURIComponent(username)}`;

export const adminUsersApi = {
  stats: async () => unwrap(await API.get(`${AU}/stats`)),
  list: async (params) => unwrap(await API.get(AU, { params })),
  search: async (q) => asList(unwrap(await API.get(`${AU}/search`, { params: { q } })), 'users'),
  get: async (username) => unwrap(await API.get(AUser(username))),
  resetPassword: async (username, newPassword) =>
    unwrap(await API.post(`${AUser(username)}/reset-password`, newPassword ? { newPassword } : {})),
  setRole: async (username, role) => unwrap(await API.patch(`${AUser(username)}/role`, { role })),
  setStatus: async (username, isActive) => unwrap(await API.patch(`${AUser(username)}/status`, { isActive })),
  forceLogout: async (username) => unwrap(await API.post(`${AUser(username)}/force-logout`)),
  restore: async (username) => unwrap(await API.post(`${AUser(username)}/restore`)),
};

// ---------------------------------------------------------------------------
// CR / Admin: schedule roles  (/schedule-roles)
// ---------------------------------------------------------------------------

const ROLES = `${V1}/schedule-roles`;

export const scheduleRolesApi = {
  mine: async () => asList(unwrap(await API.get(`${ROLES}/mine`)), 'roles'),
  requests: async (params) => asList(unwrap(await API.get(`${ROLES}/requests`, { params })), 'requests', 'roles'),
  request: async (body) => unwrap(await API.post(ROLES, body)),
  approve: async (id, note) => unwrap(await API.patch(`${ROLES}/${id}/approve`, { note })),
  reject: async (id, note) => unwrap(await API.patch(`${ROLES}/${id}/reject`, { note })),
  revoke: async (id, note) => unwrap(await API.patch(`${ROLES}/${id}/revoke`, { note })),
  withdraw: async (id) => unwrap(await API.patch(`${ROLES}/${id}/withdraw`)),
};

// ---------------------------------------------------------------------------
// CR / Admin: official schedules  (/official-schedules)
// ---------------------------------------------------------------------------

const OS = (id) => `${V1}/official-schedules/${id}`;

const child = (name, listKey, listFn) => ({
  list:
    listFn ||
    (async (id, params) => asList(unwrap(await API.get(`${OS(id)}/${name}`, { params })), listKey)),
  create: async (id, body) => {
    const res = unwrap(await API.post(`${OS(id)}/${name}`, body));
    invalidateSetupCache();
    return res;
  },
  update: async (id, childId, body) => {
    const res = unwrap(await API.patch(`${OS(id)}/${name}/${childId}`, body));
    invalidateSetupCache();
    return res;
  },
  withdraw: async (id, childId, note) => {
    const res = unwrap(await API.post(`${OS(id)}/${name}/${childId}/withdraw`, { note }));
    invalidateSetupCache();
    return res;
  },
  restore: async (id, childId, note) => {
    const res = unwrap(await API.post(`${OS(id)}/${name}/${childId}/restore`, { note }));
    invalidateSetupCache();
    return res;
  },
});

const listAll = (name, listKey) => async (id, params) =>
  asList(unwrap(await API.get(`${OS(id)}/${name}`, { params: { status: 'all', ...params } })), listKey);

const listItemsAll = async (id, params) => {
  const get = async (status) =>
    asList(unwrap(await API.get(`${OS(id)}/items`, { params: { ...params, status } })), 'items');
  const [active, withdrawn] = await Promise.all([get('active'), get('withdrawn')]);
  const seen = new Set();
  return [...active, ...withdrawn].filter((x) => {
    const k = x._id || x.id;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

export const officialSchedulesApi = {
  list: async (params) => asList(unwrap(await API.get(`${V1}/official-schedules`, { params })), 'schedules'),
  get: async (id) => {
    const d = unwrap(await API.get(OS(id)));
    if (d?.schedule) return { ...d.schedule, counts: d.counts ?? d.schedule.counts };
    return pick(d, 'schedule');
  },
  students: async (id) => unwrap(await API.get(`${OS(id)}/students`)),
  create: async (body) => unwrap(await API.post(`${V1}/official-schedules`, body)),
  update: async (id, body) => {
    const res = unwrap(await API.patch(OS(id), body));
    invalidateSetupCache();
    return res;
  },
  publish: async (id, note) => {
    const res = unwrap(await API.post(`${OS(id)}/publish`, { note }));
    invalidateSetupCache();
    return res;
  },
  unpublish: async (id, note) => {
    const res = unwrap(await API.post(`${OS(id)}/unpublish`, { note }));
    invalidateSetupCache();
    return res;
  },
  archive: async (id, note) => {
    const res = unwrap(await API.post(`${OS(id)}/archive`, { note }));
    invalidateSetupCache();
    return res;
  },

  subjects: child('subjects', 'subjects', listAll('subjects', 'subjects')),
  rules: child('rules', 'rules', listAll('rules', 'rules')),
  items: child('items', 'items', listItemsAll),

  actions: {
    list: async (id, params) => asList(unwrap(await API.get(`${OS(id)}/actions`, { params })), 'actions'),
    impactPreview: async (id, body) => unwrap(await API.post(`${OS(id)}/actions/impact-preview`, body)),
    undo: async (id, actionId, note) => {
      const res = unwrap(await API.post(`${OS(id)}/actions/${actionId}/undo`, { note }));
      invalidateSetupCache();
      return res;
    },
    redo: async (id, actionId, note) => {
      const res = unwrap(await API.post(`${OS(id)}/actions/${actionId}/redo`, { note }));
      invalidateSetupCache();
      return res;
    },
    revert: async (id, actionId, note) => {
      const res = unwrap(await API.post(`${OS(id)}/actions/${actionId}/revert`, { note }));
      invalidateSetupCache();
      return res;
    },
  },
};

// ---------------------------------------------------------------------------
// Shared Setups / Publications (/publications & /setup/:id/publish)
// ---------------------------------------------------------------------------

export const publicationsApi = {
  publish: async (setupId, body = {}) => {
    const res = unwrap(await API.post(`${S(setupId)}/publish`, body));
    invalidateSetupCache(setupId);
    return pick(res, 'publication');
  },
  list: async (params = {}) => unwrap(await API.get(`${V1}/publications`, { params })),
  facets: async () => unwrap(await API.get(`${V1}/publications/facets`)),
  mine: async () => asList(unwrap(await API.get(`${V1}/publications/mine`)), 'publications'),
  get: async (id) => unwrap(await API.get(`${V1}/publications/${id}`)),
  getByCode: async (code) => unwrap(await API.get(`${V1}/publications/code/${encodeURIComponent(code)}`)),
  copy: async (id, body = {}) => {
    const res = unwrap(await API.post(`${V1}/publications/${id}/copy`, body));
    invalidateSetupCache();
    return res;
  },
  copyByCode: async (code, body = {}) => {
    const res = unwrap(await API.post(`${V1}/publications/code/${encodeURIComponent(code)}/copy`, body));
    invalidateSetupCache();
    return res;
  },
  refresh: async (id) => pick(unwrap(await API.put(`${V1}/publications/${id}/refresh`)), 'publication'),
  unpublish: async (id) => {
    const res = unwrap(await API.patch(`${V1}/publications/${id}/unpublish`));
    invalidateSetupCache();
    return res;
  },
  rateCopy: async (copyId, rating) => unwrap(await API.put(`${V1}/copies/${copyId}/rating`, { rating })),
};
