import { homeApi, normAttendance, normEvent, normOcc } from "../api/home";
import { resolveActiveSetup, setupsApi } from "../api/endpoints";
import { dedupeInflight, getCached, scheduleIdle, setCached } from "./appCache";
import { flushOfflineQueue, isBrowserOffline } from "./offlineQueue";
import { addDays, isVisibleClass, todayInZone } from "./dates";

const PREFETCH_FRESH_MS = 90 * 1000;
const SETUPS_FRESH_MS = 3 * 60 * 1000;
let lastPrefetchedAt = 0;
let lastPrefetchedSetupId = "";

const occDate = (o) => String(o?.date ?? o?.occurrenceDate ?? o?.day ?? "").slice(0, 10);
const byStart = (a, b) => String(a.start || "").localeCompare(String(b.start || ""));

const normCalEvent = (e) => {
  const start = String(e.startDate ?? e.date ?? e.start ?? "").slice(0, 10);
  const end = String(e.endDate ?? e.end ?? "").slice(0, 10) || start;
  return {
    id: e.id ?? e._id ?? `${e.title}-${start}`,
    title: e.title || e.name || "Event",
    type: e.type || "other",
    start,
    end,
    draft: e.confirmed === false || e.confirmedAt === null,
    affectsClasses: Boolean(e.affectsClasses),
    official: Boolean(e.officialItemId || e.source === "official"),
  };
};

const hydrateFromOfflineBundle = (bundle) => {
  const setup = bundle?.setup;
  const id = setup?._id;
  if (!setup || !id) return;

  const liveTodayIso = bundle.today?.date ? String(bundle.today.date).slice(0, 10) : todayInZone(setup.timezone);
  const target = setup.targetPercentage ?? 75;
  const t = bundle.today || null;
  const weekRes = bundle.week || null;
  const attRes = bundle.attendance || null;
  const evList = Array.isArray(bundle.events) ? bundle.events : [];
  const status = bundle.official || null;
  const rolesList = Array.isArray(bundle.roles) ? bundle.roles : [];
  const monthOccs = Array.isArray(bundle.monthOccurrences) ? bundle.monthOccurrences : [];
  const subjects = Array.isArray(bundle.subjects) ? bundle.subjects : [];
  const rules = Array.isArray(bundle.rules) ? bundle.rules : [];
  const extraAdjustments = Array.isArray(bundle.extraAdjustments) ? bundle.extraAdjustments : [];

  const joined = Boolean(
    status
      ? status.officialStatus === "joined" ||
          status.officialStatus === "unavailable" ||
          status.joined ||
          status.isJoined
      : setup.officialScheduleId
  );
  const updates = joined ? bundle.updates || [] : [];
  const joinable = joined ? [] : bundle.joinable || [];

  // 1. Today + Attendance + Extra + Subjects + Rules + Events
  if (t) setCached(`setup:${id}:today`, t, { persist: true });
  if (attRes) setCached(`setup:${id}:overview:false`, attRes, { persist: true });
  setCached(`setup:${id}:extra`, extraAdjustments, { persist: true });
  setCached(`setup:${id}:rules`, rules, { persist: true });
  setCached(
    `setup:${id}:subjects:active`,
    subjects.filter((s) => s && s.isActive !== false),
    { persist: true }
  );
  setCached(
    `setup:${id}:classesTab`,
    {
      rules,
      subjects: subjects.filter((s) => s && s.isActive !== false),
      extras: extraAdjustments,
    },
    { persist: true }
  );
  setCached(`setup:${id}:rawEvents`, evList, { persist: true });

  const calEvents = evList.map(normCalEvent);
  setCached(`setup:${id}:events`, calEvents, { persist: true });

  // 2. Timetable current week
  const weekDays = (weekRes?.days || []).map((day) => ({
    ...day,
    classes: (day.classes || []).filter((c) => isVisibleClass(c, setup, day.date)),
  }));
  if (weekDays.length) {
    setCached(`setup:${id}:timetable:current`, { cachedDate: liveTodayIso, days: weekDays }, { persist: true });
  }

  // 3. Calendar current month snapshot
  const [yStr, mStr] = liveTodayIso.split("-");
  if (yStr && mStr) {
    const mKey = `${yStr}-${mStr}`;
    const occsByDate = {};
    for (const raw of monthOccs) {
      const d = occDate(raw);
      if (!d) continue;
      const o = normOcc(raw);
      if (!isVisibleClass(o, setup, d)) continue;
      if (!occsByDate[d]) occsByDate[d] = [];
      occsByDate[d].push(o);
    }
    Object.values(occsByDate).forEach((arr) => arr.sort(byStart));
    const erpIds = extraAdjustments
      .filter((x) => (Number(x.attendedCount ?? x.attended) || 0) !== 0 || (Number(x.totalCount ?? x.held) || 0) !== 0)
      .map((x) => String(x.subject?.id || x.subjectId?._id || x.subjectId || x.subject || ""));
    setCached(
      `setup:${id}:calendar:${mKey}`,
      { occsByDate, events: calEvents, erpIds },
      { persist: true, maxPrefixKeys: 4, prefixGroup: `setup:${id}:calendar:` }
    );
  }

  // 4. Dashboard extra (tomorrow, 7-day backlog, cancelledUpcoming, recentDays)
  const backlogFrom = addDays(liveTodayIso, -7);
  const tomorrowIso = addDays(liveTodayIso, 1);
  const upcomingTo = addDays(liveTodayIso, 7);
  const byDate = new Map();
  for (const raw of monthOccs) {
    const d = occDate(raw);
    if (!d) continue;
    const o = normOcc(raw);
    if (!isVisibleClass(o, setup, d)) continue;
    if (!byDate.has(d)) byDate.set(d, []);
    byDate.get(d).push(o);
  }
  for (const arr of byDate.values()) arr.sort(byStart);

  const tomorrowClasses = byDate.get(tomorrowIso) || [];
  const backlog = [];
  const cancelledUpcoming = [];
  const recentDays = {};

  for (const [d, classes] of byDate.entries()) {
    if (d >= backlogFrom && d <= tomorrowIso) {
      recentDays[d] = classes;
    }
    if (d >= backlogFrom && d < liveTodayIso) {
      const pending = classes.filter((c) => (!c.status || c.status === "pending") && !c.lock);
      if (pending.length) backlog.push({ date: d, classes: pending });
    }
    if (d >= liveTodayIso && d <= upcomingTo) {
      for (const c of classes) {
        if (c.status === "cancelled" || c.lock === "official_cancellation" || c.lock === "cancelled_by_cause") {
          cancelledUpcoming.push({ ...c, date: d });
        }
      }
    }
  }
  backlog.sort((a, b) => b.date.localeCompare(a.date));

  setCached(
    `setup:${id}:dashboard:extra`,
    {
      cachedDate: liveTodayIso,
      tomorrow: { date: tomorrowIso, classes: tomorrowClasses },
      backlog,
      cancelledUpcoming,
      recentDays,
    },
    { persist: true }
  );

  // 5. Official page cache
  setCached(
    `setup:${id}:official`,
    { setup, status, joined, updates, optOuts: [] },
    { persist: true }
  );

  // 6. Home view model
  const normDays = weekDays.map((d) => ({
    date: d.date,
    isToday: d.isToday,
    classes: (d.classes || []).map(normOcc).filter((c) => isVisibleClass(c, setup, d.date)),
  }));

  const homeVm = {
    demo: false,
    target,
    setup,
    today: t && {
      ...t,
      classes: (t.classes || []).map(normOcc).filter((c) => isVisibleClass(c, setup, t.date)),
      nextClass: t.nextClass ? normOcc(t.nextClass) : null,
    },
    week: normDays,
    days: normDays,
    att: attRes && normAttendance(attRes, target),
    events: evList.map(normEvent),
    backlog,
    official: {
      joined,
      joinable: joined ? null : joinable[0] || null,
      updates,
      unread: updates.filter((u) => !u.readAt).length,
    },
    cr: rolesList.some((x) => x.status === "active"),
  };
  setCached("home:vm", homeVm, { persist: true });
};

