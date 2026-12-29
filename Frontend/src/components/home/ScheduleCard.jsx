import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  BellRing,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  MapPin,
  RefreshCw,
  Sun,
  User,
} from "lucide-react";
import { Alert, Badge, Button, Modal, cx } from "../Ui";
import { AttendanceClassRow, AdviceLine, MarkButtons, projectAttendance } from "../AttendanceClassRow";
import HolidayBanner, { FreeDayBanner, collectDayHolidays, isHolidayEvent, isWeekendIso } from "../HolidayBanner";
import { adviceOf } from "../../lib/attendance";
import { Card, MAX_OFF, ROUTES, addDays, dayName, fmtLong, fmtShort, local, mins, toIso } from "./Shared";

const EVENT_TYPES = ["holiday", "exam", "quiz"];
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function ScheduleCard({
  today,
  days = [],
  events = [],
  note,
  onMark,
  onLoadDay,
  demo,
  att,
  target = 75,
  remaining,
  focusSignal = 0,
  highlighted = false,
}) {
  const todayIso = today?.date || toIso(new Date());
  const [selectedIso, setSelectedIso] = useState(todayIso);
  const [loadingIso, setLoadingIso] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const [busyId, setBusyId] = useState("");
  const [calOpen, setCalOpen] = useState(false);
  const [calMonth, setCalMonth] = useState(() => new Date(`${todayIso.slice(0, 7)}-01T00:00:00`));
  const [inspect, setInspect] = useState(null);
  const [overrideTarget, setOverrideTarget] = useState(null);
  const [showHolidayClasses, setShowHolidayClasses] = useState(false);
  const rowRefs = useRef({});

  useEffect(() => {
    setSelectedIso(todayIso);
    setShowHolidayClasses(false);
  }, [todayIso]);

  const lastFocusSignalRef = useRef(0);
  const todayClassesRef = useRef(today?.classes);
  todayClassesRef.current = today?.classes;

  useEffect(() => {
    if (focusSignal > 0 && focusSignal !== lastFocusSignalRef.current) {
      lastFocusSignalRef.current = focusSignal;
      setSelectedIso(todayIso);
      setInspect(null);
      setOverrideTarget(null);
      setLoadErr("");
      const timer = setTimeout(() => {
        const list = Array.isArray(todayClassesRef.current) ? todayClassesRef.current : [];
        const todayList = [...list].sort((a, b) =>
          String(a.start || "").localeCompare(String(b.start || ""))
        );
        const firstPending = todayList.find(
          (c) => c && !c.lock && (!c.status || c.status === "pending")
        );
        if (firstPending && rowRefs.current[firstPending.id]) {
          rowRefs.current[firstPending.id].scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [focusSignal, todayIso]);

  const bySubject = useMemo(() => {
    const m = {};
    for (const s of att?.subjects || []) {
      const id = String(s.id ?? s._id ?? "");
      if (id) m[id] = s;
    }
    return m;
  }, [att]);

  const dayMap = useMemo(() => {
    const m = new Map();
    for (const d of days) if (d?.date) m.set(d.date, d);
    if (today?.date) m.set(today.date, today);
    return m;
  }, [days, today]);

  const stripDays = useMemo(() => {
    const base = local(selectedIso || todayIso);
    const mon = addDays(base, -((base.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => toIso(addDays(mon, i)));
  }, [selectedIso, todayIso]);

  const pickDay = useCallback(
    async (iso) => {
      setSelectedIso(iso);
      setShowHolidayClasses(false);
      setLoadErr("");
      if (dayMap.has(iso) || !onLoadDay) return;
      setLoadingIso(iso);
      try {
        await onLoadDay(iso);
      } catch (e) {
        setLoadErr(e?.message || "Could not load classes for that day");
      } finally {
        setLoadingIso("");
      }
    },
    [dayMap, onLoadDay]
  );

  const selectedDay = dayMap.get(selectedIso);
  const classes = useMemo(() => {
    const raw = selectedIso === todayIso ? today?.classes || [] : selectedDay?.classes || [];
    return [...raw].sort((a, b) => String(a.start || "").localeCompare(String(b.start || "")));
  }, [selectedDay, selectedIso, today, todayIso]);

  const dayEvents = useMemo(
    () =>
      events.filter(
        (e) =>
          EVENT_TYPES.includes(e.type) &&
          e.startDate <= selectedIso &&
          (e.endDate || e.startDate) >= selectedIso
      ),
    [events, selectedIso]
  );

  const dayHolidays = useMemo(
    () => collectDayHolidays(events, selectedIso, classes),
    [events, selectedIso, classes]
  );
  const otherDayEvents = useMemo(
    () => dayEvents.filter((e) => !isHolidayEvent(e)),
    [dayEvents]
  );
  const allHolidayCancelled =
    dayHolidays.length > 0 && classes.length > 0 && classes.every((c) => c.status === "cancelled");

  const [nowMin, setNowMin] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const t = setInterval(() => {
      const d = new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes());
    }, 30000);
    return () => clearInterval(t);
  }, []);

  const isToday = selectedIso === todayIso;
  const nextId = useMemo(() => {
    if (!isToday) return null;
    const up = classes.find((c) => {
      if (c.status !== "pending") return false;
      const endMin = c.end ? mins(c.end) : c.start ? mins(c.start) + 60 : 0;
      return endMin > nowMin;
    });
    return up?.id || null;
  }, [classes, isToday, nowMin]);

  const handleMark = async (c, nextStatus, override = false) => {
    if (!onMark || busyId) return;
    if (c.status === "cancelled" && !override) {
      setOverrideTarget({ c, nextStatus });
      return;
    }
    const isMarking = (c.status || "pending") !== nextStatus && nextStatus !== "pending";
    setBusyId(c.id);
    try {
      await onMark(c, nextStatus, override);
      if (isMarking) {
        const idx = classes.findIndex((x) => x.id === c.id);
        const isPending = (x) => !x.lock && (!x.status || x.status === "pending");
        const nextPending =
          classes.slice(idx + 1).find(isPending) || classes.find((x) => x.id !== c.id && isPending(x));
        if (nextPending) {
          requestAnimationFrame(() => {
            rowRefs.current[nextPending.id]?.scrollIntoView?.({ behavior: "smooth", block: "center" });
          });
        }
      }
    } finally {
      setBusyId("");
    }
  };

  const monthCells = useMemo(() => {
    const y = calMonth.getFullYear();
    const m = calMonth.getMonth();
    const first = new Date(y, m, 1);
    const offset = (first.getDay() + 6) % 7;
    const dim = new Date(y, m + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let d = 1; d <= dim; d++) cells.push(toIso(new Date(y, m, d)));
    return cells;
  }, [calMonth]);

  const minDate = toIso(addDays(local(todayIso), -MAX_OFF));
  const maxDate = toIso(addDays(local(todayIso), MAX_OFF));

  const inspectLive = inspect ? classes.find((x) => x.id === inspect.id) || inspect : null;
  const inspectSubject = inspectLive ? bySubject[String(inspectLive.subjectId ?? "")] : null;
  const inspectAdvice = inspectSubject
    ? adviceOf(inspectSubject, target, inspectLive.attendanceUnits || 1, remaining?.bySubject?.[String(inspectLive.subjectId ?? "")])
    : null;
  const inspectProj = inspectAdvice && inspectLive ? projectAttendance(inspectAdvice, inspectLive) : null;

  return (
    <>
      <Card
        className={cx(
          "p-4 sm:p-5 space-y-4 transition-all duration-300",
          highlighted && "ring-2 ring-[color:var(--accent)] ring-offset-2 ring-offset-[color:var(--page)]"
        )}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[17px] font-bold tracking-tight text-[color:var(--ink)]">
                {isToday ? "Today" : dayName(selectedIso, "long")}
              </h2>
              {!isToday && (
                <button
                  type="button"
                  onClick={() => pickDay(todayIso)}
                  className="h-6 px-2 rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[11px] font-bold text-[color:var(--brand-fg)]"
                >
                  Back to today
                </button>
              )}
            </div>
            <p className="text-[12.5px] text-[color:var(--muted)]">{fmtLong(selectedIso)}</p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => pickDay(toIso(addDays(local(selectedIso), -1)))}
              aria-label="Previous day"
              className="w-9 h-9 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] flex items-center justify-center text-[color:var(--body)] hover:text-[color:var(--ink)]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCalMonth(new Date(`${(selectedIso || todayIso).slice(0, 7)}-01T00:00:00`));
                setCalOpen(true);
              }}
              aria-label="Pick a date"
              className="h-9 px-3 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)]"
            >
              <CalendarDays className="w-3.5 h-3.5 text-[color:var(--accent-soft)]" />
              <span className="tabular-nums">{fmtShort(selectedIso)}</span>
            </button>
            <button
              type="button"
              onClick={() => pickDay(toIso(addDays(local(selectedIso), 1)))}
              aria-label="Next day"
              className="w-9 h-9 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] flex items-center justify-center text-[color:var(--body)] hover:text-[color:var(--ink)]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 7-day strip */}
        <div className="grid grid-cols-7 gap-1.5">
          {stripDays.map((iso, idx) => {
            const on = iso === selectedIso;
            const tod = iso === todayIso;
            const dayData = dayMap.get(iso);
            const hasCls = (dayData?.classes || []).some((c) => c.status !== "cancelled");
            const hasHoliday =
              events.some(
                (e) =>
                  isHolidayEvent(e) &&
                  e.startDate <= iso &&
                  (e.endDate || e.startDate) >= iso
              ) ||
              (dayData?.classes || []).some(
                (c) =>
                  c.status === "cancelled" &&
                  (c.cancelledBy?.type === "holiday" ||
                    c.cancelledBy?.type === "break" ||
                    /holiday/i.test(c.cancelledBy?.title || c.reason || ""))
              );
            return (
              <button
                key={iso}
                type="button"
                onClick={() => pickDay(iso)}
                className={cx(
                  "rounded-xl py-2 px-1 flex flex-col items-center justify-center border transition-all",
                  on
                    ? hasHoliday
                      ? "bg-amber-500 border-amber-500 text-white shadow-sm"
                      : "bg-[color:var(--accent)] border-[color:var(--accent)] text-white shadow-sm dark:bg-[#F4F4F5] dark:border-[#F4F4F5] dark:text-[#111113]"
                    : hasHoliday
                      ? "bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-200 hover:border-amber-500/60"
                      : tod
                        ? "bg-[color:var(--brand-bg)] border-[color:var(--brand-ring)] text-[color:var(--ink)]"
                        : "bg-[color:var(--inset)] border-[color:var(--line-soft)] text-[color:var(--body)] hover:border-[color:var(--line-strong)]"
                )}
              >
                <span className={cx("text-[10.5px] font-bold uppercase", on ? "opacity-80" : hasHoliday ? "text-amber-700 dark:text-amber-300" : "text-[color:var(--muted)]")}>
                  {WEEKDAYS[idx]}
                </span>
                <span className="text-[14px] font-bold tabular-nums mt-0.5">{Number(iso.slice(8, 10))}</span>
                {hasHoliday ? (
                  <Sun aria-hidden="true" className={cx("w-3 h-3 mt-0.5", on ? "text-white" : "text-amber-500 dark:text-amber-300")} />
                ) : (
                  <span
                    aria-hidden="true"
                    className={cx(
                      "w-1.5 h-1.5 rounded-full mt-1",
                      hasCls
                        ? on
                          ? "bg-current"
                          : "bg-[color:var(--accent-soft)]"
                        : "bg-transparent"
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>

        <HolidayBanner
          holidays={dayHolidays}
          cancelledCount={allHolidayCancelled ? classes.length : 0}
          showClasses={showHolidayClasses}
          onToggleClasses={allHolidayCancelled ? () => setShowHolidayClasses((v) => !v) : undefined}
        />

        {otherDayEvents.length > 0 && (
          <div className="space-y-1.5">
            {otherDayEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border px-3.5 py-2.5 flex items-center gap-2.5 text-[13px] bg-[color:var(--brand-bg)] border-[color:var(--brand-line)] text-[color:var(--brand-fg)]"
              >
                <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="font-semibold">{ev.title}</span>
                <Badge tone="brand" className="ml-auto capitalize">
                  {ev.type}
                </Badge>
              </div>
            ))}
          </div>
        )}

        {(note || loadErr) && <Alert type="error">{note || loadErr}</Alert>}

        {loadingIso === selectedIso ? (
          <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] p-6 text-center text-[13.5px] text-[color:var(--muted)] flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin" /> Loading classes…
          </div>
        ) : classes.length === 0 ? (
          dayHolidays.length === 0 && (
            <FreeDayBanner isToday={isToday} isWeekend={isWeekendIso(selectedIso)} />
          )
        ) : (!allHolidayCancelled || showHolidayClasses) && (
          <div className="space-y-2.5">
            {classes.map((c) => {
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
                    isNext={c.id === nextId}
                    onMark={handleMark}
                    onInspect={(item) => setInspect(item)}
                  />
                </div>
              );
            })}
          </div>
        )}

        {!demo && (
          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--line-soft)]">
            <Link to={ROUTES.dashboard} className="text-[12.5px] font-semibold text-[color:var(--accent-soft)] hover:underline">
              Open Today view →
            </Link>
            <Link to={ROUTES.calendar} state={{ focusDate: selectedIso }} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[color:var(--muted)] hover:text-[color:var(--ink)]">
              <CalendarRange className="w-3.5 h-3.5" /> Open full calendar
            </Link>
          </div>
        )}
      </Card>

      {/* Date Picker Modal */}
      <Modal open={calOpen} onClose={() => setCalOpen(false)} title="Jump to date">
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setCalMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
              aria-label="Previous month"
              className="w-9 h-9 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] flex items-center justify-center hover:bg-[color:var(--hover)]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <p className="text-[15px] font-bold text-[color:var(--ink)] truncate">
                {MONTHS[calMonth.getMonth()]} {calMonth.getFullYear()}
              </p>
              <button
                type="button"
                onClick={() => {
                  pickDay(todayIso);
                  setCalMonth(new Date(`${todayIso.slice(0, 7)}-01T00:00:00`));
                  setCalOpen(false);
                }}
                className="h-6 px-2 rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[11px] font-semibold text-[color:var(--brand-fg)] hover:brightness-95"
              >
                Today
              </button>
            </div>
            <button
              type="button"
              onClick={() => setCalMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
              aria-label="Next month"
              className="w-9 h-9 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] flex items-center justify-center hover:bg-[color:var(--hover)]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((w, i) => (
              <span key={i} className={cx("text-[11px] font-bold py-1", i >= 5 ? "text-[color:var(--faint)]" : "text-[color:var(--muted)]")}>{w}</span>
            ))}
            {monthCells.map((iso, i) => {
              if (!iso) return <span key={`e-${i}`} />;
              const disabled = iso < minDate || iso > maxDate;
              const active = iso === selectedIso;
              const isT = iso === todayIso;
              const isWknd = isWeekendIso(iso);
              const cellEvents = events.filter(
                (e) => EVENT_TYPES.includes(e.type) && (e.startDate || e.start) <= iso && (e.endDate || e.end || e.startDate || e.start) >= iso
              );
              const cellHolidays = cellEvents.filter((e) => isHolidayEvent(e));
              const cellOther = cellEvents.filter((e) => !isHolidayEvent(e));
              const cellDay = dayMap.get(iso);
              const cellClasses = (cellDay?.classes || []).filter((c) => c.status !== "cancelled");
              const hasHoliday =
                cellHolidays.length > 0 ||
                ((cellDay?.classes || []).length > 0 && (cellDay?.classes || []).every((c) => c.status === "cancelled" && /holiday|break/i.test(c.cancelledBy?.title || c.reason || "")));
              const holidayTitle = cellHolidays.map((h) => h.title).filter(Boolean).join(", ");

              return (
                <button
                  key={iso}
                  type="button"
                  disabled={disabled}
                  title={holidayTitle || (cellOther[0]?.title ?? undefined)}
                  onClick={() => {
                    pickDay(iso);
                    setCalOpen(false);
                  }}
                  className={cx(
                    "h-11 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-[13px] font-semibold tabular-nums transition-all disabled:opacity-30",
                    active
                      ? hasHoliday
                        ? "bg-amber-500 border-amber-500 text-white shadow-sm"
                        : "bg-[color:var(--accent)] border-[color:var(--accent)] text-white shadow-sm"
                      : hasHoliday
                        ? "bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-200 hover:border-amber-500/70"
                        : isT
                          ? "border-[color:var(--accent-soft)] text-[color:var(--accent-soft)] bg-[color:var(--brand-bg)]"
                          : isWknd
                            ? "border-transparent bg-[color:var(--inset)]/45 text-[color:var(--muted)] hover:bg-[color:var(--inset)]"
                            : "border-transparent hover:bg-[color:var(--inset)] text-[color:var(--ink)]"
                  )}
                >
                  <span className="leading-none">{Number(iso.slice(8, 10))}</span>
                  <span className="h-2.5 flex items-center justify-center gap-0.5" aria-hidden="true">
                    {hasHoliday ? (
                      <Sun className={cx("w-2.5 h-2.5", active ? "text-white" : "text-amber-500 dark:text-amber-300")} />
                    ) : (
                      <>
                        {cellOther.length > 0 && (
                          <span className={cx("w-1.5 h-1.5 rounded-full", active ? "bg-white" : "bg-indigo-500")} />
                        )}
                        {cellClasses.length > 0 && (
                          <span
                            className={cx(
                              "w-1.5 h-1.5 rounded-full",
                              active
                                ? "bg-white/85"
                                : cellClasses.some((c) => c.status === "absent")
                                  ? "bg-[color:var(--bad-solid)]"
                                  : cellClasses.every((c) => c.status === "present")
                                    ? "bg-[color:var(--ok-solid)]"
                                    : "bg-[color:var(--accent-soft)]"
                            )}
                          />
                        )}
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Compact legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[color:var(--line-soft)] text-[11px] text-[color:var(--muted)]">
            <span className="inline-flex items-center gap-1">
              <Sun className="w-3 h-3 text-amber-500" aria-hidden="true" /> Holiday
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-indigo-500" aria-hidden="true" /> Exam / Quiz
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[color:var(--accent-soft)]" aria-hidden="true" /> Classes
            </span>
          </div>

          {/* Holidays in viewed month */}
          {(() => {
            const mPrefix = `${calMonth.getFullYear()}-${String(calMonth.getMonth() + 1).padStart(2, "0")}`;
            const monthHols = events.filter((e) => {
              if (!isHolidayEvent(e)) return false;
              const s = e.startDate || e.start || "";
              const end = e.endDate || e.end || s;
              return s <= `${mPrefix}-31` && end >= `${mPrefix}-01`;
            });
            if (!monthHols.length) return null;
            return (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {monthHols.slice(0, 4).map((h) => {
                  const targetIso = (h.startDate || h.start) < `${mPrefix}-01` ? `${mPrefix}-01` : (h.startDate || h.start);
                  const outOfRange = targetIso < minDate || targetIso > maxDate;
                  return (
                    <button
                      key={h.id || `${targetIso}-${h.title}`}
                      type="button"
                      disabled={outOfRange}
                      onClick={() => {
                        pickDay(targetIso);
                        setCalOpen(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 border border-amber-500/30 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 disabled:opacity-40"
                    >
                      <Sun className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{fmtShort(targetIso)} · {h.title}</span>
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </Modal>

      {/* Class Inspect Modal */}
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
                <p className="text-[12.5px] text-[color:var(--muted)]">
                  Counts as {inspectLive.attendanceUnits} attendance units
                </p>
              )}
            </div>

            {inspectAdvice && (
              <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[color:var(--muted)]">Current attendance</span>
                  <span className="text-[18px] font-bold text-[color:var(--ink)] tabular-nums">
                    {inspectAdvice.attended}/{inspectAdvice.held}
                    {inspectAdvice.pct != null ? ` (${Math.round(inspectAdvice.pct)}%)` : ""}
                  </span>
                </div>
                <AdviceLine advice={inspectAdvice} />
              </div>
            )}

            {inspectLive.lock?.locked && (
              <Alert type="warning">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Lock className="w-4 h-4" />
                  Locked{inspectLive.lock.reason ? `: ${inspectLive.lock.reason}` : ""}
                </span>
              </Alert>
            )}

            <div className="pt-1">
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
                const targetItem = overrideTarget;
                setOverrideTarget(null);
                if (targetItem) await handleMark(targetItem.c, targetItem.nextStatus, true);
              }}
            >
              Mark anyway
            </Button>
          </div>
        }
      >
        <p className="text-[14px] text-[color:var(--body)] leading-relaxed">
          <strong>{overrideTarget?.c?.name}</strong> is currently marked as cancelled. Do you want to override the cancellation and mark it as{" "}
          <strong>{overrideTarget?.nextStatus}</strong>?
        </p>
      </Modal>
    </>
  );
}
