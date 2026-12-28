import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { homeApi, normOcc, normEvent, normAttendance, msg } from '@/api/home';
import { occurrencesApi, resolveActiveSetup } from '@/api/endpoints';
import { getCached, hydrateCached, isSameSnapshot, setCached, subscribeCacheInvalidation } from '@/lib/appCache';
import { getBaseSnapshot, hydrateBaseSnapshot, projectSetupState, recordOccurrencesInBase, updateBaseSnapshot } from '@/lib/offlineEngine';
import {
  enqueueOfflineMark,
  flushOfflineQueue,
  getNetworkOffline,
  getOutboxItems,
  isNetworkOfflineError,
  overlayQueuedMarksOnClasses,
  overlayQueuedMarksOnDays,
  useOfflineQueue,
  useOnReconnect,
} from '@/lib/offlineQueue';
import { shiftCounts, statusDelta } from '@/lib/attendance';
import { triggerMarkHaptic } from '@/lib/haptics';
import { scheduleReminderSync } from '@/lib/notifications';
import { syncHomeWidget } from '@/lib/widgetSync';
import { isVisibleClass, todayInZone } from '@/lib/dates';
import { toIso, addDays, pad } from './Shared';

const mergeDays = (...lists) => {
  const m = new Map();
  lists.forEach((l) => (l || []).forEach((d) => d && d.date && m.set(d.date, d)));
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
};
const normDays = (res, setup = null) =>
  (res?.days || []).map((d) => ({
    date: d.date,
    isToday: d.isToday,
    classes: (d.classes || []).map(normOcc).filter((c) => isVisibleClass(c, setup, d.date)),
  }));

const DAY_MS = 86400000;
const WINDOW_DAYS = 14;
const isoUtc = (d) => d.toISOString().slice(0, 10);

const occList = (res) => {
  if (Array.isArray(res)) return res;
  for (const x of [res, res?.data, res?.data?.data]) {
    if (Array.isArray(x?.occurrences)) return x.occurrences;
  }
  return [];
};
const occDate = (o) => String(o?.date ?? o?.occurrenceDate ?? o?.day ?? '').slice(0, 10);

const fetchDay = async (setupId, date, setup = null) => {
  const from = new Date(`${date}T00:00:00Z`);
  const to = new Date(from.getTime() + (WINDOW_DAYS - 1) * DAY_MS);
  const res = await occurrencesApi.range(setupId, { from: isoUtc(from), to: isoUtc(to) });
  const list = occList(res);

  const byDate = new Map();
  for (let i = 0; i < WINDOW_DAYS; i++) byDate.set(isoUtc(new Date(from.getTime() + i * DAY_MS)), []);
  let dated = 0;
  for (const o of list) {
    const d = occDate(o);
    if (!d) continue;
    dated++;
    if (byDate.has(d)) byDate.get(d).push(o);
  }
  if (list.length && !dated) throw new Error('Occurrences came back without a date field');

  return [...byDate.entries()].map(([d, items]) => ({
    date: d,
    classes: items
      .map(normOcc)
      .filter((c) => isVisibleClass(c, setup, d))
      .sort((a, b) => String(a.start).localeCompare(String(b.start))),
  }));
};

const DEMO_SUBJECTS = [
  { id: 'os', name: 'Operating Systems', code: 'OS', color: '#5B52EE', att: 9, held: 11 },
  { id: 'dbms', name: 'Database Systems', code: 'DBMS', color: '#0EA5E9', att: 8, held: 10 },
  { id: 'cn', name: 'Computer Networks', code: 'CN', color: '#10B981', att: 7, held: 9 },
  { id: 'se', name: 'Software Engineering', code: 'SE', color: '#F59E0B', att: 7, held: 8 },
];
const DEMO_DAY = [
  ['d1', 'os', '09:00', '10:00', 'LH-201', 'lecture'],
  ['d2', 'dbms', '10:00', '11:00', 'LH-201', 'lecture', 'cancelled', 'official_cancellation'],
  ['d3', 'cn', '11:30', '13:30', 'Lab 3', 'lab'],
  ['d4', 'se', '14:30', '15:30', 'LH-105', 'tutorial'],
];
const DEMO_WEEK = [['os', 'dbms', 'cn'], ['se', 'os'], ['dbms', 'cn', 'os'], ['cn', 'se'], ['os', 'dbms', 'se'], [], []];
const DEMO_WEEKS_LEFT = 8;

