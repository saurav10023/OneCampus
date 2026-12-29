import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CalendarClock,
  Check,
  ChevronDown,
  Clock,
  HelpCircle,
  Layers,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  User,
  X,
} from "lucide-react";
import { attendanceApi, errMsg, eventsApi, getCachedSetupOverview, occurrencesApi } from "../api/endpoints";
import { normAttendance, normOcc } from "../api/home";
import { getCached, isSameSnapshot, setCached } from "../lib/appCache";
import {
  enqueueOfflineMark,
  flushOfflineQueue,
  isBrowserOffline,
  isNetworkOfflineError,
  overlayQueuedMarksOnAttendance,
  overlayQueuedMarksOnClasses,
  useOfflineQueue,
} from "../lib/offlineQueue";
import { adviceOf, round1, shiftCounts, statusDelta } from "../lib/attendance";
import { addDays, dayLabel, isVisibleClass, todayInZone } from "../lib/dates";
import { useRemainingClasses } from "../lib/useRemainingClasses";
import { AttendanceClassRow, AdviceLine, MarkButtons, projectAttendance } from "../components/AttendanceClassRow";
import HolidayBanner, { FreeDayBanner, collectDayHolidays, isWeekendIso } from "../components/HolidayBanner";
import OfficialConnectPrompt from "../components/OfficialConnectPrompt";
import SetupEndedPrompt from "../components/SetupEndedPrompt";
import SyncStatusPill from "../components/SyncStatusPill";
import Ring from "../components/Ring";
import { Alert, Badge, Button, Card, EmptyState, Modal, PageHeader, cx } from "../components/Ui";
import { SkeletonCards } from "../components/Ux";

const DAY_MS = 86400000;
const isoUtc = (d) => d.toISOString().slice(0, 10);

const occList = (res) => {
  if (Array.isArray(res)) return res;
  for (const x of [res, res?.data, res?.data?.data]) {
    if (Array.isArray(x?.occurrences)) return x.occurrences;
  }
  return [];
};

const occDate = (o) => String(o?.date ?? o?.occurrenceDate ?? o?.day ?? "").slice(0, 10);

const normalizeDay = (res, setup = null) => ({
  date: res?.date || "",
  classes: (res?.classes || [])
    .map(normOcc)
    .filter((c) => isVisibleClass(c, setup, res?.date))
    .sort((a, b) => String(a.start || "").localeCompare(String(b.start || ""))),
});

