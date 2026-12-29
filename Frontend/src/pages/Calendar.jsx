import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useOutletContext, useSearchParams } from "react-router-dom";
import {
  AlertCircle, CalendarDays, CalendarRange, ChevronDown, ChevronLeft, ChevronRight,
  ClipboardList, Clock, GraduationCap, List, Pencil, Plus, RefreshCw, Sparkles,
  Sun, Trash2, ZoomIn, ZoomOut,
} from "lucide-react";
import { attendanceApi, errMsg, eventsApi, extraApi, getCachedSetupOverview, occurrencesApi, toDateInput } from "../api/endpoints";
import { normAttendance, normOcc } from "../api/home";
import { getCached, isSameSnapshot, setCached } from "../lib/appCache";
import { isNetworkOfflineError } from "../lib/offlineQueue";
import { adviceOf, round1 } from "../lib/attendance";
import { isVisibleClass, todayInZone } from "../lib/dates";
import { AttendanceClassRow, projectAttendance } from "../components/AttendanceClassRow";
import HolidayBanner, { FreeDayBanner, collectDayHolidays, isHolidayClass, isHolidayEvent, isWeekendIso } from "../components/HolidayBanner";
import { Alert, Badge, Button, Card, Field, Modal, PageHeader, cx } from "../components/Ui";
import { SkeletonCards } from "../components/Ux";
import SetupEndedPrompt from "../components/SetupEndedPrompt";
import SyncStatusPill from "../components/SyncStatusPill";

