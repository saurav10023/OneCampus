import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Filter,
  GraduationCap,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { attendanceApi, errMsg, eventsApi, extraApi, occurrencesApi, toDateInput } from "../api/endpoints";
import { normAttendance, normOcc } from "../api/home";
import { adviceOf, round1 } from "../lib/attendance";
import { AttendanceClassRow, projectAttendance } from "../components/AttendanceClassRow";
import { Alert, Badge, Button, Card, Field, Modal, PageHeader, cx } from "../components/Ui";
import { SkeletonCards } from "../components/Ux";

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
const todayIn = (tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz || "Asia/Kolkata" }).format(new Date());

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

const FILTERS = [
  { key: "all", label: "All" },
  { key: "unmarked", label: "Unmarked" },
  { key: "holiday", label: "Holidays" },
  { key: "exam", label: "Exams" },
  { key: "quiz", label: "Quizzes" },
  { key: "other", label: "Events" },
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
  const { setup } = useOutletContext();
  const location = useLocation();
  const setupId = setup._id;
  const target = setup.targetPercentage ?? 75;
  const today = useMemo(() => todayIn(setup.timezone), [setup.timezone]);
  const focusDate = location.state?.focusDate;

  const initialDate = focusDate && /^\d{4}-\d{2}-\d{2}$/.test(focusDate) ? focusDate : today;
  const [cursor, setCursor] = useState(() => ({
    y: Number(initialDate.slice(0, 4)),
    m: Number(initialDate.slice(5, 7)) - 1,
  }));
  const [selected, setSelected] = useState(initialDate);
  const [view, setView] = useState("month");
  const [zoom, setZoom] = useState(1); // 0.8 | 1 | 1.25 | 1.5
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const [occsByDate, setOccsByDate] = useState({});
  const [events, setEvents] = useState([]);
  const [att, setAtt] = useState(null);
  const [erpSet, setErpSet] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busyId, setBusyId] = useState("");

  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [eventModal, setEventModal] = useState(null); // null | { mode: "new"|"edit", id?, title, type, startDate, endDate, affectsClasses }
  const [eventBusy, setEventBusy] = useState(false);
  const [eventErr, setEventErr] = useState("");
  const [overrideTarget, setOverrideTarget] = useState(null);

  const searchRef = useRef(null);

  useEffect(() => {
    if (focusDate && /^\d{4}-\d{2}-\d{2}$/.test(focusDate)) {
      setSelected(focusDate);
      setCursor({ y: Number(focusDate.slice(0, 4)), m: Number(focusDate.slice(5, 7)) - 1 });
    }
  }, [focusDate]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const cells = useMemo(() => gridFor(cursor.y, cursor.m), [cursor.y, cursor.m]);

  const loadMonth = useCallback(async () => {
    setLoading(true);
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
        if (!map[d]) map[d] = [];
        map[d].push(normOcc(raw));
      }
      Object.values(map).forEach((arr) => arr.sort(byStart));

      setOccsByDate(map);
      setEvents((evRes || []).map(normEv));
      if (attRes) setAtt(normAttendance(attRes, target));
      const exArr = Array.isArray(exRes) ? exRes : exRes?.extraClasses || exRes?.items || [];
      setErpSet(
        new Set(
          exArr
            .filter((x) => (Number(x.attended) || 0) !== 0 || (Number(x.held) || 0) !== 0)
            .map((x) => String(x.subjectId?._id || x.subjectId || x.subject || ""))
        )
      );
    } catch (e) {
      setError(errMsg(e, "Could not load calendar"));
    } finally {
      setLoading(false);
    }
  }, [cells, setupId, target]);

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

  const q = query.trim().toLowerCase();

  const eventsForDay = useCallback(
    (iso) =>
      events.filter((e) => {
        if (e.start > iso || e.end < iso) return false;
        if (filter !== "all" && filter !== "unmarked" && e.type !== filter) return false;
        if (q && !e.title.toLowerCase().includes(q) && !e.type.toLowerCase().includes(q)) return false;
        return true;
      }),
    [events, filter, q]
  );

  const classesForDay = useCallback(
    (iso) =>
      (occsByDate[iso] || []).filter((c) => {
        if (filter === "unmarked" && !(c.status === "pending" && !c.lock?.locked)) return false;
        if (q && !c.name.toLowerCase().includes(q) && !(c.code || "").toLowerCase().includes(q)) return false;
        return true;
      }),
    [filter, occsByDate, q]
  );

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
        .filter((e) => !q || e.title.toLowerCase().includes(q))
        .sort((a, b) => a.start.localeCompare(b.start))
        .slice(0, 6),
    [events, q, today]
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
    setEventModal({
      mode: "new",
      title: "",
      type: "holiday",
      startDate: start,
      endDate: start,
      affectsClasses: true,
    });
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
    } else if (view === "week") {
      const next = addDays(selected, dir * 7);
      setSelected(next);
      setCursor({ y: Number(next.slice(0, 4)), m: Number(next.slice(5, 7)) - 1 });
    } else if (view === "day") {
      const next = addDays(selected, dir);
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

  const renderDayDetail = () => (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11.5px] font-bold uppercase tracking-wider text-[color:var(--accent-soft)]">
            {selected === today ? "Today" : at(F_WEEKDAY, selected)}
          </p>
          <h3 className="text-[19px] font-bold text-[color:var(--ink)]">{at(F_LONG, selected)}</h3>
        </div>
        <Button size="sm" variant="glass" onClick={() => openNewEvent(selected)}>
          <Plus className="w-3.5 h-3.5" /> Event
        </Button>
      </div>

      {/* Events for selected day */}
      {dayEvents.length > 0 && (
        <div className="space-y-2">
          {dayEvents.map((ev) => {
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
                      <button
                        type="button"
                        onClick={() => confirmDraft(ev.id)}
                        className="h-6 px-2 rounded-lg bg-[color:var(--accent)] text-white text-[11px] font-semibold"
                      >
                        Confirm
                      </button>
                    )}
                    {!ev.official && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setEventModal({
                              mode: "edit",
                              id: ev.id,
                              title: ev.title,
                              type: ev.type,
                              startDate: ev.start,
                              endDate: ev.end,
                              affectsClasses: ev.affectsClasses,
                            })
                          }
                          aria-label="Edit event"
                          className="w-7 h-7 rounded-lg hover:bg-black/10 flex items-center justify-center"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteEvent(ev.id)}
                          aria-label="Delete event"
                          className="w-7 h-7 rounded-lg hover:bg-black/10 flex items-center justify-center"
                        >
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

      {/* Classes for selected day */}
      <div className="space-y-2.5">
        <p className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)]">
          Classes ({dayClasses.length})
        </p>
        {dayClasses.length === 0 ? (
          <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] p-5 text-center">
            <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">No classes matching filter</p>
            <p className="text-[12px] text-[color:var(--muted)] mt-0.5">Select another date or clear active filters.</p>
          </div>
        ) : (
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
                <AttendanceClassRow
                  c={c}
                  advice={adv}
                  busy={busyId === c.id}
                  onMark={handleMark}
                />
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const overrideSubject = overrideTarget?.c ? bySubject[String(overrideTarget.c.subjectId ?? "")] : null;
  const overrideAdvice = overrideSubject
    ? adviceOf(overrideSubject, target, overrideTarget?.c?.attendanceUnits || 1)
    : null;
  const overrideProj = overrideAdvice && overrideTarget?.c ? projectAttendance(overrideAdvice, overrideTarget.c) : null;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-4">
      <PageHeader
        title="Calendar"
        subtitle={`${setup.name} · Academic events and daily attendance`}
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

      {/* Controls Bar: Views, Search, Zoom, Date Jump */}
      <Card className="p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* View tabs */}
          <div className="flex items-center gap-1 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] p-1 overflow-x-auto max-w-full oc-noscroll">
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

          {/* Search & Zoom */}
          <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
            <div className="relative flex-1 sm:w-52 min-w-[150px]">
              <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search (press /)"
                aria-label="Search classes and events"
                className="w-full h-9 pl-8 pr-3 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-[13px] text-[color:var(--ink)] placeholder:text-[color:var(--faint)] focus:outline-none focus:border-[color:var(--ring)]"
              />
            </div>

            <div className="inline-flex items-center rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] p-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.8, Math.round((z - 0.15) * 100) / 100))}
                aria-label="Zoom out"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--ink)]"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset zoom"
                className="px-2 text-[11.5px] font-bold text-[color:var(--ink)] tabular-nums"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.5, Math.round((z + 0.15) * 100) / 100))}
                aria-label="Zoom in"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--ink)]"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Navigation + Filter Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[color:var(--line-soft)]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shiftNav(-1)}
              aria-label="Previous"
              className="w-9 h-9 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] flex items-center justify-center hover:bg-[color:var(--hover)]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMonthPickerOpen(true)}
              className="h-9 px-3.5 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-[14px] font-bold text-[color:var(--ink)] hover:bg-[color:var(--hover)]"
            >
              {view === "year" ? cursor.y : at(F_MONTH, `${monthKey(cursor.y, cursor.m)}-01`)}
            </button>
            <button
              type="button"
              onClick={() => shiftNav(1)}
              aria-label="Next"
              className="w-9 h-9 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] flex items-center justify-center hover:bg-[color:var(--hover)]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => selectDate(today)}
              className="h-9 px-3 rounded-xl bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[12.5px] font-semibold text-[color:var(--brand-fg)]"
            >
              Today
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[color:var(--muted)] mr-0.5 hidden sm:inline" />
            {FILTERS.map((f) => {
              const on = filter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  className={cx(
                    "h-7 px-2.5 rounded-full border text-[11.5px] font-semibold transition-colors",
                    on
                      ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                      : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--body)] hover:text-[color:var(--ink)]"
                  )}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Month Stats Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <Card className="p-3.5">
          <p className="text-[11.5px] font-semibold text-[color:var(--muted)] uppercase tracking-wider">Present (month)</p>
          <p className="text-[22px] font-bold text-[color:var(--ok-fg)] tabular-nums mt-0.5">{stats.present}</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11.5px] font-semibold text-[color:var(--muted)] uppercase tracking-wider">Absent (month)</p>
          <p className="text-[22px] font-bold text-[color:var(--bad-fg)] tabular-nums mt-0.5">{stats.absent}</p>
        </Card>
        <Card
          onClick={() => stats.oldestUnmarked && selectDate(stats.oldestUnmarked, true)}
          className={cx("p-3.5", stats.oldestUnmarked && "cursor-pointer hover:border-[color:var(--warn-line)]")}
        >
          <p className="text-[11.5px] font-semibold text-[color:var(--muted)] uppercase tracking-wider">To mark</p>
          <div className="flex items-baseline justify-between gap-2 mt-0.5">
            <p className={cx("text-[22px] font-bold tabular-nums", stats.unmarked > 0 ? "text-[color:var(--warn-fg)]" : "text-[color:var(--ink)]")}>
              {stats.unmarked}
            </p>
            {stats.oldestUnmarked && (
              <span className="text-[11px] font-semibold text-[color:var(--accent-soft)]">Jump →</span>
            )}
          </div>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11.5px] font-semibold text-[color:var(--muted)] uppercase tracking-wider">Events</p>
          <p className="text-[22px] font-bold text-[color:var(--ink)] tabular-nums mt-0.5">{stats.monthEvents}</p>
        </Card>
      </div>

      {loading && Object.keys(occsByDate).length === 0 ? (
        <SkeletonCards count={2} cols="lg:grid-cols-2" height="h-64" />
      ) : (
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          {/* Primary Calendar Canvas */}
          <div className="lg:col-span-8 space-y-4 min-w-0">
            {view === "month" && (
              <Card className="p-3 sm:p-4 overflow-hidden">
                <div className="grid grid-cols-7 gap-1 mb-2 text-center">
                  {WEEK_NAMES.map((w) => (
                    <div key={w} className="text-[11.5px] font-bold uppercase tracking-wider text-[color:var(--muted)] py-1">
                      {w}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {cells.map((iso) => {
                    const inMonth = iso.startsWith(monthPrefix);
                    const isSel = iso === selected;
                    const isT = iso === today;
                    const dayEv = eventsForDay(iso);
                    const dayCl = classesForDay(iso);
                    const hasUnmarked = dayCl.some((c) => c.status === "pending" && iso <= today && !c.lock?.locked);
                    const minH = Math.round(64 * zoom);

                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => selectDate(iso, true)}
                        style={{ minHeight: `${minH}px` }}
                        className={cx(
                          "rounded-xl border p-1.5 sm:p-2 flex flex-col items-start justify-between text-left transition-all relative overflow-hidden",
                          isSel
                            ? "bg-[color:var(--brand-bg)] border-[color:var(--accent-soft)] ring-1 ring-[color:var(--accent-soft)]"
                            : isT
                              ? "bg-[color:var(--surface)] border-[color:var(--brand-ring)]"
                              : "bg-[color:var(--inset)]/70 border-[color:var(--line-soft)] hover:border-[color:var(--line-strong)]",
                          !inMonth && "opacity-45"
                        )}
                      >
                        <div className="w-full flex items-center justify-between gap-1">
                          <span
                            className={cx(
                              "text-[12.5px] sm:text-[13.5px] font-bold tabular-nums",
                              isT ? "text-[color:var(--accent-soft)]" : "text-[color:var(--ink)]"
                            )}
                          >
                            {Number(iso.slice(8, 10))}
                          </span>
                          {hasUnmarked && (
                            <span className="w-2 h-2 rounded-full bg-[color:var(--warn-solid)]" title="Unmarked classes" />
                          )}
                        </div>

                        <div className="w-full space-y-0.5 mt-1">
                          {dayEv.slice(0, 2).map((e) => (
                            <div
                              key={e.id}
                              className={cx("truncate rounded px-1 py-0.5 text-[10px] font-semibold border hidden sm:block", evTone(e).pill)}
                            >
                              {e.title}
                            </div>
                          ))}
                          <div className="flex flex-wrap items-center gap-0.5">
                            {dayEv.length > 0 && (
                              <span className={cx("w-1.5 h-1.5 rounded-full sm:hidden", evTone(dayEv[0]).dot)} />
                            )}
                            {dayCl.slice(0, 4).map((c) => (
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
                            {dayCl.length > 0 && (
                              <span className="text-[10px] font-semibold text-[color:var(--muted)] ml-auto hidden sm:inline tabular-nums">
                                {dayCl.length}c
                              </span>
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
                      const on = iso === selected;
                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => selectDate(iso, true)}
                          className={cx(
                            "rounded-xl py-2 text-center border transition-colors",
                            on
                              ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                              : iso === today
                                ? "bg-[color:var(--brand-bg)] border-[color:var(--brand-ring)] text-[color:var(--brand-fg)]"
                                : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--ink)]"
                          )}
                        >
                          <div className="text-[11px] font-bold uppercase">{at(F_WEEKDAY, iso)}</div>
                          <div className="text-[15px] font-bold tabular-nums">{Number(iso.slice(8, 10))}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative grid grid-cols-[54px_repeat(7,minmax(0,1fr))] gap-1">
                    <div className="space-y-0">
                      {HOURS.map((h) => (
                        <div key={h} style={{ height: `${Math.round(46 * zoom)}px` }} className="text-[11px] text-[color:var(--muted)] pr-2 text-right tabular-nums">
                          {String(h).padStart(2, "0")}:00
                        </div>
                      ))}
                    </div>

                    {weekDates.map((iso) => {
                      const dayCl = classesForDay(iso);
                      const pxPerHr = Math.round(46 * zoom);
                      return (
                        <div key={iso} className="relative rounded-xl bg-[color:var(--inset)]/60 border border-[color:var(--line-soft)]" style={{ height: `${HOURS.length * pxPerHr}px` }}>
                          {HOURS.map((h, idx) => (
                            <div
                              key={h}
                              className="absolute inset-x-0 border-t border-[color:var(--line-soft)]"
                              style={{ top: `${idx * pxPerHr}px` }}
                            />
                          ))}
                          {dayCl.map((c) => {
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
                                <p className="text-[9.5px] text-[color:var(--muted)] truncate tabular-nums">{c.start}</p>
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

            {view === "day" && (
              <Card className="p-4 sm:p-5">
                {renderDayDetail()}
              </Card>
            )}

            {view === "agenda" && (
              <Card className="p-4 sm:p-5 space-y-3">
                <h3 className="text-[16px] font-bold text-[color:var(--ink)]">Upcoming agenda</h3>
                {upNextEvents.length === 0 && Object.keys(occsByDate).length === 0 ? (
                  <p className="text-[13px] text-[color:var(--muted)]">No upcoming events or classes in this range.</p>
                ) : (
                  <div className="space-y-2">
                    {upNextEvents.map((e) => {
                      const t = evTone(e);
                      return (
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
                          <Badge tone={t.badge}>{t.label}</Badge>
                        </button>
                      );
                    })}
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
                    const active = idx === cursor.m;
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
                          active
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

            {/* Up next Strip */}
            {upNextEvents.length > 0 && view !== "agenda" && (
              <Card className="p-4 sm:p-5 space-y-3">
                <h3 className="text-[14px] font-bold uppercase tracking-wider text-[color:var(--muted)]">Up next</h3>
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

          {/* Right Day Inspector on Desktop >=1024px */}
          {view !== "day" && (
            <div className="hidden lg:block lg:col-span-4 sticky top-6">
              <Card className="p-4 sm:p-5">{renderDayDetail()}</Card>
            </div>
          )}
        </div>
      )}

      {/* Mobile/Tablet Day Sheet Modal */}
      <Modal open={dayModalOpen} onClose={() => setDayModalOpen(false)} title={at(F_LONG, selected)}>
        {renderDayDetail()}
      </Modal>

      {/* Month Picker Modal */}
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

      {/* Add / Edit Event Modal */}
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
            <Field
              as="select"
              label="Type"
              value={eventModal.type}
              onChange={(e) => setEventModal((m) => ({ ...m, type: e.target.value }))}
            >
              <option value="holiday">Holiday</option>
              <option value="exam">Exam</option>
              <option value="quiz">Quiz</option>
              <option value="other">Other event</option>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Start date"
                type="date"
                value={eventModal.startDate}
                onChange={(e) => setEventModal((m) => ({ ...m, startDate: e.target.value }))}
                required
              />
              <Field
                label="End date"
                type="date"
                value={eventModal.endDate}
                onChange={(e) => setEventModal((m) => ({ ...m, endDate: e.target.value }))}
                required
              />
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
              <Button variant="glass" disabled={eventBusy} onClick={() => setEventModal(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={eventBusy}>
                {eventModal.mode === "edit" ? "Save changes" : "Add event"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Cancelled Override Confirmation with Live % Preview */}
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