export default function Dashboard() {
  const { setup, reload: reloadSetup } = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const setupId = setup._id;
  const target = setup.targetPercentage ?? 75;
  const liveTodayIso = todayInZone(setup.timezone);
  const dashExtraKey = `setup:${setupId}:dashboard:extra`;

  const [extraSnap] = useState(() => getCached(dashExtraKey)?.value || null);
  const [today, setToday] = useState(() => {
    const c = getCached(`setup:${setupId}:today`)?.value;
    if (c && c.date === liveTodayIso) {
      const norm = normalizeDay(c, setup);
      return { ...norm, classes: overlayQueuedMarksOnClasses(setupId, norm.classes) };
    }
    const cachedTodayFromRange =
      extraSnap?.recentDays?.[liveTodayIso]
        ? { date: liveTodayIso, classes: extraSnap.recentDays[liveTodayIso] }
        : extraSnap?.tomorrow?.date === liveTodayIso
        ? extraSnap.tomorrow
        : c || null;
    if (!cachedTodayFromRange) return null;
    const norm = normalizeDay(cachedTodayFromRange, setup);
    return { ...norm, classes: overlayQueuedMarksOnClasses(setupId, norm.classes) };
  });
  const [att, setAtt] = useState(() => {
    const c = getCachedSetupOverview(setupId, false);
    return c ? normAttendance(overlayQueuedMarksOnAttendance(setupId, c), target) : null;
  });
  const [tomorrow, setTomorrow] = useState(() => extraSnap?.tomorrow || null);
  const [backlog, setBacklog] = useState(() => extraSnap?.backlog || []);
  const [cancelledUpcoming, setCancelledUpcoming] = useState(() => extraSnap?.cancelledUpcoming || []);
  const [rangeCache, setRangeCache] = useState(() => extraSnap?.recentDays || {});
  const [events, setEvents] = useState(() => extraSnap?.events || []);
  const [dayOffset, setDayOffset] = useState(0);
  const [showTomorrow, setShowTomorrow] = useState(false);
  const [showTodayHolidayClasses, setShowTodayHolidayClasses] = useState(false);

  const [loading, setLoading] = useState(() => !today && !att);
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busyId, setBusyId] = useState("");
  const [bulkBusy, setBulkBusy] = useState("");
  const [inspect, setInspect] = useState(null);
  const [overrideTarget, setOverrideTarget] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);

  const aliveRef = useRef(true);
  const hasSnapshotRef = useRef(Boolean(today || att));
  const todayDateRef = useRef(today?.date || "");
  const todaySectionRef = useRef(null);
  const rowRefs = useRef({});
  hasSnapshotRef.current = Boolean(today || att);
  todayDateRef.current = today?.date || "";
  const queue = useOfflineQueue(setupId);

  useEffect(() => {
    if (searchParams.get("help") === "1") {
      setHelpOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("help");
      setSearchParams(next, { replace: true });
      return;
    }
    if (searchParams.get("focus") === "mark") {
      const t = setTimeout(() => {
        const firstPending = (today?.classes || []).find((c) => !c.lock && (!c.status || c.status === "pending"));
        const targetEl = (firstPending && rowRefs.current[firstPending.id]) || todaySectionRef.current;
        targetEl?.scrollIntoView?.({ behavior: "smooth", block: firstPending ? "center" : "start" });
      }, 120);
      const next = new URLSearchParams(searchParams);
      next.delete("focus");
      setSearchParams(next, { replace: true });
      return () => clearTimeout(t);
    }
  }, [searchParams, setSearchParams, today?.classes]);

  const remaining = useRemainingClasses(setup, {
    subjects: att?.subjects,
    enabled: Boolean(setupId),
  });

  const loadAll = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading((prev) => prev || !hasSnapshotRef.current);
      setSyncing(true);
      setError("");
      try {
        await flushOfflineQueue().catch(() => {});
        const todayIso = todayInZone(setup.timezone);
        const tomIso = addDays(todayIso, 1);
        const backFrom = addDays(todayIso, -7);
        const futTo = addDays(todayIso, 14);

        const [tRes, tomRes, aRes, rangeRes, evRes] = await Promise.allSettled([
          occurrencesApi.today(setupId),
          occurrencesApi.today(setupId, tomIso),
          attendanceApi.overview(setupId, false),
          occurrencesApi.range(setupId, { from: backFrom, to: futTo }),
          eventsApi.list(setupId),
        ]);

        if (!aliveRef.current) return;

        if (tRes.status === "fulfilled" && tRes.value) {
          setCached(`setup:${setupId}:today`, tRes.value, { persist: true });
          const nextToday = normalizeDay(tRes.value, setup);
          setToday((prev) => (isSameSnapshot(prev, nextToday) ? prev : nextToday));
        } else if (tRes.status === "rejected" && aRes.status === "rejected") {
          throw tRes.reason;
        }

        let nextTom = null;
        if (tomRes.status === "fulfilled" && tomRes.value) {
          nextTom = normalizeDay(tomRes.value, setup);
          setTomorrow((prev) => (isSameSnapshot(prev, nextTom) ? prev : nextTom));
        }

        if (aRes.status === "fulfilled" && aRes.value) {
          const nextAtt = normAttendance(aRes.value, target);
          setAtt((prev) => (isSameSnapshot(prev, nextAtt) ? prev : nextAtt));
        }

        let nextEvents = events;
        if (evRes.status === "fulfilled" && Array.isArray(evRes.value)) {
          nextEvents = evRes.value.map((e) => ({
            ...e,
            id: e._id || e.id,
            startDate: String(e.startDate || "").slice(0, 10),
            endDate: String(e.endDate || e.startDate || "").slice(0, 10),
          }));
          setEvents((prev) => (isSameSnapshot(prev, nextEvents) ? prev : nextEvents));
        }

        if (rangeRes.status === "fulfilled") {
          const allOccs = occList(rangeRes.value);
          const liveToday = tRes.status === "fulfilled" && tRes.value?.date ? String(tRes.value.date).slice(0, 10) : todayIso;
          const bMap = new Map();
          const cUpcoming = [];
          const byD = {};

          for (const raw of allOccs) {
            const d = occDate(raw);
            if (!d) continue;
            const o = normOcc(raw);
            if (!isVisibleClass(o, setup, d)) continue;
            if (!byD[d]) byD[d] = [];
            byD[d].push(o);

            if (d < liveToday && d >= addDays(liveToday, -7) && o.status === "pending" && !o.lock) {
              if (!bMap.has(d)) bMap.set(d, []);
              bMap.get(d).push(o);
            }
            if (d >= liveToday && d <= addDays(liveToday, 14) && o.status === "cancelled") {
              cUpcoming.push({ ...o, date: d });
            }
          }

          Object.values(byD).forEach((arr) => arr.sort((a, b) => String(a.start || "").localeCompare(String(b.start || ""))));
          const nextBacklog = [...bMap.entries()]
            .map(([date, classes]) => ({
              date,
              classes: classes.sort((a, b) => String(a.start || "").localeCompare(String(b.start || ""))),
            }))
            .sort((a, b) => b.date.localeCompare(a.date));
          const nextCancelled = cUpcoming.slice(0, 8);

          setRangeCache((prev) => (isSameSnapshot(prev, byD) ? prev : byD));
          setBacklog((prev) => (isSameSnapshot(prev, nextBacklog) ? prev : nextBacklog));
          setCancelledUpcoming((prev) => (isSameSnapshot(prev, nextCancelled) ? prev : nextCancelled));

          // Persist compact snapshot: tomorrow, backlog, cancelledUpcoming, and up to 3 recent day keys
          const recentKeys = [addDays(liveToday, -1), liveToday, addDays(liveToday, 1)];
          const recentDays = {};
          for (const rk of recentKeys) {
            if (byD[rk]) recentDays[rk] = byD[rk];
          }
          setCached(
            dashExtraKey,
            {
              cachedDate: liveToday,
              tomorrow: nextTom,
              backlog: nextBacklog,
              cancelledUpcoming: nextCancelled,
              recentDays,
              events: nextEvents,
            },
            { persist: true }
          );
        }
        setOffline(false);
      } catch (e) {
        if (!aliveRef.current) return;
        const offlineHit = isNetworkOfflineError(e);
        setOffline(offlineHit);
        if (!hasSnapshotRef.current || !offlineHit) {
          setError(errMsg(e, "Could not load today's classes"));
        }
      } finally {
        if (aliveRef.current) {
          setLoading(false);
          setSyncing(false);
        }
      }
    },
    [setupId, setup, target, dashExtraKey]
  );

  useEffect(() => {
    aliveRef.current = true;
    loadAll();
    const onFocus = () => loadAll({ silent: true });
    const onVis = () => {
      if (document.visibilityState === "visible") loadAll({ silent: true });
    };
    const midnightTimer = setInterval(() => {
      const liveDate = todayDateRef.current;
      if (liveDate && liveDate !== todayInZone(setup.timezone)) loadAll({ silent: true });
    }, 60000);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      aliveRef.current = false;
      clearInterval(midnightTimer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loadAll, setup.timezone]);

  const bySubject = useMemo(() => {
    const m = {};
    for (const s of att?.subjects || []) {
      const id = String(s.id ?? s._id ?? "");
      if (id) m[id] = s;
    }
    return m;
  }, [att]);

  const criticalSubjects = useMemo(
    () =>
      (att?.subjects || [])
        .filter((s) => s.held > 0 && (s.pct ?? (s.att / s.held) * 100) < (s.target ?? target))
        .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0)),
    [att, target]
  );

  const applyOptimistic = (c, nextStatus) => {
    const prevStatus = c.status || "pending";
    const rawDelta = statusDelta(prevStatus, nextStatus, c.attendanceUnits || 1);
    const liveToday = today?.date || todayInZone(setup.timezone);
    const classDate = c.date || liveToday;
    const dAtt = rawDelta.dAtt;
    const dHeld = rawDelta.dHeld;
    const dLeft = classDate >= liveToday ? rawDelta.dLeft : 0;

    setToday((prev) =>
      prev
        ? { ...prev, classes: prev.classes.map((x) => (x.id === c.id ? { ...x, status: nextStatus } : x)) }
        : prev
    );
    setTomorrow((prev) =>
      prev
        ? { ...prev, classes: prev.classes.map((x) => (x.id === c.id ? { ...x, status: nextStatus } : x)) }
        : prev
    );
    setRangeCache((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(next)) {
        next[k] = next[k].map((x) => (x.id === c.id ? { ...x, status: nextStatus } : x));
      }
      return next;
    });

    if (att && (dAtt || dHeld || dLeft)) {
      const sid = String(c.subjectId ?? "");
      setAtt((prev) => {
        if (!prev) return prev;
        const base = shiftCounts(prev, dAtt, dHeld, dLeft);
        return {
          ...base,
          subjects: (prev.subjects || []).map((s) =>
            String(s.id ?? s._id ?? "") === sid ? shiftCounts(s, dAtt, dHeld, dLeft) : s
          ),
        };
      });
    }
  };

  const handleMark = async (c, nextStatus, override = false) => {
    if (busyId) return;
    if (c.status === "cancelled" && !override) {
      setOverrideTarget({ c, nextStatus });
      return;
    }
    const prevStatus = c.status || "pending";
    const clearing = nextStatus === "pending" || prevStatus === nextStatus;
    const effectiveNext = clearing ? "pending" : nextStatus;

    setNote("");
    setBusyId(c.id);
    applyOptimistic(c, effectiveNext);

    if (effectiveNext !== "pending") {
      const list = today?.classes || [];
      const idx = list.findIndex((x) => x.id === c.id);
      const isPending = (x) => !x.lock && (!x.status || x.status === "pending");
      const nextPending =
        list.slice(idx + 1).find(isPending) || list.find((x) => x.id !== c.id && isPending(x));
      if (nextPending) {
        requestAnimationFrame(() => {
          rowRefs.current[nextPending.id]?.scrollIntoView?.({ behavior: "smooth", block: "center" });
        });
      }
    }

    const queueSingleOffline = () => {
      enqueueOfflineMark({
        setupId,
        occurrenceId: c.id,
        status: effectiveNext,
        date: c.date || today?.date || todayInZone(setup.timezone),
        subjectId: c.subjectId,
        attendanceUnits: c.attendanceUnits || 1,
        prevStatus,
      });
      setOffline(true);
      setNote("Saved offline — will sync automatically when you're back online.");
    };

    if (isBrowserOffline()) {
      queueSingleOffline();
      setBusyId("");
      return;
    }

    try {
      await (clearing
        ? occurrencesApi.clear(setupId, c.id)
        : occurrencesApi.mark(setupId, c.id, effectiveNext, override));
      await loadAll({ silent: true });
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        queueSingleOffline();
      } else {
        applyOptimistic({ ...c, status: effectiveNext }, prevStatus);
        setNote(errMsg(e, "Could not update attendance"));
      }
    } finally {
      setBusyId("");
    }
  };

  const handleBulkToday = async (status) => {
    const pendingClasses = (today?.classes || []).filter((c) => (!c.status || c.status === "pending") && !c.lock?.locked);
    const pendingIds = pendingClasses.map((c) => c.id);
    if (!pendingIds.length || bulkBusy) return;
    setBulkBusy(status);
    setNote("");

    const queueBulkOffline = () => {
      for (const item of pendingClasses) {
        applyOptimistic(item, status);
        enqueueOfflineMark({
          setupId,
          occurrenceId: item.id,
          status,
          date: item.date || today?.date || todayInZone(setup.timezone),
          subjectId: item.subjectId,
          attendanceUnits: item.attendanceUnits || 1,
          prevStatus: item.status || "pending",
        });
      }
      setOffline(true);
      setNote("Saved offline — will sync automatically when you're back online.");
    };

    if (isBrowserOffline()) {
      queueBulkOffline();
      setBulkBusy("");
      return;
    }

    try {
      await occurrencesApi.bulkMark(setupId, { occurrenceIds: pendingIds, status });
      await loadAll({ silent: true });
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        queueBulkOffline();
      } else {
        setNote(errMsg(e, "Could not mark all classes"));
      }
    } finally {
      setBulkBusy("");
    }
  };

  const todayIso = today?.date || todayInZone(setup.timezone);
  const pendingTodayCount = (today?.classes || []).filter((c) => (!c.status || c.status === "pending") && !c.lock?.locked).length;
  const totalBacklog = backlog.reduce((a, g) => a + g.classes.length, 0);

  const browseIso = isoUtc(new Date(new Date(`${todayIso}T00:00:00Z`).getTime() + dayOffset * DAY_MS));
  const browseClasses = rangeCache[browseIso] || [];
  const todayHolidays = useMemo(
    () => collectDayHolidays(events, todayIso, today?.classes || []),
    [events, todayIso, today?.classes]
  );
  const allTodayHolidayCancelled =
    todayHolidays.length > 0 &&
    (today?.classes?.length || 0) > 0 &&
    today.classes.every((c) => c.status === "cancelled");
  const tomorrowIso = tomorrow?.date || addDays(todayIso, 1);
  const tomorrowHolidays = useMemo(
    () => collectDayHolidays(events, tomorrowIso, tomorrow?.classes || []),
    [events, tomorrowIso, tomorrow?.classes]
  );
  const browseHolidays = useMemo(
    () => collectDayHolidays(events, browseIso, browseClasses),
    [events, browseIso, browseClasses]
  );

  const inspectLive = inspect
    ? [...(today?.classes || []), ...(tomorrow?.classes || []), ...browseClasses].find((x) => x.id === inspect.id) || inspect
    : null;
  const inspectSubject = inspectLive ? bySubject[String(inspectLive.subjectId ?? "")] : null;
  const inspectAdvice = inspectSubject
    ? adviceOf(inspectSubject, target, inspectLive.attendanceUnits || 1, remaining?.bySubject?.[String(inspectLive.subjectId ?? "")])
    : null;
  const inspectProj = inspectAdvice && inspectLive ? projectAttendance(inspectAdvice, inspectLive) : null;

  return (
    <div className="max-w-6xl mx-auto w-full min-w-0 overflow-x-hidden px-3 sm:px-6 lg:px-8 py-4 sm:py-8 space-y-4 sm:space-y-5">
      <PageHeader
        title="Today"
        subtitle={`${setup.name} · Target ${target}%`}
        status={
          <SyncStatusPill
            syncing={syncing}
            offline={offline}
            queuedCount={queue.count}
            flushing={queue.flushing}
            onRetry={() => loadAll({ silent: true })}
          />
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/setups/${setupId}`}
              className="inline-flex items-center gap-1.5 h-10 px-3 sm:px-4 rounded-xl bg-[color:var(--surface)] border border-[color:var(--line)] text-[13.5px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--inset)] transition-colors"
            >
              <SlidersHorizontal className="w-4 h-4 text-[color:var(--muted)]" />
              Setup
            </Link>
            <Button variant="glass" size="sm" onClick={() => loadAll()} className="h-10">
              <RefreshCw className={cx("w-4 h-4", loading && "animate-spin")} />
              Refresh
            </Button>
          </div>
        }
      />

      <OfficialConnectPrompt setup={setup} onJoined={() => { reloadSetup?.(); loadAll(); }} />
      <SetupEndedPrompt setup={setup} onArchived={() => reloadSetup?.()} onDeleted={() => reloadSetup?.()} />

      {error && <Alert type="error">{error}</Alert>}
      {note && <Alert type="error">{note}</Alert>}

      {loading ? (
        <SkeletonCards count={4} cols="lg:grid-cols-2" height="h-52" />
      ) : (
        <div className="space-y-5">
          {/* Top Summary Grid: Overall Ring + Critical Alerts */}
          {att && (
            <Card className="p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="shrink-0">
                    <Ring
                      value={att.pct ?? 0}
                      size={88}
                      stroke={8}
                      tone={att.pct == null ? "neutral" : att.pct >= target ? "green" : "amber"}
                      target={target}
                    >
                      <span className="text-[18px] font-bold text-[color:var(--ink)] tabular-nums">
                        {att.pct == null ? "–" : `${round1(att.pct)}%`}
                      </span>
                    </Ring>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)]">Overall attendance</p>
                    <p className="text-[19px] sm:text-[20px] font-bold text-[color:var(--ink)] tabular-nums mt-0.5">
                      {att.att ?? 0} / {att.held ?? 0} units
                    </p>
                    <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5">
                      {att.pct == null
                        ? "Mark classes below to start tracking."
                        : att.pct >= target
                          ? `Above your ${target}% target`
                          : `${round1(target - att.pct)}% below your ${target}% target`}
                    </p>
                  </div>
                </div>

                {criticalSubjects.length > 0 ? (
                  <Link
                    to="/attendance"
                    className="min-w-0 max-w-full sm:max-w-xs rounded-2xl bg-[color:var(--bad-bg)] border border-[color:var(--bad-line)] px-4 py-3 flex items-center gap-3 hover:brightness-95 transition-all"
                  >
                    <AlertTriangle className="w-5 h-5 text-[color:var(--bad-icon)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-bold text-[color:var(--bad-fg)]">
                        {criticalSubjects.length} subject{criticalSubjects.length === 1 ? "" : "s"} below {target}%
                      </p>
                      <p className="text-[12px] text-[color:var(--bad-fg)]/80 truncate">
                        {criticalSubjects.map((s) => `${s.name} (${round1(s.pct)}%)`).join(", ")}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[color:var(--bad-fg)] shrink-0" />
                  </Link>
                ) : (
                  <div className="min-w-0 rounded-2xl bg-[color:var(--ok-bg)] border border-[color:var(--ok-line)] px-4 py-3 flex items-center gap-2.5 text-[color:var(--ok-ink)]">
                    <ShieldCheck className="w-5 h-5 text-[color:var(--ok-icon)] shrink-0" />
                    <span className="text-[13.5px] font-semibold">All active subjects on track</span>
                  </div>
                )}
              </div>
            </Card>
          )}

          {/* Main 2-column grid on desktop: Today + Backlog/Tomorrow/Browse */}
          <div className="grid lg:grid-cols-12 gap-4 sm:gap-5 items-start">
            {/* Left: Today's classes + bulk catchup */}
            <div ref={todaySectionRef} className="lg:col-span-7 min-w-0 space-y-4 scroll-mt-24">
              <Card className="p-3.5 sm:p-5 space-y-4 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <h2 className="text-[18px] font-bold text-[color:var(--ink)]">Today&apos;s classes</h2>
                    <p className="text-[12.5px] text-[color:var(--muted)]">{dayLabel(todayIso, true)}</p>
                  </div>

                  {pendingTodayCount > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(bulkBusy)}
                        onClick={() => handleBulkToday("present")}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-xl bg-[color:var(--ok-btn)] text-white text-[12px] font-semibold hover:brightness-95 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {bulkBusy === "present" ? "Saving…" : `All present (${pendingTodayCount})`}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(bulkBusy)}
                        onClick={() => handleBulkToday("absent")}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-xl bg-[color:var(--bad-btn)] text-white text-[12px] font-semibold hover:brightness-95 disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        {bulkBusy === "absent" ? "Saving…" : "All absent"}
                      </button>
                    </div>
                  )}
                </div>

                <HolidayBanner
                  holidays={todayHolidays}
                  cancelledCount={allTodayHolidayCancelled ? today.classes.length : 0}
                  showClasses={showTodayHolidayClasses}
                  onToggleClasses={
                    allTodayHolidayCancelled
                      ? () => setShowTodayHolidayClasses((v) => !v)
                      : undefined
                  }
                />

                {!today || today.classes.length === 0 ? (
                  todayHolidays.length === 0 && (
                    <FreeDayBanner isToday isWeekend={isWeekendIso(todayIso)} />
                  )
                ) : (!allTodayHolidayCancelled || showTodayHolidayClasses) && (
                  <div className="space-y-2.5">
                    {today.classes.map((c) => {
                      const subj = bySubject[String(c.subjectId ?? "")];
                      const adv = subj
                        ? adviceOf(subj, target, c.attendanceUnits || 1, remaining?.bySubject?.[String(c.subjectId ?? "")])
                        : null;
                      return (
                        <div
                          key={c.id}
                          ref={(el) => {
                            if (el) rowRefs.current[c.id] = el;
                            else delete rowRefs.current[c.id];
                          }}
                          className="scroll-mt-24"
                        >
                          <AttendanceClassRow
                            c={c}
                            advice={adv}
                            busy={busyId === c.id}
                            onMark={handleMark}
                            onInspect={(item) => setInspect(item)}
                            onHelpPress={() => setHelpOpen(true)}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            {/* Right column: Unmarked backlog, Tomorrow, Browse 14 days, Coming up cancelled */}
            <div className="lg:col-span-5 min-w-0 space-y-4">
              {/* Unmarked Backlog (last 7 days) */}
              <Card className="p-3.5 sm:p-5 space-y-3 overflow-hidden">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <h3 className="text-[16px] font-bold text-[color:var(--ink)]">Unmarked backlog</h3>
                    <p className="text-[12px] text-[color:var(--muted)]">Last 7 days</p>
                  </div>
                  <Badge tone={totalBacklog > 0 ? "amber" : "green"}>
                    {totalBacklog > 0 ? `${totalBacklog} pending` : "All caught up"}
                  </Badge>
                </div>

                {backlog.length === 0 ? (
                  <p className="text-[13px] text-[color:var(--muted)]">
                    No unmarked classes left from the past 7 days.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {backlog.map((grp) => (
                      <Link
                        key={grp.date}
                        to="/calendar"
                        state={{ focusDate: grp.date }}
                        className="flex items-center justify-between gap-3 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] px-3.5 py-2.5 hover:border-[color:var(--line-strong)] transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">{dayLabel(grp.date)}</p>
                          <p className="text-[12px] text-[color:var(--muted)] truncate">
                            {grp.classes.map((c) => c.name).join(", ")}
                          </p>
                        </div>
                        <span className="shrink-0 text-[12px] font-bold text-[color:var(--accent-soft)]">
                          Mark {grp.classes.length} →
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>

              {/* Collapsible Tomorrow */}
              <Card className="p-4 sm:p-5">
                <button
                  type="button"
                  onClick={() => setShowTomorrow((v) => !v)}
                  aria-expanded={showTomorrow}
                  className="w-full flex items-center justify-between gap-2 text-left"
                >
                  <div>
                    <h3 className="text-[16px] font-bold text-[color:var(--ink)]">Tomorrow</h3>
                    <p className="text-[12px] text-[color:var(--muted)]">
                      {tomorrow?.classes?.length
                        ? `${tomorrow.classes.length} class${tomorrow.classes.length === 1 ? "" : "es"} scheduled`
                        : "No classes scheduled"}
                    </p>
                  </div>
                  <ChevronDown className={cx("w-4 h-4 text-[color:var(--muted)] transition-transform duration-200", showTomorrow && "rotate-180")} />
                </button>

                {showTomorrow && (
                  <div className="mt-3 pt-3 border-t border-[color:var(--line-soft)] space-y-2.5">
                    <HolidayBanner holidays={tomorrowHolidays} compact />
                    {!tomorrow?.classes?.length ? (
                      tomorrowHolidays.length === 0 && (
                        <FreeDayBanner compact label="Tomorrow" isWeekend={isWeekendIso(tomorrowIso)} />
                      )
                    ) : (
                      tomorrow.classes.map((c) => {
                        const subj = bySubject[String(c.subjectId ?? "")];
                        const adv = subj
                          ? adviceOf(subj, target, c.attendanceUnits || 1, remaining?.bySubject?.[String(c.subjectId ?? "")])
                          : null;
                        return (
                          <AttendanceClassRow
                            key={c.id}
                            c={c}
                            advice={adv}
                            busy={busyId === c.id}
                            onMark={handleMark}
                            onInspect={(item) => setInspect(item)}
                          />
                        );
                      })
                    )}
                  </div>
                )}
              </Card>

              {/* Browse 14 days */}
              <Card className="p-3.5 sm:p-5 space-y-3 overflow-hidden">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <h3 className="text-[16px] font-bold text-[color:var(--ink)]">Browse other days</h3>
                    <p className="text-[12px] text-[color:var(--muted)]">{dayLabel(browseIso, true)}</p>
                  </div>
                  <span className="text-[12px] font-bold text-[color:var(--accent-soft)] tabular-nums">
                    {dayOffset === 0 ? "Today" : dayOffset > 0 ? `+${dayOffset}d` : `${dayOffset}d`}
                  </span>
                </div>

                <input
                  type="range"
                  min={-7}
                  max={14}
                  value={dayOffset}
                  onChange={(e) => setDayOffset(Number(e.target.value))}
                  aria-label="Select day offset"
                  className="w-full accent-[color:var(--accent)] cursor-pointer"
                />

                <HolidayBanner holidays={browseHolidays} compact />

                {browseClasses.length === 0 ? (
                  browseHolidays.length === 0 && (
                    <FreeDayBanner compact isWeekend={isWeekendIso(browseIso)} />
                  )
                ) : (
                  <div className="space-y-2">
                    {browseClasses.slice(0, 5).map((c) => (
                      <div
                        key={c.id}
                        onClick={() => setInspect(c)}
                        className="cursor-pointer rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] px-3.5 py-2.5 flex items-center justify-between gap-2 hover:border-[color:var(--line-strong)]"
                      >
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-[color:var(--ink)] truncate">{c.name}</p>
                          <p className="text-[12px] text-[color:var(--muted)] tabular-nums">
                            {c.start} – {c.end}{c.room ? ` · ${c.room}` : ""}
                          </p>
                        </div>
                        <Badge tone={c.status === "present" ? "green" : c.status === "absent" ? "red" : "neutral"} className="capitalize shrink-0">
                          {c.status || "pending"}
                        </Badge>
                      </div>
                    ))}
                    <Link to="/calendar" state={{ focusDate: browseIso }} className="inline-block text-[12.5px] font-semibold text-[color:var(--accent-soft)] hover:underline pt-1">
                      Open {dayLabel(browseIso)} in Calendar →
                    </Link>
                  </div>
                )}
              </Card>

              {/* Upcoming Cancelled classes */}
              {cancelledUpcoming.length > 0 && (
                <Card className="p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Ban className="w-4 h-4 text-[color:var(--muted)]" />
                    <h3 className="text-[15px] font-bold text-[color:var(--ink)]">Cancelled coming up</h3>
                  </div>
                  <div className="space-y-2">
                    {cancelledUpcoming.map((c) => (
                      <div key={c.id} className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] px-3 py-2 text-[12.5px] min-w-0">
                        <p className="font-semibold text-[color:var(--ink)] break-words">{c.name}</p>
                        <p className="text-[color:var(--muted)] break-words">
                          {dayLabel(c.date)} · {c.start}
                          {c.cancelledBy?.title ? ` · ${c.cancelledBy.title}` : c.reason ? ` · ${c.reason}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inspect Class Modal */}
      <Modal open={Boolean(inspectLive)} onClose={() => setInspect(null)} title={inspectLive?.name || "Class details"}>
        {inspectLive && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[color:var(--ink)] tabular-nums">
                  <Clock className="w-4 h-4 text-[color:var(--accent-soft)]" />
                  {inspectLive.start || "--:--"} – {inspectLive.end || "--:--"}
                </span>
                <Badge tone="neutral" className="capitalize">{inspectLive.type || "lecture"}</Badge>
              </div>
              {inspectLive.room && (
                <p className="text-[13px] text-[color:var(--body)] flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[color:var(--muted)]" /> Room {inspectLive.room}
                </p>
              )}
              {inspectLive.professor && (
                <p className="text-[13px] text-[color:var(--body)] flex items-center gap-1.5">
                  <User className="w-4 h-4 text-[color:var(--muted)]" /> {inspectLive.professor}
                </p>
              )}
              {inspectLive.attendanceUnits > 1 && (
                <p className="text-[12.5px] text-[color:var(--muted)] inline-flex items-center gap-1.5">
                  <Layers className="w-4 h-4" /> Counts as {inspectLive.attendanceUnits} attendance units
                </p>
              )}
            </div>

            {inspectAdvice && (
              <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-[color:var(--muted)]">Subject attendance</span>
                  <span className="text-[18px] font-bold text-[color:var(--ink)] tabular-nums">
                    {inspectAdvice.attended}/{inspectAdvice.held}
                    {inspectAdvice.pct != null ? ` (${round1(inspectAdvice.pct)}%)` : ""}
                  </span>
                </div>
                <AdviceLine advice={inspectAdvice} />
              </div>
            )}

            {inspectLive.lock?.locked && (
              <Alert type="warning">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-4 h-4" /> Locked{inspectLive.lock.reason ? `: ${inspectLive.lock.reason}` : ""}
                </span>
              </Alert>
            )}

            <div>
              <p className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)] mb-2">Mark attendance</p>
              <MarkButtons
                status={inspectLive.status}
                locked={Boolean(inspectLive.lock?.locked)}
                busy={busyId === inspectLive.id}
                onMark={(st) => handleMark(inspectLive, st)}
                presentPct={inspectProj?.presentPct}
                absentPct={inspectProj?.absentPct}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Cancelled Override Confirmation */}
      <Modal
        open={Boolean(overrideTarget)}
        onClose={() => setOverrideTarget(null)}
        title="Cancelled class"
        footer={
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="glass" onClick={() => setOverrideTarget(null)}>Cancel</Button>
            <Button
              onClick={async () => {
                const t = overrideTarget;
                setOverrideTarget(null);
                if (t) await handleMark(t.c, t.nextStatus, true);
              }}
            >
              Mark anyway
            </Button>
          </div>
        }
      >
        <p className="text-[14px] text-[color:var(--body)] leading-relaxed">
          <strong>{overrideTarget?.c?.name}</strong> was cancelled
          {overrideTarget?.c?.cancelledBy?.title ? ` (${overrideTarget.c.cancelledBy.title})` : ""}. Override cancellation and mark{" "}
          <strong>{overrideTarget?.nextStatus}</strong>?
        </p>
      </Modal>

      {/* Help Modal */}
      <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="How marking works">
        <div className="space-y-3 text-[13.5px] text-[color:var(--body)] leading-relaxed">
          <p className="flex items-start gap-2">
            <HelpCircle className="w-4 h-4 text-[color:var(--accent-soft)] shrink-0 mt-0.5" />
            <span>
              <strong>Present / Absent</strong> updates your attended and held counts immediately. Numbers inside the buttons preview what your percentage becomes.
            </span>
          </p>
          <p>
            <strong>Don&apos;t count</strong> excludes that single class from both attended and held totals (useful if a class wasn&apos;t taken or didn&apos;t take roll).
          </p>
          <p>Tap an already-active button to undo your mark back to pending.</p>
        </div>
      </Modal>
    </div>
  );
}