const DAY = 86400000;
const toUtc = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (t) => new Date(t).toISOString().slice(0, 10);
const addDays = (iso, n) => fromUtc(toUtc(iso) + n * DAY);
const dowMon = (iso) => (new Date(toUtc(iso)).getUTCDay() + 6) % 7;
const monthKey = (y, m) => `${y}-${String(m + 1).padStart(2, "0")}`;
const gridFor = (y, m) => {
  const first = `${monthKey(y, m)}-01`;
  const start = addDays(first, -dowMon(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};
const shiftMonth = (y, m, n) => {
  const t = new Date(Date.UTC(y, m + n, 1));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() };
};

const F_MONTH = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" });
const F_LONG = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
const F_WEEKDAY = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" });
const F_DM = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
const at = (f, iso) => f.format(new Date(toUtc(iso)));

const WEEK_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const VIEWS = [
  { key: "month", label: "Month", icon: CalendarDays },
  { key: "week", label: "Week", icon: CalendarRange },
  { key: "day", label: "Day", icon: Clock },
  { key: "agenda", label: "Agenda", icon: List },
  { key: "year", label: "Year", icon: Sparkles },
];

const occList = (res) => {
  if (Array.isArray(res)) return res;
  for (const x of [res, res?.data, res?.data?.data]) if (Array.isArray(x?.occurrences)) return x.occurrences;
  return [];
};
const occDate = (o) => String(o?.date ?? o?.occurrenceDate ?? o?.day ?? "").slice(0, 10);
const byStart = (a, b) => String(a.start || "").localeCompare(String(b.start || ""));
const mins = (t) => {
  const [h, m] = String(t || "0:0").split(":").map(Number);
  return h * 60 + (m || 0);
};

const normEv = (e) => {
  const start = toDateInput(e.startDate ?? e.date ?? e.start);
  const end = toDateInput(e.endDate ?? e.end) || start;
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

const EV = {
  holiday: { label: "Holiday", icon: Sun, dot: "bg-[color:var(--warn-solid)]", badge: "amber", pill: "bg-[color:var(--warn-bg)] border-[color:var(--warn-line)] text-[color:var(--warn-fg)]" },
  exam: { label: "Exam", icon: GraduationCap, dot: "bg-[color:var(--bad-solid)]", badge: "red", pill: "bg-[color:var(--bad-bg)] border-[color:var(--bad-line)] text-[color:var(--bad-fg)]" },
  quiz: { label: "Quiz", icon: ClipboardList, dot: "bg-[color:var(--info-solid)]", badge: "info", pill: "bg-[color:var(--info-bg)] border-[color:var(--info-line)] text-[color:var(--info-fg)]" },
  other: { label: "Event", icon: Sparkles, dot: "bg-[#8B5CF6]", badge: "violet", pill: "bg-[color:var(--violet-bg)] border-[color:var(--violet-line)] text-[color:var(--violet-fg)]" },
};
const evTone = (e) => EV[e.type] || EV.other;

const HOURS = Array.from({ length: 12 }, (_, i) => i + 8); // 08:00 -> 19:00

export default function Calendar() {
  const { setup, reload: reloadSetup } = useOutletContext();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const setupId = setup._id;
  const target = setup.targetPercentage ?? 75;
  const [today, setToday] = useState(() => todayInZone(setup.timezone));
  const focusDate = location.state?.focusDate;

  useEffect(() => {
    const syncToday = () => {
      const next = todayInZone(setup.timezone);
      setToday((prev) => (prev === next ? prev : next));
    };
    syncToday();
    const timer = setInterval(syncToday, 60000);
    const onVis = () => {
      if (document.visibilityState === "visible") syncToday();
    };
    window.addEventListener("focus", syncToday);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", syncToday);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [setup.timezone]);

  const initialDate = focusDate && /^\d{4}-\d{2}-\d{2}$/.test(focusDate) ? focusDate : today;
  const [cursor, setCursor] = useState(() => ({
    y: Number(initialDate.slice(0, 4)),
    m: Number(initialDate.slice(5, 7)) - 1,
  }));
  const [selected, setSelected] = useState(initialDate);
  const [showHolidayClasses, setShowHolidayClasses] = useState(false);
  useEffect(() => {
    setShowHolidayClasses(false);
  }, [selected]);
  const [view, setView] = useState(() => {
    const v = searchParams.get("view");
    return VIEWS.some((x) => x.key === v) ? v : "month";
  });
  const [zoom, setZoom] = useState(1);

  const initialMonthSnap = getCached(`setup:${setupId}:calendar:${monthKey(cursor.y, cursor.m)}`)?.value || null;
  const initialEvents = initialMonthSnap?.events || getCached(`setup:${setupId}:events`)?.value || [];
  const initialAtt = (() => {
    const c = getCachedSetupOverview(setupId, false);
    return c ? normAttendance(c, target) : null;
  })();

  const [occsByDate, setOccsByDate] = useState(() => initialMonthSnap?.occsByDate || {});
  const [events, setEvents] = useState(() => initialEvents);
  const [att, setAtt] = useState(() => initialAtt);
  const [erpSet, setErpSet] = useState(() => new Set(initialMonthSnap?.erpIds || []));
  const [loading, setLoading] = useState(() => !initialMonthSnap);
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busyId, setBusyId] = useState("");

  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [eventModal, setEventModal] = useState(null);
  const [eventBusy, setEventBusy] = useState(false);
  const [eventErr, setEventErr] = useState("");
  const [overrideTarget, setOverrideTarget] = useState(null);

  useEffect(() => {
    if (focusDate && /^\d{4}-\d{2}-\d{2}$/.test(focusDate)) {
      setSelected(focusDate);
      setCursor({ y: Number(focusDate.slice(0, 4)), m: Number(focusDate.slice(5, 7)) - 1 });
    }
  }, [focusDate]);

  const cells = useMemo(() => gridFor(cursor.y, cursor.m), [cursor.y, cursor.m]);

  const loadMonth = useCallback(async () => {
    const mKey = monthKey(cursor.y, cursor.m);
    const cacheKey = `setup:${setupId}:calendar:${mKey}`;
    const cachedSnap = getCached(cacheKey)?.value || null;
    if (cachedSnap) {
      setOccsByDate(cachedSnap.occsByDate || {});
      if (cachedSnap.events) setEvents(cachedSnap.events);
      if (cachedSnap.erpIds) setErpSet(new Set(cachedSnap.erpIds));
    }
    setLoading(!cachedSnap);
    setSyncing(true);
    setError("");
    try {
      const from = cells[0];
      const to = cells[cells.length - 1];
      const [occRes, evRes, attRes, exRes] = await Promise.all([
        occurrencesApi.range(setupId, { from, to }),
        eventsApi.list(setupId),
        attendanceApi.overview(setupId, false).catch(() => null),
        extraApi.list(setupId).catch(() => []),
      ]);

      const map = {};
      for (const raw of occList(occRes)) {
        const d = occDate(raw);
        if (!d) continue;
        const o = normOcc(raw);
        if (!isVisibleClass(o, setup, d)) continue;
        if (!map[d]) map[d] = [];
        map[d].push(o);
      }
      Object.values(map).forEach((arr) => arr.sort(byStart));

      const nextEvents = (evRes || []).map(normEv);
      const exArr = Array.isArray(exRes) ? exRes : exRes?.extraClasses || exRes?.items || [];
      const nextErpIds = exArr
        .filter((x) => (Number(x.attended) || 0) !== 0 || (Number(x.held) || 0) !== 0)
        .map((x) => String(x.subjectId?._id || x.subjectId || x.subject || ""));

      setOccsByDate((prev) => (isSameSnapshot(prev, map) ? prev : map));
      setEvents((prev) => (isSameSnapshot(prev, nextEvents) ? prev : nextEvents));
      if (attRes) {
        const nextAtt = normAttendance(attRes, target);
        setAtt((prev) => (isSameSnapshot(prev, nextAtt) ? prev : nextAtt));
      }
      setErpSet(new Set(nextErpIds));

      setCached(`setup:${setupId}:events`, nextEvents, { persist: true });
      // Persist up to 4 most recently viewed months per setup (LRU)
      setCached(
        cacheKey,
        { occsByDate: map, events: nextEvents, erpIds: nextErpIds },
        { persist: true, maxPrefixKeys: 4, prefixGroup: `setup:${setupId}:calendar:` }
      );
      setOffline(false);
    } catch (e) {
      const offlineHit = isNetworkOfflineError(e);
      setOffline(offlineHit);
      if (!cachedSnap || !offlineHit) {
        setError(errMsg(e, "Could not load calendar"));
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [cells, cursor.y, cursor.m, setupId, target, setup]);

  useEffect(() => {
    const wantedView = searchParams.get("view");
    if (wantedView && VIEWS.some((x) => x.key === wantedView)) {
      setView(wantedView);
    }
    const addType = searchParams.get("add");
    if (addType && ["holiday", "exam", "quiz", "other"].includes(addType)) {
      setEventErr("");
      setEventModal({
        mode: "new",
        title: "",
        type: addType,
        startDate: today,
        endDate: today,
        affectsClasses: addType === "holiday" || addType === "exam",
      });
      const next = new URLSearchParams(searchParams);
      next.delete("add");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, today]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  const bySubject = useMemo(() => {
    const m = {};
    for (const s of att?.subjects || []) {
      const id = String(s.id ?? s._id ?? "");
      if (id) m[id] = s;
    }
    return m;
  }, [att]);

  const eventsForDay = useCallback(
    (iso) => events.filter((e) => e.start <= iso && e.end >= iso),
    [events]
  );
  const classesForDay = useCallback((iso) => occsByDate[iso] || [], [occsByDate]);

  // Month stats
  const monthPrefix = monthKey(cursor.y, cursor.m);
  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let unmarked = 0;
    let oldestUnmarked = null;
    Object.entries(occsByDate).forEach(([d, list]) => {
      if (!d.startsWith(monthPrefix)) return;
      for (const c of list) {
        if (c.status === "present") present += 1;
        else if (c.status === "absent") absent += 1;
        else if (c.status === "pending" && d <= today && !c.lock?.locked) {
          unmarked += 1;
          if (!oldestUnmarked || d < oldestUnmarked) oldestUnmarked = d;
        }
      }
    });
    const monthEvents = events.filter((e) => e.end >= `${monthPrefix}-01` && e.start <= `${monthPrefix}-31`).length;
    return { present, absent, unmarked, oldestUnmarked, monthEvents };
  }, [events, monthPrefix, occsByDate, today]);

  const upNextEvents = useMemo(
    () =>
      events
        .filter((e) => e.end >= today)
        .sort((a, b) => a.start.localeCompare(b.start))
        .slice(0, 6),
    [events, today]
  );

  const weekDates = useMemo(() => {
    const start = addDays(selected, -dowMon(selected));
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [selected]);

  const handleMark = async (c, nextStatus, override = false) => {
    if (busyId) return;
    if (c.status === "cancelled" && !override) {
      setOverrideTarget({ c, nextStatus });
      return;
    }
    const prevStatus = c.status || "pending";
    const clearing = nextStatus === "pending" || prevStatus === nextStatus;
    const eff = clearing ? "pending" : nextStatus;

    setBusyId(c.id);
    setNote("");
    try {
      await (clearing ? occurrencesApi.clear(setupId, c.id) : occurrencesApi.mark(setupId, c.id, eff, override));
      await loadMonth();
    } catch (e) {
      setNote(errMsg(e, "Could not update attendance"));
    } finally {
      setBusyId("");
    }
  };

  const openNewEvent = (start = selected) => {
    setEventErr("");
    setEventModal({ mode: "new", title: "", type: "holiday", startDate: start, endDate: start, affectsClasses: true });
  };

  const saveEvent = async (e) => {
    e.preventDefault();
    if (!eventModal?.title.trim()) return setEventErr("Enter an event title.");
    if (eventModal.endDate < eventModal.startDate) return setEventErr("End date cannot be before start date.");
    setEventBusy(true);
    setEventErr("");
    try {
      const payload = {
        title: eventModal.title.trim(),
        type: eventModal.type,
        startDate: eventModal.startDate,
        endDate: eventModal.endDate,
        affectsClasses: Boolean(eventModal.affectsClasses),
      };
      if (eventModal.mode === "edit" && eventModal.id) {
        await eventsApi.update(setupId, eventModal.id, payload);
      } else {
        await eventsApi.create(setupId, payload);
      }
      setEventModal(null);
      await loadMonth();
    } catch (err) {
      setEventErr(errMsg(err, "Could not save event"));
    } finally {
      setEventBusy(false);
    }
  };

  const confirmDraft = async (id) => {
    setNote("");
    try {
      await eventsApi.confirm(setupId, id);
      await loadMonth();
    } catch (err) {
      setNote(errMsg(err, "Could not confirm event"));
    }
  };

  const deleteEvent = async (id) => {
    setNote("");
    try {
      await eventsApi.remove(setupId, id);
      await loadMonth();
    } catch (err) {
      setNote(errMsg(err, "Could not remove event"));
    }
  };

  const shiftNav = (dir) => {
    if (view === "month" || view === "agenda") {
      setCursor((c) => shiftMonth(c.y, c.m, dir));
    } else if (view === "week" || view === "day") {
      const next = addDays(selected, view === "week" ? dir * 7 : dir);
      setSelected(next);
      setCursor({ y: Number(next.slice(0, 4)), m: Number(next.slice(5, 7)) - 1 });
    } else if (view === "year") {
      setCursor((c) => ({ ...c, y: c.y + dir }));
    }
  };

  const selectDate = (iso, openMobileSheet = false) => {
    setSelected(iso);
    setCursor({ y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) - 1 });
    if (openMobileSheet && window.innerWidth < 1024) setDayModalOpen(true);
  };

  const dayClasses = classesForDay(selected);
  const dayEvents = eventsForDay(selected);

  const renderDayDetail = () => {
    const dayHolidays = collectDayHolidays(events, selected, dayClasses);
    const holidayActions = dayEvents.filter((e) => isHolidayEvent(e) && (e.draft || !e.official));
    const otherDayEvents = dayEvents.filter((e) => !isHolidayEvent(e));
    const allHolidayCancelled =
      dayHolidays.length > 0 &&
      dayClasses.length > 0 &&
      dayClasses.every((c) => c.status === "cancelled");

    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[12px] font-semibold text-[color:var(--accent-soft)]">
              {selected === today ? "Today" : at(F_WEEKDAY, selected)}
            </p>
            <h3 className="text-[19px] font-bold text-[color:var(--ink)]">{at(F_LONG, selected)}</h3>
          </div>
          <Button size="sm" variant="glass" onClick={() => openNewEvent(selected)}>
            <Plus className="w-3.5 h-3.5" /> Event
          </Button>
        </div>

        <HolidayBanner
          holidays={dayHolidays}
          cancelledCount={allHolidayCancelled ? dayClasses.length : 0}
          showClasses={showHolidayClasses}
          onToggleClasses={
            allHolidayCancelled ? () => setShowHolidayClasses((v) => !v) : undefined
          }
          footer={
            holidayActions.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {holidayActions.map((ev) => (
                  <div key={ev.id} className="inline-flex items-center gap-1 rounded-xl bg-[color:var(--surface)]/75 border border-amber-500/25 px-2 py-1 text-[11.5px]">
                    {holidayActions.length > 1 && <span className="font-semibold text-[color:var(--ink)] max-w-[120px] truncate">{ev.title}</span>}
                    {ev.draft && (
                      <button type="button" onClick={() => confirmDraft(ev.id)} className="h-6 px-2 rounded-lg bg-[color:var(--accent)] text-white text-[11px] font-semibold">
                        Confirm
                      </button>
                    )}
                    {!ev.official && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setEventModal({ mode: "edit", id: ev.id, title: ev.title, type: ev.type, startDate: ev.start, endDate: ev.end, affectsClasses: ev.affectsClasses })
                          }
                          aria-label={`Edit ${ev.title}`}
                          className="w-6 h-6 rounded-lg hover:bg-black/10 flex items-center justify-center text-[color:var(--ink)]"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button type="button" onClick={() => deleteEvent(ev.id)} aria-label={`Delete ${ev.title}`} className="w-6 h-6 rounded-lg hover:bg-black/10 flex items-center justify-center text-[color:var(--bad-fg)]">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ) : null
          }
        />

        {otherDayEvents.length > 0 && (
          <div className="space-y-2">
            {otherDayEvents.map((ev) => {
              const t = evTone(ev);
              const EvIcon = t.icon;
              return (
                <div key={ev.id} className={cx("rounded-2xl border p-3 space-y-2", t.pill)}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <EvIcon className="w-4 h-4 shrink-0" />
                      <span className="text-[13.5px] font-bold truncate">{ev.title}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {ev.draft && (
                        <button type="button" onClick={() => confirmDraft(ev.id)} className="h-6 px-2 rounded-lg bg-[color:var(--accent)] text-white text-[11px] font-semibold">
                          Confirm
                        </button>
                      )}
                      {!ev.official && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setEventModal({ mode: "edit", id: ev.id, title: ev.title, type: ev.type, startDate: ev.start, endDate: ev.end, affectsClasses: ev.affectsClasses })
                            }
                            aria-label="Edit event"
                            className="w-7 h-7 rounded-lg hover:bg-black/10 flex items-center justify-center"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => deleteEvent(ev.id)} aria-label="Delete event" className="w-7 h-7 rounded-lg hover:bg-black/10 flex items-center justify-center">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="text-[11.5px] opacity-85">
                    {t.label} · {ev.start === ev.end ? at(F_DM, ev.start) : `${at(F_DM, ev.start)} – ${at(F_DM, ev.end)}`}
                    {ev.draft ? " · Unconfirmed draft" : ""}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-2.5">
          <p className="text-[13px] font-semibold text-[color:var(--muted)]">Classes ({dayClasses.length})</p>
          {dayClasses.length === 0 ? (
            dayHolidays.length === 0 && (
              <FreeDayBanner isToday={selected === today} isWeekend={isWeekendIso(selected)} />
            )
          ) : (!allHolidayCancelled || showHolidayClasses) && (
            dayClasses.map((c) => {
              const subj = bySubject[String(c.subjectId ?? "")];
              const adv = subj ? adviceOf(subj, target, c.attendanceUnits || 1) : null;
              const hasErp = erpSet.has(String(c.subjectId ?? ""));
              return (
                <div key={c.id} className="space-y-1">
                  {hasErp && selected < today && (
                    <p className="text-[11.5px] text-[color:var(--warn-fg)] px-1 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      ERP-matched subject — manual backfill may shift your extra-class offset.
                    </p>
                  )}
                  <AttendanceClassRow c={c} advice={adv} busy={busyId === c.id} onMark={handleMark} />
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  const overrideSubject = overrideTarget?.c ? bySubject[String(overrideTarget.c.subjectId ?? "")] : null;
  const overrideAdvice = overrideSubject
    ? adviceOf(overrideSubject, target, overrideTarget?.c?.attendanceUnits || 1)
    : null;
  const overrideProj = overrideAdvice && overrideTarget?.c ? projectAttendance(overrideAdvice, overrideTarget.c) : null;

  // PART 2 (return statement) goes here
    const arrowCls =
    "w-10 h-10 shrink-0 rounded-full border border-[color:var(--line)] bg-[color:var(--inset)] text-[color:var(--ink)] flex items-center justify-center hover:bg-[color:var(--hover)] active:scale-95 transition";
  const zoomCls =
    "w-8 h-8 rounded-full flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--ink)] disabled:opacity-35";

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-4">
      <PageHeader
        title="Calendar"
        subtitle={`${setup.name} · Academic events and daily attendance`}
        status={<SyncStatusPill syncing={syncing} offline={offline} onRetry={loadMonth} />}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="glass" onClick={loadMonth}>
              <RefreshCw className={cx("w-4 h-4", loading && "animate-spin")} />
              Refresh
            </Button>
            <Button size="sm" onClick={() => openNewEvent(selected)}>
              <Plus className="w-4 h-4" />
              Add event
            </Button>
          </div>
        }
      />

      {error && <Alert type="error">{error}</Alert>}
      {note && <Alert type="error">{note}</Alert>}

      <SetupEndedPrompt setup={setup} onArchived={() => reloadSetup?.()} onDeleted={() => reloadSetup?.()} />

      {/* View selector + month navigator */}
      <Card className="p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center gap-1 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] p-1 overflow-x-auto w-fit max-w-full oc-noscroll">
          {VIEWS.map((v) => {
            const ViewIcon = v.icon;
            const on = view === v.key;
            return (
              <button
                key={v.key}
                type="button"
                onClick={() => setView(v.key)}
                className={cx(
                  "inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12.5px] font-semibold whitespace-nowrap transition-all",
                  on
                    ? "bg-[color:var(--surface)] text-[color:var(--ink)] sh-card border border-[color:var(--line)]"
                    : "text-[color:var(--muted)] hover:text-[color:var(--ink)]"
                )}
              >
                <ViewIcon className="w-3.5 h-3.5" />
                <span>{v.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-[1fr_auto_1fr] items-center gap-3 pt-3 border-t border-[color:var(--line-soft)]">
          <div className="col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 flex items-center justify-between sm:justify-center gap-2">
            <button type="button" onClick={() => shiftNav(-1)} aria-label="Previous" className={arrowCls}>
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setMonthPickerOpen(true)}
              className="min-w-0 flex-1 sm:flex-none sm:min-w-[200px] h-11 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 hover:bg-[color:var(--hover)]"
            >
              <span aria-live="polite" className="text-[18px] sm:text-[22px] font-bold tracking-tight text-[color:var(--ink)] truncate tabular-nums">
                {view === "year" ? cursor.y : at(F_MONTH, `${monthKey(cursor.y, cursor.m)}-01`)}
              </span>
              <ChevronDown className="w-4 h-4 shrink-0 text-[color:var(--muted)]" />
            </button>
            <button type="button" onClick={() => shiftNav(1)} aria-label="Next" className={arrowCls}>
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => selectDate(today)}
            className="justify-self-start sm:col-start-1 sm:row-start-1 h-9 px-4 rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[13px] font-semibold text-[color:var(--brand-fg)]"
          >
            Today
          </button>

          {(view === "month" || view === "week") && (
            <div className="justify-self-end sm:col-start-3 sm:row-start-1 inline-flex items-center rounded-full bg-[color:var(--inset)] border border-[color:var(--line)] p-0.5">
              <button type="button" aria-label="Zoom out" disabled={zoom <= 0.8} className={zoomCls}
                onClick={() => setZoom((z) => Math.max(0.8, Math.round((z - 0.15) * 100) / 100))}>
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button type="button" title="Reset zoom" onClick={() => setZoom(1)} className="px-2 text-[11.5px] font-bold text-[color:var(--ink)] tabular-nums">
                {Math.round(zoom * 100)}%
              </button>
              <button type="button" aria-label="Zoom in" disabled={zoom >= 1.5} className={zoomCls}
                onClick={() => setZoom((z) => Math.min(1.5, Math.round((z + 0.15) * 100) / 100))}>
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </Card>


      {loading && Object.keys(occsByDate).length === 0 ? (
        <SkeletonCards count={2} cols="lg:grid-cols-2" height="h-64" />
      ) : (
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 space-y-4 min-w-0">
            {view === "month" && (
              <Card className="p-3 sm:p-4 overflow-hidden">
                <div className="grid grid-cols-7 gap-1 mb-2 text-center">
                  {WEEK_NAMES.map((w) => (
                    <div key={w} className="text-[12px] font-semibold text-[color:var(--muted)] py-1">{w}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {cells.map((iso) => {
                    const inMonth = iso.startsWith(monthPrefix);
                    const isSel = iso === selected;
                    const isT = iso === today;
                    const dayEv = eventsForDay(iso);
                    const dayCl = classesForDay(iso);
                    const hasHoliday =
                      dayEv.some((e) => isHolidayEvent(e)) ||
                      (dayCl.length > 0 && dayCl.every((c) => isHolidayClass(c)));
                    const activeDayCl = hasHoliday ? [] : dayCl.filter((c) => c.status !== "cancelled");
                    const hasUnmarked = activeDayCl.some((c) => c.status === "pending" && iso <= today && !c.lock?.locked);

                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => selectDate(iso, true)}
                        style={{ minHeight: `${Math.round(64 * zoom)}px` }}
                        className={cx(
                          "rounded-xl border p-1.5 sm:p-2 flex flex-col items-start justify-between text-left transition-all relative overflow-hidden",
                          isSel
                            ? hasHoliday
                              ? "bg-amber-500/18 border-amber-500 ring-1 ring-amber-500/70"
                              : "bg-[color:var(--brand-bg)] border-[color:var(--accent-soft)] ring-1 ring-[color:var(--accent-soft)]"
                            : hasHoliday
                              ? "bg-amber-500/12 border-amber-500/35 hover:border-amber-500/60"
                              : isT
                                ? "bg-[color:var(--surface)] border-[color:var(--brand-ring)]"
                                : "bg-[color:var(--inset)]/70 border-[color:var(--line-soft)] hover:border-[color:var(--line-strong)]",
                          !inMonth && "opacity-45"
                        )}
                      >
                        <div className="w-full flex items-center justify-between gap-1">
                          <span className={cx("text-[12.5px] sm:text-[13.5px] font-bold tabular-nums", hasHoliday ? "text-amber-700 dark:text-amber-300" : isT ? "text-[color:var(--accent-soft)]" : "text-[color:var(--ink)]")}>
                            {Number(iso.slice(8, 10))}
                          </span>
                          {hasHoliday ? (
                            <Sun className="w-3.5 h-3.5 text-amber-500 dark:text-amber-300 shrink-0" aria-label="Holiday" />
                          ) : hasUnmarked ? (
                            <span className="w-2 h-2 rounded-full bg-[color:var(--warn-solid)]" title="Unmarked classes" />
                          ) : null}
                        </div>

                        <div className="w-full space-y-0.5 mt-1">
                          {dayEv.slice(0, 2).map((e) => (
                            <div
                              key={e.id}
                              className={cx(
                                "truncate rounded px-1 py-0.5 text-[10.5px] font-semibold border hidden sm:block",
                                isHolidayEvent(e)
                                  ? "bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-200"
                                  : evTone(e).pill
                              )}
                            >
                              {e.title}
                            </div>
                          ))}
                          {hasHoliday && (
                            <span className="block sm:hidden truncate rounded px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide bg-amber-500/20 text-amber-800 dark:text-amber-200 text-center">
                              Off
                            </span>
                          )}
                          <div className="flex flex-wrap items-center gap-0.5">
                            {!hasHoliday && dayEv.length > 0 && <span className={cx("w-1.5 h-1.5 rounded-full sm:hidden", evTone(dayEv[0]).dot)} />}
                            {activeDayCl.slice(0, 4).map((c) => (
                              <span
                                key={c.id}
                                className="w-1.5 h-1.5 rounded-full"
                                style={{
                                  backgroundColor:
                                    c.status === "present"
                                      ? "var(--ok-solid)"
                                      : c.status === "absent"
                                        ? "var(--bad-solid)"
                                        : c.color || "var(--accent-soft)",
                                }}
                              />
                            ))}
                            {activeDayCl.length > 0 && (
                              <span className="text-[10.5px] font-semibold text-[color:var(--muted)] ml-auto hidden sm:inline tabular-nums">{activeDayCl.length}c</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {view === "week" && (
              <Card className="p-3 sm:p-4 overflow-x-auto">
                <div className="min-w-[640px]">
                  <div className="grid grid-cols-[54px_repeat(7,minmax(0,1fr))] gap-1 mb-2">
                    <div />
                    {weekDates.map((iso) => {
                      const hasHoliday =
                        eventsForDay(iso).some((e) => isHolidayEvent(e)) ||
                        (classesForDay(iso).length > 0 && classesForDay(iso).every((c) => isHolidayClass(c)));
                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => selectDate(iso, true)}
                          className={cx(
                            "rounded-xl py-2 text-center border transition-colors",
                            iso === selected
                              ? hasHoliday
                                ? "bg-amber-500 border-amber-500 text-white"
                                : "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                              : hasHoliday
                                ? "bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-200"
                                : iso === today
                                  ? "bg-[color:var(--brand-bg)] border-[color:var(--brand-ring)] text-[color:var(--brand-fg)]"
                                  : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--ink)]"
                          )}
                        >
                          <div className="text-[11px] font-bold flex items-center justify-center gap-1">
                            {at(F_WEEKDAY, iso)}
                            {hasHoliday && <Sun className="w-3 h-3" aria-hidden="true" />}
                          </div>
                          <div className="text-[15px] font-bold tabular-nums">{Number(iso.slice(8, 10))}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative grid grid-cols-[54px_repeat(7,minmax(0,1fr))] gap-1">
                    <div>
                      {HOURS.map((h) => (
                        <div key={h} style={{ height: `${Math.round(46 * zoom)}px` }} className="text-[11px] text-[color:var(--muted)] pr-2 text-right tabular-nums">
                          {String(h).padStart(2, "0")}:00
                        </div>
                      ))}
                    </div>

                    {weekDates.map((iso) => {
                      const pxPerHr = Math.round(46 * zoom);
                      const wEv = eventsForDay(iso).filter((e) => isHolidayEvent(e));
                      const wCl = classesForDay(iso);
                      const hasHoliday = wEv.length > 0 || (wCl.length > 0 && wCl.every((c) => isHolidayClass(c)));
                      const allOff = hasHoliday && wCl.every((c) => c.status === "cancelled");
                      return (
                        <div
                          key={iso}
                          className={cx(
                            "relative rounded-xl border",
                            hasHoliday
                              ? "bg-amber-500/[0.08] border-amber-500/30"
                              : "bg-[color:var(--inset)]/60 border-[color:var(--line-soft)]"
                          )}
                          style={{ height: `${HOURS.length * pxPerHr}px` }}
                        >
                          {HOURS.map((h, idx) => (
                            <div key={h} className="absolute inset-x-0 border-t border-[color:var(--line-soft)]" style={{ top: `${idx * pxPerHr}px` }} />
                          ))}
                          {allOff ? (
                            <button
                              type="button"
                              onClick={() => selectDate(iso, true)}
                              className="absolute inset-x-1 top-2 rounded-xl bg-amber-500/15 border border-amber-500/35 px-2 py-2 text-left"
                            >
                              <p className="text-[11px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1">
                                <Sun className="w-3 h-3 shrink-0" /> Holiday
                              </p>
                              <p className="text-[10.5px] text-amber-700/90 dark:text-amber-300/90 truncate mt-0.5">
                                {wEv[0]?.title || "Day off"}
                              </p>
                            </button>
                          ) : wCl.map((c) => {
                            const sm = mins(c.start);
                            const em = c.end ? mins(c.end) : sm + 60;
                            const top = Math.max(0, ((sm - 480) / 60) * pxPerHr);
                            const height = Math.max(22, ((em - sm) / 60) * pxPerHr - 2);
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => selectDate(iso, true)}
                                style={{ top: `${top}px`, height: `${height}px`, borderLeftColor: c.color || "var(--accent-soft)" }}
                                className="absolute inset-x-1 rounded-lg bg-[color:var(--surface)] border border-[color:var(--line)] border-l-[3px] px-1.5 py-0.5 text-left overflow-hidden shadow-xs hover:z-10"
                              >
                                <p className="text-[11px] font-bold text-[color:var(--ink)] truncate">{c.code || c.name}</p>
                                <p className="text-[10.5px] text-[color:var(--muted)] truncate tabular-nums">{c.start}</p>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </Card>
            )}

            {view === "day" && <Card className="p-4 sm:p-5">{renderDayDetail()}</Card>}

            {view === "agenda" && (
              <Card className="p-4 sm:p-5 space-y-3">
                <h3 className="text-[16px] font-bold text-[color:var(--ink)]">Upcoming agenda</h3>
                {upNextEvents.length === 0 ? (
                  <p className="text-[13px] text-[color:var(--muted)]">No upcoming events.</p>
                ) : (
                  <div className="space-y-2">
                    {upNextEvents.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => selectDate(e.start, true)}
                        className="w-full rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] p-3.5 flex items-center justify-between gap-3 text-left hover:border-[color:var(--line-strong)]"
                      >
                        <div className="min-w-0">
                          <p className="text-[14px] font-bold text-[color:var(--ink)] truncate">{e.title}</p>
                          <p className="text-[12px] text-[color:var(--muted)] mt-0.5 tabular-nums">
                            {at(F_LONG, e.start)}
                            {e.end !== e.start ? ` – ${at(F_DM, e.end)}` : ""}
                          </p>
                        </div>
                        <Badge tone={evTone(e).badge}>{evTone(e).label}</Badge>
                      </button>
                    ))}
                  </div>
                )}
              </Card>
            )}

            {view === "year" && (
              <Card className="p-4 sm:p-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {MONTHS_SHORT.map((mName, idx) => {
                    const mk = monthKey(cursor.y, idx);
                    const evCount = events.filter((e) => e.end >= `${mk}-01` && e.start <= `${mk}-31`).length;
                    return (
                      <button
                        key={mName}
                        type="button"
                        onClick={() => {
                          setCursor({ y: cursor.y, m: idx });
                          setView("month");
                        }}
                        className={cx(
                          "rounded-2xl border p-3.5 text-left transition-all",
                          idx === cursor.m
                            ? "bg-[color:var(--brand-bg)] border-[color:var(--accent-soft)]"
                            : "bg-[color:var(--inset)] border-[color:var(--line)] hover:border-[color:var(--line-strong)]"
                        )}
                      >
                        <p className="text-[15px] font-bold text-[color:var(--ink)]">{mName}</p>
                        <p className="text-[12px] text-[color:var(--muted)] mt-1">{evCount} event{evCount === 1 ? "" : "s"}</p>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {upNextEvents.length > 0 && view !== "agenda" && (
              <Card className="p-4 sm:p-5 space-y-3">
                <h3 className="text-[15px] font-bold text-[color:var(--ink)]">Up next</h3>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {upNextEvents.slice(0, 4).map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => selectDate(e.start, true)}
                      className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:border-[color:var(--line-strong)]"
                    >
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[color:var(--ink)] truncate">{e.title}</p>
                        <p className="text-[12px] text-[color:var(--muted)] tabular-nums">{at(F_DM, e.start)}</p>
                      </div>
                      <Badge tone={evTone(e).badge}>{evTone(e).label}</Badge>
                    </button>
                  ))}
                </div>
              </Card>
            )}
          </div>

          {view !== "day" && (
            <div className="hidden lg:block lg:col-span-4 min-w-0 sticky top-6">
              <Card className="p-4 sm:p-5">{renderDayDetail()}</Card>
            </div>
          )}
        </div>
      )}

      <Modal open={dayModalOpen} onClose={() => setDayModalOpen(false)} title={at(F_LONG, selected)}>
        {renderDayDetail()}
      </Modal>

      <Modal open={monthPickerOpen} onClose={() => setMonthPickerOpen(false)} title="Jump to month">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Button variant="glass" size="sm" onClick={() => setCursor((c) => ({ ...c, y: c.y - 1 }))}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-[16px] font-bold text-[color:var(--ink)]">{cursor.y}</span>
            <Button variant="glass" size="sm" onClick={() => setCursor((c) => ({ ...c, y: c.y + 1 }))}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {MONTHS_SHORT.map((m, idx) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setCursor((c) => ({ ...c, m: idx }));
                  setMonthPickerOpen(false);
                }}
                className={cx(
                  "h-10 rounded-xl border text-[13.5px] font-semibold",
                  cursor.m === idx
                    ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                    : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--ink)] hover:bg-[color:var(--hover)]"
                )}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(eventModal)}
        onClose={() => !eventBusy && setEventModal(null)}
        title={eventModal?.mode === "edit" ? "Edit calendar event" : "Add calendar event"}
      >
        {eventModal && (
          <form onSubmit={saveEvent} className="space-y-4">
            <Alert type="error">{eventErr}</Alert>
            <Field
              label="Title"
              value={eventModal.title}
              onChange={(e) => setEventModal((m) => ({ ...m, title: e.target.value }))}
              placeholder="e.g. Diwali Break or Mid-Sem Exam"
              required
            />
            <Field as="select" label="Type" value={eventModal.type} onChange={(e) => setEventModal((m) => ({ ...m, type: e.target.value }))}>
              <option value="holiday">Holiday</option>
              <option value="exam">Exam</option>
              <option value="quiz">Quiz</option>
              <option value="other">Other event</option>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start date" type="date" value={eventModal.startDate} onChange={(e) => setEventModal((m) => ({ ...m, startDate: e.target.value }))} required />
              <Field label="End date" type="date" value={eventModal.endDate} onChange={(e) => setEventModal((m) => ({ ...m, endDate: e.target.value }))} required />
            </div>
            <label className="flex items-center gap-2.5 text-[13.5px] text-[color:var(--body)]">
              <input
                type="checkbox"
                checked={eventModal.affectsClasses}
                onChange={(e) => setEventModal((m) => ({ ...m, affectsClasses: e.target.checked }))}
                className="w-4 h-4 accent-[color:var(--accent)]"
              />
              Cancel regular classes during these dates
            </label>
            <div className="flex justify-end gap-2.5 pt-2">
              <Button variant="glass" disabled={eventBusy} onClick={() => setEventModal(null)}>Cancel</Button>
              <Button type="submit" loading={eventBusy}>
                {eventModal.mode === "edit" ? "Save changes" : "Add event"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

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
        <div className="space-y-3 text-[14px] text-[color:var(--body)]">
          <p>
            <strong>{overrideTarget?.c?.name}</strong> is currently cancelled
            {overrideTarget?.c?.cancelledBy?.title ? ` (${overrideTarget.c.cancelledBy.title})` : ""}. Override cancellation and mark{" "}
            <strong>{overrideTarget?.nextStatus}</strong>?
          </p>
          {overrideProj && (
            <div className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] p-3 text-[13px]">
              Projected attendance:{" "}
              <strong className="text-[color:var(--ink)] tabular-nums">
                {overrideTarget?.nextStatus === "present"
                  ? `${round1(overrideProj.presentPct ?? 0)}%`
                  : `${round1(overrideProj.absentPct ?? 0)}%`}
              </strong>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}