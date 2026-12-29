import API from "./axios";
import { dedupeInflight, getCached, getFreshCached, hydrateCached, invalidateCachePrefix, setCached } from "../lib/appCache";

const V1 = "/api/v1";
const S = (setupId) => `${V1}/setup/${setupId}`;
const USER_BASE = `${V1}/users`;

const unwrap = (res) => res.data.data;

export const asList = (d, ...keys) => {
  if (Array.isArray(d)) return d;
  for (const k of [...keys, "items", "results", "docs"]) {
    if (Array.isArray(d?.[k])) return d[k];
  }
  return [];
};

export const pick = (d, key) => d?.[key] ?? d;

export const toDateInput = (d) => (d ? String(d).slice(0, 10) : "");

export const errMsg = (e, fallback = "Something went wrong") => {
  const status = e?.response?.status;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "You appear to be offline. Check your internet connection and try again.";
  }
  if (status === 429) {
    return "Too many attempts right now. Please wait a moment and try again.";
  }
  if (status === 502 || status === 503 || status === 504) {
    return "BitAttend is still starting up. Please try again in a few seconds.";
  }
  if (e?.code === "ECONNABORTED" || /timeout/i.test(e?.message || "")) {
    return "That took too long to respond. Please try again.";
  }
  if (e?.message === "Network Error" || !e?.response) {
    return "Could not connect right now. Check your internet connection and try again.";
  }

  const d = e?.response?.data;
  if (!d || typeof d === "string") {
    if (status >= 500) {
      return "Something went wrong on our end. Please try again in a moment.";
    }
    return fallback;
  }

  const extra = Array.isArray(d.errors) && d.errors.length ? ` (${d.errors.join(", ")})` : "";
  if (d.message) return `${d.message}${extra}`;
  if (status >= 500) return "Something went wrong on our end. Please try again in a moment.";
  return fallback;
};

export const errDetails = (e, fallback = "Something went wrong") => {
  const cfg = e?.config || {};
  const base = String(cfg.baseURL || "").replace(/\/+$/, "");
  const path = String(cfg.url || "");
  const url = path.startsWith("http") ? path : `${base}${path}` || "(unknown URL)";
  const method = String(cfg.method || "GET").toUpperCase();
  const status = e?.response?.status
    ? `${e.response.status}${e.response.statusText ? ` ${e.response.statusText}` : ""}`
    : "No HTTP response";
  const body =
    e?.response?.data !== undefined
      ? typeof e.response.data === "string"
        ? e.response.data
        : JSON.stringify(e.response.data)
      : "";

  return {
    message: errMsg(e, fallback),
    code: e?.code || e?.name || "ERROR",
    status,
    request: `${method} ${url}`,
    raw: body || e?.message || fallback,
  };
};

// ---------------------------------------------------------------------------
// Setups  (/setup)
// ---------------------------------------------------------------------------

export const getCachedActiveSetup = (maxAgeMs = 120000, { freshOnly = false } = {}) =>
  (freshOnly ? getFreshCached("activeSetup", maxAgeMs) : getCached("activeSetup", maxAgeMs)?.value) || null;
export const hydrateActiveSetup = async () => (await hydrateCached("activeSetup")) || null;

export const invalidateSetupData = (id) => {
  if (id) invalidateCachePrefix(`setup:${id}:`);
  invalidateCachePrefix("home:");
};

export const invalidateSetupCache = (id) => {
  invalidateCachePrefix("activeSetup");
  invalidateCachePrefix("setups:list");
  invalidateSetupData(id);
};

export const getCachedSetupsList = (status = "", maxAgeMs = 300000, { freshOnly = false } = {}) =>
  (freshOnly
    ? getFreshCached(`setups:list:${status || "all"}`, maxAgeMs)
    : getCached(`setups:list:${status || "all"}`, maxAgeMs)?.value) || null;

export const getCachedSetupOverview = (id, includeArchived = false, maxAgeMs = 120000, { freshOnly = false } = {}) =>
  (freshOnly
    ? getFreshCached(`setup:${id}:overview:${Boolean(includeArchived)}`, maxAgeMs)
    : getCached(`setup:${id}:overview:${Boolean(includeArchived)}`, maxAgeMs)?.value) || null;

