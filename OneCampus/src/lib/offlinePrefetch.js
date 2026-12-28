import { AppState } from 'react-native';
import { homeApi, normAttendance, normEvent, normOcc } from '@/api/home';
import { resolveActiveSetup, setupsApi } from '@/api/endpoints';
import { dedupeInflight, getCached, scheduleIdle, setCached } from '@/lib/appCache';
import { flushOfflineQueue, isNetworkOffline } from '@/lib/offlineQueue';
import { recordOccurrencesInBase, updateBaseSnapshot } from '@/lib/offlineEngine';
import { scheduleReminderSync } from '@/lib/notifications';
import { syncHomeWidget } from '@/lib/widgetSync';
import { addDays, isVisibleClass, todayInZone } from '@/lib/dates';

const PREFETCH_FRESH_MS = 90 * 1000;
const SETUPS_FRESH_MS = 3 * 60 * 1000;
let lastPrefetchedAt = 0;

const occDate = (o) => String(o?.date ?? o?.occurrenceDate ?? o?.day ?? '').slice(0, 10);
const byStart = (a, b) => String(a.start || '').localeCompare(String(b.start || ''));

const normCalEvent = (e) => {
  const start = String(e.startDate ?? e.date ?? e.start ?? '').slice(0, 10);
  const end = String(e.endDate ?? e.end ?? '').slice(0, 10) || start;
  return {
    id: e.id ?? e._id ?? `${e.title}-${start}`,
    title: e.title || e.name || 'Event',
    type: e.type || 'other',
    start,
    end,
    draft: e.confirmed === false || e.confirmedAt === null,
    affectsClasses: Boolean(e.affectsClasses),
    official: Boolean(e.officialItemId || e.source === 'official'),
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
      ? status.officialStatus === 'joined' ||
          status.officialStatus === 'unavailable' ||
          status.joined ||
          status.isJoined
      : setup.officialScheduleId
  );
  const updates = joined ? bundle.updates || [] : [];
  const joinable = joined ? [] : bundle.joinable || [];

  if (t) setCached(`setup:${id}:today`, t, { persist: true });
  if (attRes) setCached(`setup:${id}:overview:false`, attRes, { persist: true });
  setCached(`setup:${id}:extra`, extraAdjustments, { persist: true });
  setCached(`setup:${id}:rules`, rules, { persist: true });
  setCached(
    `setup:${id}:subjects:active`,
    subjects.filter((s) => s && s.isActive !== false),
    { persist: true }
  );
  setCached(`setup:${id}:rawEvents`, evList, { persist: true });

  const calEvents = evList.map(normCalEvent);
  setCached(`setup:${id}:events`, calEvents, { persist: true });

  const weekDays = (weekRes?.days || []).map((day) => ({
    ...day,
    classes: (day.classes || []).filter((c) => isVisibleClass(c, setup, day.date)),
  }));
  if (weekDays.length) {
    const weekSnap = { days: weekDays };
    setCached(`setup:${id}:timetable:current`, { date: liveTodayIso, week: weekSnap }, { persist: true });
    setCached(`setup:${id}:timetable:base`, weekSnap, { persist: true });
  }

  // Feed OneCampus offlineEngine base snapshot so offline day/week/month projection works across any date
  updateBaseSnapshot(id, {
    setup,
    subjects,
    rules,
    events: evList,
    overview: attRes,
    extras: extraAdjustments,
  });

  const [yStr, mStr] = liveTodayIso.split('-');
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

  if (yStr && mStr) {
    const mKey = `${yStr}-${mStr}`;
    const occsByDate = Object.fromEntries(byDate.entries());
    setCached(
      `setup:${id}:calendar:${mKey}`,
      { days: occsByDate },
      { persist: true, maxPrefixKeys: 4, prefixGroup: `setup:${id}:calendar:` }
    );
    recordOccurrencesInBase(id, occsByDate);
  }

  const backlogFrom = addDays(liveTodayIso, -7);
  const tomorrowIso = addDays(liveTodayIso, 1);
  const upcomingTo = addDays(liveTodayIso, 7);
  const tomorrowClasses = byDate.get(tomorrowIso) || [];
  const backlog = [];
  const cancelledUpcoming = [];
  const recentDays = {};

  for (const [d, classes] of byDate.entries()) {
    if (d >= backlogFrom && d <= tomorrowIso) {
      recentDays[d] = classes;
    }
    if (d >= backlogFrom && d < liveTodayIso) {
      const pending = classes.filter((c) => (!c.status || c.status === 'pending') && !c.lock);
      if (pending.length) backlog.push({ date: d, classes: pending });
    }
    if (d >= liveTodayIso && d <= upcomingTo) {
      for (const c of classes) {
        if (c.status === 'cancelled' || c.lock === 'official_cancellation' || c.lock === 'cancelled_by_cause') {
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

  setCached(`setup:${id}:official`, { setup, status, joined, updates, optOuts: [] }, { persist: true });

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
    cr: rolesList.some((x) => x.status === 'active'),
  };
  setCached('home:vm', homeVm, { persist: true });
  scheduleReminderSync(id);
  syncHomeWidget(id);
};

export const prefetchOfflineData = async ({ force = false } = {}) => {
  if (isNetworkOffline()) return false;
  if (!force && lastPrefetchedAt > 0 && Date.now() - lastPrefetchedAt < PREFETCH_FRESH_MS) {
    return false;
  }

  return dedupeInflight('offlinePrefetch:run', async () => {
    try {
      await flushOfflineQueue().catch(() => {});
      const resolved = await resolveActiveSetup();
      const setupId = resolved?.setup?._id;

      if (setupId) {
        const bundle = await homeApi.offlineBundle(setupId);
        if (bundle && bundle.setup) {
          hydrateFromOfflineBundle(bundle);
          lastPrefetchedAt = Date.now();
        }
      }

      const cachedSetups = getCached('setups:list:all', SETUPS_FRESH_MS);
      if (!cachedSetups || force) {
        await setupsApi.list().catch(() => {});
      }

      return true;
    } catch {
      return false;
    }
  });
};

export const startOfflinePrefetchLoop = () => {
  const cancelIdle = scheduleIdle(() => {
    prefetchOfflineData().catch(() => {});
  }, 400);

  const sub = AppState.addEventListener('change', (nextState) => {
    if (nextState === 'active') {
      prefetchOfflineData().catch(() => {});
    }
  });

  return () => {
    cancelIdle();
    sub?.remove?.();
  };
};