const demoBase = () => {
  const now = new Date();
  const today = toIso(now);
  const subj = (id) => DEMO_SUBJECTS.find((s) => s.id === id);
  const monday = addDays(now, -((now.getDay() + 6) % 7));
  const mk = (sid, i, j, date) => ({
    id: `${i}-${j}`,
    subjectId: sid,
    name: subj(sid).name,
    code: subj(sid).code,
    color: subj(sid).color,
    start: `${pad(9 + j)}:00`,
    end: `${pad(10 + j)}:00`,
    room: j % 2 ? 'Lab 3' : 'LH-201',
    type: j % 2 ? 'lab' : 'lecture',
    status: date < today ? 'present' : 'pending',
  });
  const week = DEMO_WEEK.map((ids, i) => {
    const date = toIso(addDays(monday, i));
    return { date, isToday: date === today, classes: ids.map((sid, j) => mk(sid, i, j, date)) };
  });
  const days = Array.from({ length: 61 }, (_, i) => {
    const d = addDays(now, i), date = toIso(d);
    const ids = DEMO_WEEK[(d.getDay() + 6) % 7];
    return { date, isToday: i === 0, classes: ids.map((sid, j) => mk(sid, 100 + i, j, date)) };
  });
  return {
    demo: true,
    target: 75,
    setup: { name: 'Semester 5, CSE-A' },
    today: {
      date: today,
      events: [],
      nextDay: null,
      classes: DEMO_DAY.map(([id, sid, start, end, room, type, status, lock]) => ({
        id,
        subjectId: sid,
        name: subj(sid).name,
        code: subj(sid).code,
        color: subj(sid).color,
        start,
        end,
        room,
        type,
        status: status || 'pending',
        lock: lock || null,
      })),
    },
    week,
    days,
    events: [
      { id: 'e1', title: 'Quiz 1, Database Systems', type: 'quiz', startDate: toIso(addDays(now, 5)), endDate: toIso(addDays(now, 5)) },
      { id: 'e2', title: 'Diwali break', type: 'holiday', startDate: toIso(addDays(now, 9)), endDate: toIso(addDays(now, 12)) },
      { id: 'e3', title: 'Mid-sem exams begin', type: 'exam', startDate: toIso(addDays(now, 16)), endDate: toIso(addDays(now, 16)) },
    ],
    official: {
      joined: true,
      joinable: null,
      unread: 3,
      updates: [
        { id: 'u1', summary: "Your CR cancelled today's DBMS lecture. Your timetable is already updated.", status: 'applied' },
        { id: 'u2', summary: 'Quiz 1 for Database Systems was added to your calendar.', status: 'applied' },
        { id: 'u3', summary: 'Computer Networks lab moved to 12:00. Review and accept.', status: 'pending' },
      ],
    },
    cr: false,
  };
};

const demoRemaining = () => {
  const bySubject = {};
  DEMO_WEEK.flat().forEach((sid) => {
    bySubject[sid] = (bySubject[sid] || 0) + DEMO_WEEKS_LEFT;
  });
  return { status: 'ready', bySubject };
};