export const setupsApi = {
  list: async (status) => {
    const key = `setups:list:${status || "all"}`;
    return dedupeInflight(`${key}:req`, async () => {
      const list = asList(unwrap(await API.get(`${V1}/setup`, { params: status ? { status } : {} })), "setups");
      setCached(key, list, { persist: !status });
      return list;
    });
  },
  active: async () => pick(unwrap(await API.get(`${V1}/setup/active`)), "setup"),
  get: async (id) => pick(unwrap(await API.get(S(id))), "setup"),
  create: async (body) => {
    const res = unwrap(await API.post(`${V1}/setup`, body));
    invalidateSetupCache(res?.archivedSetupId);
    return res;
  },
  update: async (id, body) => {
    const res = unwrap(await API.patch(S(id), body));
    invalidateSetupCache(id);
    return res;
  },
  archive: async (id) => {
    const res = unwrap(await API.patch(`${S(id)}/archive`));
    invalidateSetupCache(id);
    return res;
  },
  activate: async (id) => {
    const res = unwrap(await API.patch(`${S(id)}/activate`));
    invalidateSetupCache(id);
    return res;
  },
  deleteImpact: async (id) => pick(unwrap(await API.get(`${S(id)}/delete-impact`)), "impact"),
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

export const resolveActiveSetup = async () =>
  dedupeInflight("activeSetup:req", async () => {
    try {
      const setup = await setupsApi.active();
      if (setup && setup._id) {
        const result = { setup, noSetup: false, hasSetups: true, redirectTo: "" };
        setCached("activeSetup", result, { persist: true });
        return result;
      }
    } catch (e) {
      if (e?.response?.status !== 404) throw e;
    }

    const list = await setupsApi.list();
    const setupsCount = list.length;
    const archivedCount = list.filter((s) => s.status === "archived").length;
    const activatableCount = setupsCount - archivedCount;
    const hasSetups = setupsCount > 0;
    const result = {
      setup: null,
      noSetup: true,
      hasSetups,
      setupsCount,
      archivedCount,
      activatableCount,
      redirectTo: hasSetups ? "/setups" : "/onboarding/setup",
    };
    setCached("activeSetup", result);
    return result;
  });

// ---------------------------------------------------------------------------
// Official schedule join  (/setup/:id/official)
// ---------------------------------------------------------------------------

const O = (id) => `${S(id)}/official`;
const listSchedules = async (id) => asList(unwrap(await API.get(`${O(id)}/schedules`)), "schedules");
const previewJoin = async (id, body) => pick(unwrap(await API.post(`${O(id)}/join-preview`, body)), "preview");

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
  previewChangeGroups: async (id, body) => pick(unwrap(await API.post(`${O(id)}/change-groups-preview`, body)), "preview"),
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
  updates: async (id) => asList(unwrap(await API.get(`${O(id)}/updates`)), "updates"),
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
  optOuts: async (id) => asList(unwrap(await API.get(`${O(id)}/opt-outs`)), "optOuts", "items"),
  restore: async (id, kind, itemId) => {
    const res = unwrap(await API.delete(`${O(id)}/opt-outs/${kind}/${itemId}`));
    invalidateSetupData(id);
    return res;
  },
};

// ---------------------------------------------------------------------------
// Subjects  (/setup/:id/subjects)
// ---------------------------------------------------------------------------

export const subjectsApi = {
  list: async (id, query) => unwrap(await API.get(`${S(id)}/subjects`, { params: query })),
  create: async (id, body) => {
    const res = unwrap(await API.post(`${S(id)}/subjects`, body));
    invalidateSetupData(id);
    return res;
  },
  update: async (id, subjectId, body) => {
    const res = unwrap(await API.patch(`${S(id)}/subjects/${subjectId}`, body));
    invalidateSetupData(id);
    return res;
  },
  archive: async (id, subjectId) => {
    const res = unwrap(await API.patch(`${S(id)}/subjects/${subjectId}/archive`));
    invalidateSetupData(id);
    return res;
  },
  restore: async (id, subjectId) => {
    const res = unwrap(await API.patch(`${S(id)}/subjects/${subjectId}/restore`));
    invalidateSetupData(id);
    return res;
  },
  deleteImpact: async (id, subjectId) => pick(unwrap(await API.get(`${S(id)}/subjects/${subjectId}/delete-impact`)), "impact"),
  remove: async (id, subjectId, confirmName) => {
    const res = unwrap(await API.delete(`${S(id)}/subjects/${subjectId}`, { data: { confirmName } }));
    invalidateSetupData(id);
    return res;
  },
};

// ---------------------------------------------------------------------------
// Weekly rules  (/setup/:id/rules)
// ---------------------------------------------------------------------------

export const rulesApi = {
  list: async (id, query) => asList(unwrap(await API.get(`${S(id)}/rules`, { params: query })), "rules"),
  create: async (id, body) => {
    const res = unwrap(await API.post(`${S(id)}/rules`, body));
    invalidateSetupData(id);
    return res;
  },
  update: async (id, ruleId, body) => {
    const res = unwrap(await API.patch(`${S(id)}/rules/${ruleId}`, body));
    invalidateSetupData(id);
    return res;
  },
  deleteImpact: async (id, ruleId) => pick(unwrap(await API.get(`${S(id)}/rules/${ruleId}/delete-impact`)), "impact"),
  remove: async (id, ruleId, confirm = false) => {
    const res = unwrap(await API.delete(`${S(id)}/rules/${ruleId}`, { data: { confirm } }));
    invalidateSetupData(id);
    return res;
  },
};

// ---------------------------------------------------------------------------
// Occurrences + attendance marking  (/setup/:id/occurrences)
// ---------------------------------------------------------------------------

