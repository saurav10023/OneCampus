import API from "./axios";
import { errMsg } from "./endpoints";
import { invalidateCachePrefix } from "../lib/appCache";

const V1 = "/api/v1";
const S = (id) => `${V1}/setup/${id}`;
const data = (r) => r.data.data;

export const asList = (d, ...keys) => {
  if (Array.isArray(d)) return d;
  for (const k of [...keys, "items", "results"]) if (Array.isArray(d?.[k])) return d[k];
  return [];
};

export const msg = (e, fallback = "Something went wrong") => errMsg(e, fallback);

const num = (...vals) => {
  for (const v of vals) if (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
};

const PALETTE = ["#5B52EE", "#0EA5E9", "#10B981", "#F59E0B", "#EC4899", "#8B5CF6", "#14B8A6"];
export const colorFor = (key = "") => PALETTE[[...String(key)].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length];
export const initials = (s = "") => s.split(/\s+/).filter(Boolean).slice(0, 3).map((w) => w[0]).join("").toUpperCase();

/* ---------- normalizers: turn API shapes into what the UI needs ---------- */

export const normOcc = (o) => ({
  id: o.id ?? o._id,
  date: o.date ? String(o.date).slice(0, 10) : null,
  subjectId: o.subject?.id ?? o.subject?._id,
  name: o.subject?.name || "Class",
  code: o.subject?.code || initials(o.subject?.name),
  color: o.subject?.color || colorFor(o.subject?.id || o.subject?.name),
  start: o.plannedStartTime,
  end: o.plannedEndTime,
  room: o.room || null,
  professor: o.professor || null,
  type: o.classType || "lecture",
  group: o.group || null,
  attendanceUnits: o.attendanceUnits || 1,
  oneOff: Boolean(o.oneOff),
  status: o.status || "pending",
  lock: o.lock || null,
  cancelledBy: o.cancelledBy || null,
  reason: o.reason || null,
});

export const normEvent = (e) => ({
  id: e.id ?? e._id,
  title: e.title,
  type: e.type || "event",
  startDate: String(e.startDate || "").slice(0, 10),
  endDate: String(e.endDate || e.startDate || "").slice(0, 10),
  affectsClasses: Boolean(e.affectsClasses),
  confirmed: e.confirmedAt !== null,
});

export const normAttendance = (a, setupTarget = 75) => {
  const includeArchived = Boolean(a?.includesArchived);
  const subjects = asList(a, "subjects")
    .filter((s) => includeArchived || ((s.subject?.isActive ?? s.isActive) !== false))
    .map((s) => {
    const t = s.timetable ?? {};
    const att = num(s.attendedUnits, s.attended, s.present, t.attendedUnits, t.attended, 0);
    const held = num(s.heldUnits, s.held, s.conducted, s.total, t.heldUnits, t.held, 0);
    const subjObj = s.subject && typeof s.subject === "object" ? s.subject : null;
    const sidObj = s.subjectId && typeof s.subjectId === "object" ? s.subjectId : null;
    const info = subjObj ?? sidObj ?? s;
    const id =
      info.id ??
      info._id ??
      (typeof s.subjectId === "string" ? s.subjectId : null) ??
      (typeof s.subject === "string" ? s.subject : null) ??
      s.id ??
      s._id;
    const name = info.name || s.subjectName || s.name || "Subject";
    const code = info.code || s.code || "";
    return {
      id,
      name,
      code,
      color: info.color || s.color || colorFor(id || name),
      att,
      attended: att,
      held,
      pct: num(s.percentage, s.currentPercentage, t.percentage, held ? (att / held) * 100 : null),
      target: num(info.targetPercentage, s.targetPercentage, s.target, setupTarget),
      left: num(s.upcomingUnits, s.left, s.projection?.upcomingUnits),
    };
  });
  const o = a?.overall ?? a?.summary ?? {};
  const att = num(o.attendedUnits, o.attended, subjects.reduce((x, s) => x + s.att, 0));
  const held = num(o.heldUnits, o.held, subjects.reduce((x, s) => x + s.held, 0));
  return { att, held, pct: num(o.percentage, a?.percentage, held ? (att / held) * 100 : null), subjects };
};

/* ---------- requests ---------- */

const bundleUnsupportedBases = new Set();
const offlineBundleUnsupportedBases = new Set();

export const homeApi = {
  activeSetup: async () => {
    const d = data(await API.get(`${V1}/setup/active`));
    return d?.setup ?? d;
  },
  bundle: async (id) => {
    const base = API.defaults.baseURL || "";
    if (bundleUnsupportedBases.has(base)) return null;
    try {
      return data(await API.get(`${S(id)}/home`));
    } catch (e) {
      if (e?.response?.status === 401) throw e;
      if (e?.response?.status === 404) bundleUnsupportedBases.add(base);
      return null;
    }
  },
  offlineBundle: async (id) => {
    const base = API.defaults.baseURL || "";
    if (offlineBundleUnsupportedBases.has(base)) return null;
    try {
      return data(await API.get(`${S(id)}/offline-bundle`));
    } catch (e) {
      if (e?.response?.status === 401) throw e;
      if (e?.response?.status === 404) offlineBundleUnsupportedBases.add(base);
      return null;
    }
  },
  today: async (id) => data(await API.get(`${S(id)}/occurrences/today`)),
  week: async (id) => data(await API.get(`${S(id)}/occurrences/week`, { params: { weekStart: 1 } })),
  attendance: async (id) => data(await API.get(`${S(id)}/attendance`)),
  events: async (id) => asList(data(await API.get(`${S(id)}/calendar-events`)), "events"),
  official: async (id) => data(await API.get(`${S(id)}/official`)),
  joinable: async (id) => asList(data(await API.get(`${S(id)}/official/schedules`)), "schedules"),
  updates: async (id) => asList(data(await API.get(`${S(id)}/official/updates`)), "updates"),
  readAll: async (id) => {
    const res = data(await API.post(`${S(id)}/official/updates/read-all`));
    invalidateCachePrefix("home:");
    invalidateCachePrefix(`setup:${id}:`);
    return res;
  },
  roles: async () => asList(data(await API.get(`${V1}/schedule-roles/mine`)), "roles"),
  mark: async (id, occId, status, overrideCancellation = false) => {
    const res = data(await API.patch(`${S(id)}/occurrences/${occId}/status`, { status, overrideCancellation }));
    invalidateCachePrefix("home:");
    invalidateCachePrefix(`setup:${id}:`);
    return res;
  },
  bulkMark: async (id, body) => {
    const res = data(await API.patch(`${S(id)}/occurrences/status`, body));
    invalidateCachePrefix("home:");
    invalidateCachePrefix(`setup:${id}:`);
    return res;
  },
  clear: async (id, occId) => {
    const res = data(await API.delete(`${S(id)}/occurrences/${occId}/status`));
    invalidateCachePrefix("home:");
    invalidateCachePrefix(`setup:${id}:`);
    return res;
  },
};