export const useDemo = () => {
  const base = useMemo(demoBase, []);
  const remaining = useMemo(demoRemaining, []);
  const [marks, setMarks] = useState({ d1: 'present' });
  const [read, setRead] = useState(false);
  return useMemo(() => {
    const classes = base.today.classes.map((c) => (c.lock ? c : { ...c, status: marks[c.id] || 'pending' }));
    const subjects = DEMO_SUBJECTS.map((s) => {
      let { att, held } = s;
      classes
        .filter((c) => c.subjectId === s.id)
        .forEach((c) => {
          if (c.status === 'present') {
            att++;
            held++;
          } else if (c.status === 'absent') held++;
        });
      return { ...s, att, held, pct: (att / held) * 100, target: 75 };
    });
    const att = subjects.reduce((a, s) => a + s.att, 0);
    const held = subjects.reduce((a, s) => a + s.held, 0);
    return {
      vm: {
        ...base,
        today: { ...base.today, classes, nextClass: classes.find((c) => c.status === 'pending') || null },
        att: { att, held, pct: (att / held) * 100, subjects },
        official: {
          ...base.official,
          unread: read ? 0 : 3,
          updates: base.official.updates.map((u) => (read ? { ...u, read: true } : u)),
        },
      },
      remaining,
      mark: async (c, s) => setMarks((m) => ({ ...m, [c.id]: m[c.id] === s ? undefined : s })),
      bulkMarkToday: async (status) =>
        setMarks((m) => {
          const next = { ...m };
          base.today.classes.forEach((c) => {
            if (!c.lock && (!next[c.id] || next[c.id] === 'pending')) next[c.id] = status;
          });
          return next;
        }),
      readAll: async () => setRead(true),
      loadDay: null,
      note: '',
      reload: () => {},
    };
  }, [base, marks, read, remaining]);
};

const HOME_VM_KEY = 'home:vm';
const HOME_FOCUS_FRESH_MS = 20000;

const isCurrentDayVm = (vm) =>
  Boolean(vm?.today?.date && vm.today.date === todayInZone(vm?.setup?.timezone));