export const occurrencesApi = {
  today: async (id, date) => unwrap(await API.get(`${S(id)}/occurrences/today`, { params: date ? { date } : {} })),
  week: async (id, date, weekStart = 1) =>
    unwrap(await API.get(`${S(id)}/occurrences/week`, { params: { ...(date ? { date } : {}), weekStart } })),
  range: async (id, params) => unwrap(await API.get(`${S(id)}/occurrences`, { params })),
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
      const res = unwrap(await API.get(`${S(id)}/attendance`, { params: { includeArchived } }));
      setCached(key, res, { persist: !includeArchived });
      return res;
    });
  },
  bunk: async (id, query) => unwrap(await API.get(`${S(id)}/attendance/bunk`, { params: query })),
};

export const extraApi = {
  matchCollege: async (id, subjectId, body) => {
    const res = unwrap(await API.post(`${S(id)}/extra-classes/${subjectId}/match`, body));
    invalidateSetupData(id);
    return res;
  },
  set: async (id, subjectId, body) => {
    const res = unwrap(await API.put(`${S(id)}/extra-classes/${subjectId}`, body));
    invalidateSetupData(id);
    return res;
  },
  remove: async (id, subjectId) => {
    const res = unwrap(await API.delete(`${S(id)}/extra-classes/${subjectId}`));
    invalidateSetupData(id);
    return res;
  },
  list: async (id) => unwrap(await API.get(`${S(id)}/extra-classes`)),
};

// ---------------------------------------------------------------------------
// Calendar events  (/setup/:id/calendar-events)
// ---------------------------------------------------------------------------

export const eventsApi = {
  list: async (id, params) => asList(unwrap(await API.get(`${S(id)}/calendar-events`, { params })), "events"),
  create: async (id, body) => {
    const res = unwrap(await API.post(`${S(id)}/calendar-events`, body));
    invalidateSetupData(id);
    return res;
  },
  update: async (id, eventId, body) => {
    const res = unwrap(await API.patch(`${S(id)}/calendar-events/${eventId}`, body));
    invalidateSetupData(id);
    return res;
  },
  confirm: async (id, eventId) => {
    const res = unwrap(await API.post(`${S(id)}/calendar-events/${eventId}/confirm`));
    invalidateSetupData(id);
    return res;
  },
  remove: async (id, eventId) => {
    const res = unwrap(await API.delete(`${S(id)}/calendar-events/${eventId}`));
    invalidateSetupData(id);
    return res;
  },
};

// ---------------------------------------------------------------------------
// Profile  (/users/me)
// ---------------------------------------------------------------------------

export const collegesApi = {
  list: async () => asList(unwrap(await API.get(`${USER_BASE}/colleges`)), "colleges"),
};

export const profileApi = {
  update: async (fields, avatarFile) => {
    const fd = new FormData();
    Object.entries(fields).forEach(([k, v]) => v !== undefined && fd.append(k, v));
    if (avatarFile) fd.append("avatar", avatarFile);
    const res = unwrap(await API.patch(`${USER_BASE}/me`, fd));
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
  search: async (q) => asList(unwrap(await API.get(`${AU}/search`, { params: { q } })), "users"),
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
  mine: async () => asList(unwrap(await API.get(`${ROLES}/mine`)), "roles"),
  requests: async (params) => asList(unwrap(await API.get(`${ROLES}/requests`, { params })), "requests", "roles"),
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
  asList(unwrap(await API.get(`${OS(id)}/${name}`, { params: { status: "all", ...params } })), listKey);

const listItemsAll = async (id, params) => {
  const get = async (status) =>
    asList(unwrap(await API.get(`${OS(id)}/items`, { params: { ...params, status } })), "items");
  const [active, withdrawn] = await Promise.all([get("active"), get("withdrawn")]);
  const seen = new Set();
  return [...active, ...withdrawn].filter((x) => {
    const k = x._id || x.id;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

export const officialSchedulesApi = {
  list: async (params) => asList(unwrap(await API.get(`${V1}/official-schedules`, { params })), "schedules"),
  get: async (id) => {
    const d = unwrap(await API.get(OS(id)));
    if (d?.schedule) return { ...d.schedule, counts: d.counts ?? d.schedule.counts };
    return pick(d, "schedule");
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

  subjects: child("subjects", "subjects", listAll("subjects", "subjects")),
  rules: child("rules", "rules", listAll("rules", "rules")),
  items: child("items", "items", listItemsAll),

  actions: {
    list: async (id, params) => asList(unwrap(await API.get(`${OS(id)}/actions`, { params })), "actions"),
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
    return pick(res, "publication");
  },
  list: async (params = {}) => unwrap(await API.get(`${V1}/publications`, { params })),
  facets: async () => unwrap(await API.get(`${V1}/publications/facets`)),
  mine: async () => asList(unwrap(await API.get(`${V1}/publications/mine`)), "publications"),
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
  refresh: async (id) => pick(unwrap(await API.put(`${V1}/publications/${id}/refresh`)), "publication"),
  unpublish: async (id) => {
    const res = unwrap(await API.patch(`${V1}/publications/${id}/unpublish`));
    invalidateSetupCache();
    return res;
  },
  rateCopy: async (copyId, rating) => unwrap(await API.put(`${V1}/copies/${copyId}/rating`, { rating })),
};