export const prefetchOfflineData = async ({ force = false } = {}) => {
  if (isBrowserOffline()) return false;
  if (!force && lastPrefetchedAt > 0 && Date.now() - lastPrefetchedAt < PREFETCH_FRESH_MS) {
    return false;
  }

  return dedupeInflight("offlinePrefetch:run", async () => {
    try {
      await flushOfflineQueue().catch(() => {});
      const resolved = await resolveActiveSetup();
      const setupId = resolved?.setup?._id;

      if (setupId) {
        const bundle = await homeApi.offlineBundle(setupId);
        if (bundle && bundle.setup) {
          hydrateFromOfflineBundle(bundle);
          lastPrefetchedSetupId = setupId;
          lastPrefetchedAt = Date.now();
        }
      }

      // Keep setups list warm for offline switching/viewing
      const cachedSetups = getCached("setups:list:all", SETUPS_FRESH_MS);
      if (!cachedSetups || force) {
        await setupsApi.list().catch(() => {});
      }

      return true;
    } catch {
      return false;
    }
  });
};

export const getLastPrefetchedSetupId = () => lastPrefetchedSetupId;

export const startOfflinePrefetchLoop = () => {
  const cancelIdle = scheduleIdle(() => {
    prefetchOfflineData().catch(() => {});
  }, 350);

  const onOnline = () => {
    prefetchOfflineData({ force: true }).catch(() => {});
  };

  const onVisible = () => {
    if (document.visibilityState === "visible") {
      prefetchOfflineData().catch(() => {});
    }
  };

  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    cancelIdle();
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisible);
  };
};