export const useLive = (enabled) => {
  const rawInitial = enabled ? getCached(HOME_VM_KEY)?.value || null : null;
  const initialVm = isCurrentDayVm(rawInitial) ? rawInitial : null;
  const [st, setSt] = useState({
    loading: Boolean(enabled && !initialVm),
    syncing: false,
    offline: false,
    vm: initialVm,
    noSetup: false,
    hasSetups: Boolean(initialVm),
    setupsCount: initialVm ? 1 : 0,
    archivedCount: 0,
    activatableCount: initialVm ? 1 : 0,
    redirectTo: '',
    error: '',
  });
  const [note, setNote] = useState('');
  const vmRef = useRef(null);
  const noSetupRef = useRef(false);
  const staleInvalidatedRef = useRef(false);
  const fetchedInRuntimeRef = useRef(false);
  const lastFetchedAtRef = useRef(0);
  const aliveRef = useRef(true);
  const seqRef = useRef(0);
  vmRef.current = st.vm;
  noSetupRef.current = st.noSetup;
  const queue = useOfflineQueue(st.vm?.setup?._id);

  useEffect(() => {
    aliveRef.current = true;
    if (enabled && !vmRef.current && !noSetupRef.current && !staleInvalidatedRef.current) {
      hydrateCached(HOME_VM_KEY).then((entry) => {
        if (aliveRef.current && isCurrentDayVm(entry?.value) && !vmRef.current && !noSetupRef.current && !staleInvalidatedRef.current) {
          setSt((p) => ({
            ...p,
            loading: false,
            vm: entry.value,
            noSetup: false,
            hasSetups: true,
            setupsCount: 1,
            archivedCount: 0,
            activatableCount: 1,
            redirectTo: '',
            error: '',
          }));
        }
      });
    }
    return () => {
      aliveRef.current = false;
    };
  }, [enabled]);

  const load = useCallback(async ({ force = false } = {}) => {
    if (
      !force &&
      fetchedInRuntimeRef.current &&
      Date.now() - lastFetchedAtRef.current < HOME_FOCUS_FRESH_MS &&
      vmRef.current &&
      isCurrentDayVm(vmRef.current)
    ) {
      return;
    }
    const mine = ++seqRef.current;
    setSt((p) => ({ ...p, loading: !p.vm, syncing: true, error: '' }));
    try {
      await flushOfflineQueue().catch(() => {});
      const resolved = await resolveActiveSetup();
      if (!aliveRef.current || mine !== seqRef.current) return;
      staleInvalidatedRef.current = false;
      if (resolved.noSetup || !resolved.setup) {
        return setSt({
          loading: false,
          vm: null,
          noSetup: true,
          hasSetups: resolved.hasSetups,
          setupsCount: resolved.setupsCount ?? (resolved.hasSetups ? 1 : 0),
          archivedCount: resolved.archivedCount ?? 0,
          activatableCount: resolved.activatableCount ?? 0,
          redirectTo: resolved.redirectTo,
          error: '',
        });
      }
      const setup = resolved.setup;
      const id = setup._id;
      const todayGuess = todayInZone(setup.timezone);
      const todayAnchor = new Date(`${todayGuess}T00:00:00`);
      const backlogFrom = toIso(addDays(todayAnchor, -7));
      const backlogTo = toIso(addDays(todayAnchor, -1));

      let bundled = await homeApi.bundle(id);
      if (!aliveRef.current || mine !== seqRef.current) return;

      let t;
      let weekRes;
      let attRes;
      let evList;
      let status;
      let rolesList;
      let backlogRaw;
      let extra;
      let joined;

      if (bundled && bundled.today && bundled.attendance) {
        t = bundled.today;
        weekRes = bundled.week;
        attRes = bundled.attendance;
        evList = bundled.events || [];
        status = bundled.official;
        rolesList = bundled.roles || [];
        backlogRaw = bundled.backlog || [];
        joined = Boolean(status?.joined ?? status?.isJoined ?? setup.officialScheduleId);
        extra = joined ? bundled.updates || [] : bundled.joinable || [];
      } else {
        const guessJoined = Boolean(setup.officialScheduleId);
        const r = await Promise.allSettled([
          homeApi.today(id),
          homeApi.week(id),
          homeApi.attendance(id),
          homeApi.events(id),
          homeApi.official(id),
          homeApi.roles(),
          occurrencesApi.range(id, { from: backlogFrom, to: backlogTo }),
          guessJoined ? homeApi.updates(id) : homeApi.joinable(id),
        ]);
        if (!aliveRef.current || mine !== seqRef.current) return;
        const ok = (i) => (r[i].status === 'fulfilled' ? r[i].value : null);
        if (r.slice(0, 3).every((x) => x.status === 'rejected')) throw r[0].reason;

        t = ok(0);
        weekRes = ok(1);
        attRes = ok(2);
        evList = ok(3) || [];
        status = ok(4);
        rolesList = ok(5) || [];
        backlogRaw = occList(ok(6));
        joined = Boolean(status?.joined ?? status?.isJoined ?? setup.officialScheduleId);
        extra =
          joined === guessJoined
            ? ok(7) || []
            : await (joined ? homeApi.updates(id) : homeApi.joinable(id)).catch(() => []);
        if (!aliveRef.current || mine !== seqRef.current) return;
      }

      if (t) setCached(`setup:${id}:today`, t, { persist: true });
      if (attRes) setCached(`setup:${id}:overview:false`, attRes, { persist: true });

      const target = setup.targetPercentage ?? 75;
      const updates = joined ? extra : [];
      const liveTodayIso = t?.date ? String(t.date).slice(0, 10) : todayGuess;

      const backlogByDate = new Map();
      for (const rawOcc of backlogRaw) {
        const d = occDate(rawOcc);
        if (!d || d >= liveTodayIso || d < toIso(addDays(new Date(`${liveTodayIso}T00:00:00`), -7))) continue;
        const occ = normOcc(rawOcc);
        if (!isVisibleClass(occ, setup, d) || occ.status !== 'pending' || occ.lock) continue;
        if (!backlogByDate.has(d)) backlogByDate.set(d, []);
        backlogByDate.get(d).push(occ);
      }
      const backlog = [...backlogByDate.entries()]
        .map(([date, classes]) => ({ date, classes: classes.sort((a, b) => String(a.start).localeCompare(String(b.start))) }))
        .sort((a, b) => b.date.localeCompare(a.date));

      const nextVm = {
        demo: false,
        target,
        setup,
        today: t && {
          ...t,
          classes: (t.classes || []).map(normOcc).filter((c) => isVisibleClass(c, setup, t.date)),
          nextClass: t.nextClass ? normOcc(t.nextClass) : null,
        },
        week: normDays(weekRes, setup),
        days: normDays(weekRes, setup),
        att: attRes && normAttendance(attRes, target),
        events: (evList || []).map(normEvent),
        backlog,
        official: {
          joined,
          joinable: joined ? null : extra[0] || null,
          updates,
          unread: updates.filter((u) => !u.readAt).length,
        },
        cr: (rolesList || []).some((x) => x.status === 'active'),
      };
      updateBaseSnapshot(id, {
        setup,
        events: evList || [],
        ...(attRes ? { overview: attRes } : {}),
      });
      if (t?.classes) {
        recordOccurrencesInBase(id, [{ date: liveTodayIso, classes: t.classes }]);
      }
      if (Array.isArray(weekRes?.days)) {
        recordOccurrencesInBase(id, weekRes.days);
      }
      setCached(HOME_VM_KEY, nextVm, { persist: true });
      syncHomeWidget(id);
      scheduleReminderSync(id);
      fetchedInRuntimeRef.current = true;
      lastFetchedAtRef.current = Date.now();
      setSt((p) => ({
        loading: false,
        syncing: false,
        offline: false,
        noSetup: false,
        hasSetups: true,
        redirectTo: '',
        error: '',
        vm: isSameSnapshot(p.vm, nextVm) ? p.vm : nextVm,
      }));
    } catch (e) {
      if (!aliveRef.current || mine !== seqRef.current) return;
      const offlineHit = isNetworkOfflineError(e);
      let fallbackVm = vmRef.current && !staleInvalidatedRef.current ? vmRef.current : null;
      if (offlineHit && !fallbackVm) {
        const cachedSetup = getCached('activeSetup')?.value?.setup || (await hydrateCached('activeSetup'))?.value?.setup;
        const base = cachedSetup?._id ? await hydrateBaseSnapshot(cachedSetup._id) : null;
        if (base?.setup || cachedSetup) {
          const sid = (base?.setup || cachedSetup)._id;
          const proj = projectSetupState(sid, base || { setup: cachedSetup }, getOutboxItems(sid));
          const setupObj = proj.setup || cachedSetup;
          const todayIso = todayInZone(setupObj?.timezone);
          const weekDates = Object.keys(proj.daysByDate || {}).sort().slice(0, 7);
          const weekArr = weekDates.map((d) => ({
            date: d,
            isToday: d === todayIso,
            classes: (proj.daysByDate[d] || []).map(normOcc),
          }));
          const todayClasses = (proj.daysByDate[todayIso] || []).map(normOcc);
          fallbackVm = {
            demo: false,
            target: setupObj?.targetPercentage ?? 75,
            setup: setupObj,
            today: { date: todayIso, isToday: true, classes: todayClasses, nextClass: null },
            week: weekArr,
            days: weekArr,
            att: proj.overview && normAttendance(proj.overview, setupObj?.targetPercentage ?? 75),
            events: (proj.events || []).map(normEvent),
            backlog: [],
            official: { joined: Boolean(setupObj?.officialScheduleId), joinable: null, updates: [], unread: 0 },
            cr: false,
          };
        }
      }
      if (!aliveRef.current || mine !== seqRef.current) return;
      setSt((p) => ({
        ...p,
        vm: fallbackVm,
        loading: false,
        syncing: false,
        offline: offlineHit,
        error: fallbackVm ? '' : msg(e, 'Could not load your home page'),
      }));
    }
  }, []);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  useOnReconnect(() => {
    if (enabled) load();
  });

  useEffect(() => {
    if (!enabled) return undefined;
    return subscribeCacheInvalidation((prefix) => {
      if (prefix === '*' || prefix === 'activeSetup') {
        staleInvalidatedRef.current = true;
        if (aliveRef.current) load({ force: true });
      }
    });
  }, [enabled, load]);

  const loadDay = useCallback(async (date) => {
    const sid = vmRef.current?.setup?._id;
    const setup = vmRef.current?.setup;
    if (!sid) throw new Error('No setup');
    const got = await fetchDay(sid, date, setup);
    setSt((p) => (p.vm ? { ...p, vm: { ...p.vm, days: mergeDays(got, p.vm.days) } } : p));
    return got.find((d) => d.date === date);
  }, []);

  const patch = (id, status, c, dAtt = 0, dHeld = 0, dLeft = 0) =>
    setSt((p) => {
      if (!p.vm) return p;
      const mapClasses = (list = []) => list.map((x) => (x.id === id ? { ...x, status } : x));
      const nextClasses = mapClasses(p.vm.today?.classes);
      const nextDays = (p.vm.days || []).map((d) => ({
        ...d,
        classes: mapClasses(d.classes),
      }));
      let nextAtt = p.vm.att;
      if (nextAtt && (dAtt || dHeld || dLeft) && c) {
        const sid = String(c.subjectId ?? '');
        const nextBase = shiftCounts(nextAtt, dAtt, dHeld, dLeft);
        nextAtt = {
          ...nextBase,
          subjects: (nextAtt.subjects || []).map((s) => {
            const match =
              (sid && String(s.id ?? s._id ?? '') === sid) ||
              (s.code && c.code && s.code === c.code) ||
              (s.name && c.name && s.name === c.name);
            return match ? shiftCounts(s, dAtt, dHeld, dLeft) : s;
          }),
        };
      }
      return {
        ...p,
        vm: {
          ...p.vm,
          today: p.vm.today ? { ...p.vm.today, classes: nextClasses } : p.vm.today,
          days: nextDays,
          att: nextAtt,
        },
      };
    });

  const markSeqRef = useRef({});

  const mark = async (c, status, override = false) => {
    const curVm = vmRef.current;
    const sid = curVm?.setup?._id;
    if (!sid) return;
    const prevStatus = c.status || 'pending';
    const clearing = prevStatus === status;
    const nextStatus = clearing ? 'pending' : status;
    const todayIso = curVm?.today?.date || todayInZone(curVm?.setup?.timezone);
    const classDate = c.date || todayIso;
    const rawDelta = statusDelta(prevStatus, nextStatus, c.attendanceUnits || 1);
    const dAtt = rawDelta.dAtt;
    const dHeld = rawDelta.dHeld;
    const dLeft = classDate >= todayIso ? rawDelta.dLeft : 0;
    const mySeq = (markSeqRef.current[c.id] || 0) + 1;
    markSeqRef.current[c.id] = mySeq;
    triggerMarkHaptic();
    scheduleReminderSync(sid);
    syncHomeWidget(sid);

    const persistPatchedVm = (nextStatusVal, isOff = true) => {
      setSt((p) => {
        if (!p.vm) return p;
        const nextBacklog =
          nextStatusVal !== 'pending'
            ? (p.vm.backlog || [])
                .map((grp) => ({ ...grp, classes: (grp.classes || []).filter((x) => x.id !== c.id) }))
                .filter((grp) => grp.classes.length > 0)
            : p.vm.backlog;
        const nextVm = { ...p.vm, backlog: nextBacklog };
        setCached(HOME_VM_KEY, nextVm, { persist: true });
        syncHomeWidget(sid);
        scheduleReminderSync(sid);
        return { ...p, offline: isOff ? true : p.offline, vm: nextVm };
      });
    };

    const queueMarkNow = (isOff) => {
      enqueueOfflineMark({
        setupId: sid,
        occurrenceId: c.id,
        status: nextStatus,
        override,
        date: classDate,
        subjectId: c.subjectId,
        ruleId: c.recurringRuleId || c.ruleId || '',
        startTime: c.start || '',
        className: c.name || c.code || '',
        attendanceUnits: c.attendanceUnits || 1,
        prevStatus,
      });
      persistPatchedVm(nextStatus, isOff);
    };

    setNote('');
    const prevBacklog = curVm.backlog;
    patch(c.id, nextStatus, c, dAtt, dHeld, dLeft);

    const isLocalOcc = String(c.id).startsWith('pred:') || String(c.id).startsWith('temp:');
    if (getNetworkOffline() || isLocalOcc) {
      queueMarkNow(getNetworkOffline());
      if (!getNetworkOffline()) {
        flushOfflineQueue().catch(() => {});
      }
      return;
    }

    try {
      await (clearing ? homeApi.clear(sid, c.id) : homeApi.mark(sid, c.id, status, override));
      if (markSeqRef.current[c.id] !== mySeq) return;
      const [a, w] = await Promise.all([homeApi.attendance(sid), homeApi.week(sid).catch(() => null)]);
      if (markSeqRef.current[c.id] !== mySeq) return;
      setSt((p) => {
        if (!p.vm) return p;
        const wDays = w ? normDays(w, p.vm.setup) : null;
        const refreshedToday = wDays?.find((d) => d.date === p.vm.today?.date);
        const nextBacklog =
          nextStatus !== 'pending'
            ? (p.vm.backlog || [])
                .map((grp) => ({ ...grp, classes: (grp.classes || []).filter((x) => x.id !== c.id) }))
                .filter((grp) => grp.classes.length > 0)
            : p.vm.backlog;
        const nextVm = {
          ...p.vm,
          today: refreshedToday ? { ...p.vm.today, classes: refreshedToday.classes } : p.vm.today,
          att: normAttendance(a, p.vm.target),
          week: wDays || p.vm.week,
          days: wDays ? mergeDays(p.vm.days, wDays) : p.vm.days,
          backlog: nextBacklog,
        };
        setCached(HOME_VM_KEY, nextVm, { persist: true });
        syncHomeWidget(sid);
        scheduleReminderSync(sid);
        return { ...p, offline: false, vm: nextVm };
      });
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        queueMarkNow(true);
        return;
      }
      if (markSeqRef.current[c.id] === mySeq) {
        patch(c.id, prevStatus, c, -dAtt, -dHeld, -dLeft);
        setSt((p) => (p.vm ? { ...p, vm: { ...p.vm, backlog: prevBacklog } } : p));
        setNote(msg(e));
      }
    }
  };

  const bulkMarkToday = useCallback(async (status) => {
    const cur = vmRef.current;
    const sid = cur?.setup?._id;
    if (!sid || !cur?.today?.classes) return;
    const pendingClasses = cur.today.classes.filter((c) => (!c.status || c.status === 'pending') && !c.lock);
    const pendingIds = pendingClasses.map((c) => c.id);
    if (!pendingIds.length) return;
    triggerMarkHaptic();
    const todayIso = cur?.today?.date || todayInZone(cur?.setup?.timezone);

    setNote('');
    const applied = [];
    for (const item of pendingClasses) {
      const rawDelta = statusDelta(item.status || 'pending', status, item.attendanceUnits || 1);
      const dLeft = (item.date || todayIso) >= todayIso ? rawDelta.dLeft : 0;
      patch(item.id, status, item, rawDelta.dAtt, rawDelta.dHeld, dLeft);
      applied.push({ item, dAtt: rawDelta.dAtt, dHeld: rawDelta.dHeld, dLeft });
    }

    const queueAllOffline = () => {
      for (const { item } of applied) {
        enqueueOfflineMark({
          setupId: sid,
          occurrenceId: item.id,
          status,
          date: item.date || todayIso,
          subjectId: item.subjectId,
          ruleId: item.recurringRuleId || item.ruleId || '',
          startTime: item.start || '',
          className: item.name || item.code || '',
          attendanceUnits: item.attendanceUnits || 1,
          prevStatus: item.status || 'pending',
        });
      }
      setSt((p) => {
        if (!p.vm) return p;
        setCached(HOME_VM_KEY, p.vm, { persist: true });
        return { ...p, offline: getNetworkOffline() ? true : p.offline };
      });
    };

    const hasLocalOnly = pendingIds.some((id) => String(id).startsWith('pred:') || String(id).startsWith('temp:'));
    if (getNetworkOffline() || hasLocalOnly) {
      queueAllOffline();
      if (!getNetworkOffline()) flushOfflineQueue().catch(() => {});
      return;
    }

    try {
      await homeApi.bulkMark(sid, { occurrenceIds: pendingIds, status });
      const [t, a, w] = await Promise.all([
        homeApi.today(sid),
        homeApi.attendance(sid),
        homeApi.week(sid).catch(() => null),
      ]);
      setSt((p) => {
        if (!p.vm) return p;
        const nextVm = {
          ...p.vm,
          today: t
            ? {
                ...t,
                classes: (t.classes || []).map(normOcc).filter((c) => isVisibleClass(c, p.vm.setup, t.date)),
                nextClass: t.nextClass ? normOcc(t.nextClass) : null,
              }
            : p.vm.today,
          att: a ? normAttendance(a, p.vm.target) : p.vm.att,
          week: w ? normDays(w, p.vm.setup) : p.vm.week,
          days: w ? mergeDays(p.vm.days, normDays(w, p.vm.setup)) : p.vm.days,
        };
        setCached(HOME_VM_KEY, nextVm, { persist: true });
        syncHomeWidget(sid);
        scheduleReminderSync(sid);
        return { ...p, offline: false, vm: nextVm };
      });
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        queueAllOffline();
        return;
      }
      for (const { item, dAtt, dHeld, dLeft } of applied) {
        patch(item.id, item.status || 'pending', item, -dAtt, -dHeld, -dLeft);
      }
      setNote(msg(e));
    }
  }, []);

  useEffect(() => {
    if (queue.lastFlushedAt && enabled) {
      load({ force: true });
    }
  }, [queue.lastFlushedAt, enabled, load]);

  const readAll = async () => {
    try {
      await homeApi.readAll(st.vm.setup._id);
      setSt((p) => {
        if (!p.vm) return p;
        const nextVm = {
          ...p.vm,
          official: {
            ...p.vm.official,
            unread: 0,
            updates: p.vm.official.updates.map((u) => ({ ...u, readAt: u.readAt || true })),
          },
        };
        setCached(HOME_VM_KEY, nextVm, { persist: true });
        syncHomeWidget(p.vm.setup?._id);
        scheduleReminderSync(p.vm.setup?._id);
        return { ...p, vm: nextVm };
      });
    } catch (e) {
      setNote(msg(e));
    }
  };

  const vmWithQueue = useMemo(() => {
    if (!st.vm || !queue.items.length) return st.vm;
    const sid = st.vm.setup?._id;
    const hasStructural = queue.items.some((q) => q.kind && q.kind !== 'mark');
    if (hasStructural && sid) {
      const base = getBaseSnapshot(sid);
      if (base) {
        const proj = projectSetupState(sid, base, queue.items);
        const setupObj = proj.setup || st.vm.setup;
        const target = setupObj?.targetPercentage ?? st.vm.target;
        const todayIso = st.vm.today?.date || todayInZone(setupObj?.timezone);
        const mapDaysFromProj = (arr = []) =>
          arr.map((d) => ({
            ...d,
            classes: proj.daysByDate?.[d.date]
              ? proj.daysByDate[d.date].map(normOcc)
              : overlayQueuedMarksOnClasses(sid, d.classes, queue.items),
          }));
        return {
          ...st.vm,
          target,
          setup: setupObj,
          today: st.vm.today
            ? {
                ...st.vm.today,
                classes: proj.daysByDate?.[todayIso]
                  ? proj.daysByDate[todayIso].map(normOcc)
                  : overlayQueuedMarksOnClasses(sid, st.vm.today.classes, queue.items),
              }
            : st.vm.today,
          days: mapDaysFromProj(st.vm.days),
          week: mapDaysFromProj(st.vm.week),
          att: proj.overview ? normAttendance(proj.overview, target) : st.vm.att,
          events: (proj.events || []).map(normEvent),
        };
      }
    }
    return {
      ...st.vm,
      today: st.vm.today
        ? { ...st.vm.today, classes: overlayQueuedMarksOnClasses(sid, st.vm.today.classes, queue.items) }
        : st.vm.today,
      days: overlayQueuedMarksOnDays(sid, st.vm.days, queue.items),
      week: overlayQueuedMarksOnDays(sid, st.vm.week, queue.items),
    };
  }, [st.vm, queue.items]);

  return {
    ...st,
    vm: vmWithQueue,
    queuedCount: queue.count,
    flushing: queue.flushing,
    note,
    mark,
    bulkMarkToday,
    readAll,
    loadDay,
    reload: load,
  };
};
