import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  LayoutGrid,
  ListTodo,
  Lock,
  MapPin,
  Settings2,
  User,
} from "lucide-react";
import { errMsg, occurrencesApi, rulesApi } from "../api/endpoints";
import { getCached, isSameSnapshot, setCached } from "../lib/appCache";
import { isNetworkOfflineError } from "../lib/offlineQueue";
import { addDays, dayLabel, isVisibleClass, nowMinutesInZone, todayInZone } from "../lib/dates";
import { dayNum } from "../lib/dateui";
import OfficialConnectPrompt from "../components/OfficialConnectPrompt";
import SetupEndedPrompt from "../components/SetupEndedPrompt";
import SyncStatusPill from "../components/SyncStatusPill";
import { Alert, Badge, Button, Card, EmptyState, Modal, PageHeader, cx } from "../components/Ui";
import { Skeleton, Tabs } from "../components/Ux";
import RulesPanel from "./timetable/RulesPanel";
import "../styles/tones";

const VIEWS = [
  { key: "rules", label: "Weekly classes", icon: Settings2 },
  { key: "week", label: "Week", icon: LayoutGrid },
  { key: "day", label: "Day", icon: ListTodo },
];

const STATUS = {
  present: { label: "Present", tone: "ok" },
  absent: { label: "Absent", tone: "bad" },
  excused: { label: "Excused", tone: "info" },
  cancelled: { label: "Cancelled", tone: "mute" },
  pending: { label: "Not marked", tone: "warn" },
};
const statusOf = (s) => STATUS[s] || (s ? { label: s, tone: "mute" } : STATUS.pending);

const LOCKS = {
  official_cancellation: "Cancelled by your CR",
  cancelled_by_cause: "Cancelled by a calendar event",
  outside_range: "Outside semester",
};

const LONG_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon -> Sun
const PALETTE = ["#3B82F6", "#10B981", "#F59E0B", "#EC4899", "#06B6D4", "#8B5CF6", "#EF4444", "#84CC16"];
const DAY_COLORS = ["#EF4444", "#3B82F6", "#8B5CF6", "#EC4899", "#F59E0B", "#10B981", "#06B6D4"]; // Sun..Sat

const weekdayShort = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
const toMin = (t) => {
  const [h, m] = String(t || "0:0").split(":").map(Number);
  return h * 60 + (m || 0);
};
const sortClasses = (list = []) => [...list].sort((a, b) => toMin(a.plannedStartTime) - toMin(b.plannedStartTime));
const subjectOf = (c) => c.subject || c.subjectId || {};
const subjectName = (c) => subjectOf(c).name || "Class";
/* A subject's own colour, or a stable palette colour when it has none (or only the default indigo) */
const colorOf = (c) => {
  const own = subjectOf(c).color;
  if (/^#[0-9a-f]{6}$/i.test(own || "") && own.toUpperCase() !== "#6366F1") return own;
  const name = subjectName(c);
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};
const shortName = (c) => {
  if (subjectOf(c).code) return subjectOf(c).code;
  const name = subjectName(c);
  const words = name.split(/\s+/).filter((w) => !/^(and|of|the|&)$/i.test(w));
  return words.length > 1 ? words.map((w) => w[0]).join("").toUpperCase() : name;
};
const fmtMins = (m) => {
  if (m <= 0) return "";
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h ? (rem ? `${h}h ${rem}m` : `${h}h`) : `${rem}m`;
};
const tint = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, var(--surface))`;

/* Re-renders every 30s so the live class and countdown stay correct */
const useClock = (timezone) => {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, [timezone]);
  return nowMinutesInZone(timezone);
};

const NowCard = ({ days = [], timezone }) => {
  const todayDay = days.find((d) => d.isToday);
  if (!todayDay) return null;
  const activeList = sortClasses(todayDay.classes || []).filter((c) => c.status !== "cancelled");
  const nm = nowMinutesInZone(timezone);

  const current = activeList.find((c) => toMin(c.plannedStartTime) <= nm && nm < toMin(c.plannedEndTime));
  const next = !current ? activeList.find((c) => nm < toMin(c.plannedStartTime)) : null;

  if (!current && !next) return null;

  const target = current || next;
  const diff = current ? toMin(target.plannedEndTime) - nm : toMin(target.plannedStartTime) - nm;
  const hr = Math.floor(diff / 60);
  const rem = diff % 60;
  const timeText = hr > 0 ? `${hr}h ${rem}m` : `${rem}m`;

  return (
    <Card className="p-4 border-[color:var(--brand-line)] bg-[color:var(--brand-bg)]/55">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-[color:var(--accent)] text-white flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-bold uppercase tracking-wider text-[color:var(--accent-soft)]">
              {current ? `In class now · ${timeText} left` : `Next up · in ${timeText}`}
            </p>
            <p className="text-[15.5px] font-bold text-[color:var(--ink)] truncate">
              {target.subject?.name || "Class"}
            </p>
          </div>
        </div>
        <div className="text-left sm:text-right text-[12.5px] font-semibold text-[color:var(--body)] tabular-nums">
          {target.plannedStartTime} – {target.plannedEndTime}
          {target.room ? ` · ${target.room}` : ""}
        </div>
      </div>
    </Card>
  );
};

/* The whole week on one screen for Mon-Fri; adds horizontal scroll only on narrow phones if 6-7 days. */
const WeeklyGrid = ({ rules = [], now, onSelectRule }) => {
  const [focus, setFocus] = useState(null);

  const days = WEEK_ORDER.filter((wd) => rules.some((r) => Number(r.weekday) === wd));
  const slots = [...new Set(rules.map((r) => r.startTime))].sort((a, b) => toMin(a) - toMin(b));
  const today = new Date().getDay();

  const subjects = {};
  rules.forEach((r) => {
    const name = subjectName(r);
    subjects[name] = subjects[name] || { color: colorOf(r), count: 0 };
    subjects[name].count += 1;
  });
  const names = Object.keys(subjects);
  const active = focus && subjects[focus] ? focus : null; // ignore a removed subject

  const columns = { gridTemplateColumns: `2.45rem repeat(${days.length}, minmax(0, 1fr))` };

  return (
    <Card className="p-2 sm:p-4">
      <div className="@container">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-1 mb-2.5">
          <h2 className="text-[16px] font-bold text-[color:var(--ink)]">Your week</h2>
          <p className="text-[12px] text-[color:var(--muted)]">
            {rules.length} class{rules.length === 1 ? "" : "es"} · {names.length} subject{names.length === 1 ? "" : "s"}
          </p>
        </div>

        <div className="overflow-x-auto">
          <div className={days.length > 5 ? "min-w-[440px] sm:min-w-0" : undefined}>
            <div className="grid gap-0.5 @xs:gap-[3px] @xl:gap-1.5" style={columns}>
              <span />
              {days.map((wd) => (
                <div
                  key={wd}
                  aria-current={wd === today ? "date" : undefined}
                  className={cx(
                    "rounded-lg py-1 text-center text-[11px] @xl:text-[12px] font-extrabold",
                    wd === today ? "text-white" : "text-[color:var(--ink)]"
                  )}
                  style={{ backgroundColor: wd === today ? DAY_COLORS[wd] : tint(DAY_COLORS[wd], 16) }}
                >
                  {LONG_DAYS[wd].slice(0, 3)}
                </div>
              ))}
            </div>

            {slots.map((slot) => (
              <div
                key={slot}
                className="grid gap-0.5 @xs:gap-[3px] @xl:gap-1.5 border-t border-[color:var(--line-soft)] py-[3px] @xl:py-1.5 first-of-type:mt-1"
                style={columns}
              >
                <span className="pt-1 text-[10.5px] @xl:text-[11.5px] font-bold tabular-nums text-[color:var(--accent-soft)]">{slot}</span>
                {days.map((wd) => (
                  <div
                    key={wd}
                    className={cx("flex min-w-0 flex-col gap-[3px] rounded-lg", wd === today && "bg-[color:var(--inset)]")}
                  >
                    {rules
                      .filter((r) => Number(r.weekday) === wd && r.startTime === slot)
                      .map((r, i) => {
                        const name = subjectName(r);
                        const color = colorOf(r);
                        const live = wd === today && toMin(r.startTime) <= now && now < toMin(r.endTime);
                        const length = fmtMins(toMin(r.endTime) - toMin(r.startTime));
                        return (
                          <button
                            key={r._id || r.id || i}
                            type="button"
                            onClick={() => onSelectRule(r)}
                            title={`${name} (${r.startTime}–${r.endTime})`}
                            aria-label={`${name}, ${LONG_DAYS[wd]} ${r.startTime} to ${r.endTime}${live ? ", happening now" : ""}`}
                            className={cx(
                              "flex min-h-[54px] w-full min-w-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-lg border border-t-[3px] px-0.5 py-1 @3xl:px-1.5",
                              "transition-all hover:brightness-95 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-ring)]",
                              live && "ring-2 ring-offset-1 ring-offset-[color:var(--surface)]",
                              active && active !== name && "opacity-25"
                            )}
                            style={{
                              backgroundColor: tint(color, live ? 24 : 14),
                              borderColor: tint(color, 40),
                              borderTopColor: color,
                              "--tw-ring-color": live ? color : undefined,
                            }}
                          >
                            {/* Narrow cards show the short code, wide ones the full name */}
                            <span className="max-w-full truncate text-[10.5px] @xs:text-[11px] @md:text-[12px] font-extrabold text-[color:var(--ink)] @3xl:hidden">
                              {shortName(r)}
                            </span>
                            <span className="hidden max-w-full text-center text-[12px] font-bold leading-tight text-[color:var(--ink)] line-clamp-2 @3xl:[display:-webkit-box]">
                              {name}
                            </span>
                            {r.room && (
                              <span className="max-w-full truncate text-[10px] @xs:text-[10.5px] @md:text-[11px] text-[color:var(--body)]">{r.room}</span>
                            )}
                            <span className="max-w-full truncate text-[10px] @xs:text-[10.5px] @md:text-[11px] text-[color:var(--muted)]">{length}</span>
                          </button>
                        );
                      })}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        <p className="mt-3 mb-1.5 px-1 text-[10.5px] font-extrabold uppercase tracking-wider text-[color:var(--muted)]">
          Tap a subject to highlight it
        </p>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(subjects).map(([name, x]) => (
            <button
              key={name}
              type="button"
              aria-pressed={active === name}
              onClick={() => setFocus(active === name ? null : name)}
              className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-left text-[11.5px] text-[color:var(--body)]"
              style={{
                backgroundColor: tint(x.color, active === name ? 26 : 12),
                borderColor: active === name ? x.color : tint(x.color, 35),
              }}
            >
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: x.color }} />
              {name} · {x.count}/wk
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
};

export default function Timetable() {
  const { setup, reload: reloadSetup } = useOutletContext();
  const setupId = setup._id;
  const [params, setParams] = useSearchParams();

  const [view, setView] = useState(() => (VIEWS.some((v) => v.key === params.get("view")) ? params.get("view") : "rules"));

  useEffect(() => {
    const wanted = params.get("view");
    if (wanted && VIEWS.some((v) => v.key === wanted)) setView(wanted);
  }, [params]);
  const [anchor, setAnchor] = useState("");
  const [selected, setSelected] = useState("");
  const liveTodayIso = todayInZone(setup.timezone);
  const [days, setDays] = useState(() => {
    const snap = getCached(`setup:${setupId}:timetable:current`)?.value;
    if (!snap || snap.cachedDate !== liveTodayIso || !Array.isArray(snap.days)) return [];
    return snap.days;
  });
  const [rules, setRules] = useState(() => getCached(`setup:${setupId}:rules`)?.value || []);
  const [loading, setLoading] = useState(() => {
    const snap = getCached(`setup:${setupId}:timetable:current`)?.value;
    return !(snap && snap.cachedDate === liveTodayIso && Array.isArray(snap.days) && snap.days.length);
  });
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState(null);
  const [manage, setManage] = useState(false);
  const manageRef = useRef(null);
  const daysRef = useRef(days);
  daysRef.current = days;
  const now = useClock(setup.timezone);

  const load = useCallback(async (date) => {
    const isCurrentWeek = !date;
    const weekKey = isCurrentWeek ? `setup:${setupId}:timetable:current` : `setup:${setupId}:timetable:${date}`;
    const snap = getCached(weekKey)?.value;
    const curToday = todayInZone(setup.timezone);
    const usableWeek = snap && (!isCurrentWeek || snap.cachedDate === curToday) && Array.isArray(snap.days) ? snap.days : null;
    const cachedRules = getCached(`setup:${setupId}:rules`)?.value;
    if (usableWeek) setDays(usableWeek);
    if (cachedRules) setRules(cachedRules);
    setLoading(!usableWeek);
    setSyncing(true);
    setError("");
    try {
      const [weekRes, rulesRes] = await Promise.all([
        occurrencesApi.week(setupId, date || undefined, 1),
        rulesApi.list(setupId).catch(() => null),
      ]);
      const d = (weekRes?.days || []).map((day) => ({
        ...day,
        classes: (day.classes || []).filter((c) => isVisibleClass(c, setup, day.date)),
      }));
      setDays((prev) => (isSameSnapshot(prev, d) ? prev : d));
      setCached(weekKey, { cachedDate: curToday, days: d }, { persist: isCurrentWeek });
      if (rulesRes) {
        setRules((prev) => (isSameSnapshot(prev, rulesRes) ? prev : rulesRes));
        setCached(`setup:${setupId}:rules`, rulesRes, { persist: true });
      }
      if (d.length) {
        const tod = d.find((x) => x.isToday)?.date || d[0].date;
        setSelected((s) => (d.some((x) => x.date === s) ? s : tod));
      }
      setOffline(false);
    } catch (e) {
      const offlineHit = isNetworkOfflineError(e);
      setOffline(offlineHit);
      if (!usableWeek || !offlineHit) {
        setError(errMsg(e, "Could not load timetable"));
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [setupId, setup]);

  useEffect(() => {
    load(anchor);
  }, [anchor, load]);

  useEffect(() => {
    const checkDay = () => {
      const todayDay = daysRef.current.find((d) => d.isToday);
      if (todayDay && todayDay.date !== todayInZone(setup.timezone)) load(anchor);
    };
    const timer = setInterval(checkDay, 60000);
    const onVis = () => {
      if (document.visibilityState === "visible") checkDay();
    };
    window.addEventListener("focus", checkDay);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", checkDay);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [anchor, load, setup.timezone]);

  const setViewSync = (v) => {
    setView(v);
    setParams(v === "rules" ? {} : { view: v }, { replace: true });
  };

  const selectedDay = days.find((d) => d.date === selected) || days[0];
  const dayClasses = useMemo(() => sortClasses(selectedDay?.classes || []), [selectedDay]);

  const weeklyRules = useMemo(() => (rules || []).filter((r) => r.isActive !== false), [rules]);

  const openRule = (r) =>
    setSheet({
      subject: r.subjectId,
      plannedStartTime: r.startTime,
      plannedEndTime: r.endTime,
      classType: r.classType,
      group: r.group,
      room: r.room,
      professor: r.professor,
      attendanceUnits: r.attendanceUnits,
      weekday: Number(r.weekday),
    });

  const openDay = (weekday) => {
    const match = days.find((d) => new Date(`${d.date}T00:00:00Z`).getUTCDay() === weekday);
    if (match) setSelected(match.date);
    setSheet(null);
    setViewSync("day");
  };

  const editClasses = () => {
    setSheet(null);
    setManage(true);
    setTimeout(() => manageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5">
      <PageHeader
        title="Timetable"
        subtitle={setup.name}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SyncStatusPill syncing={syncing} offline={offline} onRetry={() => load(anchor)} />
            <Tabs items={VIEWS} value={view} onChange={setViewSync} size="sm" label="Timetable views" />
          </div>
        }
      />

      <OfficialConnectPrompt setup={setup} onJoined={() => { reloadSetup?.(); load(anchor); }} />
      <SetupEndedPrompt setup={setup} onArchived={() => reloadSetup?.()} onDeleted={() => reloadSetup?.()} />

      {error && <Alert type="error">{error}</Alert>}

      <NowCard days={days} timezone={setup.timezone} />

      {loading && !days.length ? (
        <div className="space-y-3">
          <Skeleton className="h-52 rounded-2xl" />
          <Skeleton className="h-44 rounded-2xl" />
        </div>
      ) : view === "rules" ? (
        <div className="space-y-4">
          {weeklyRules.length > 0 && (
            <>
              <WeeklyGrid rules={weeklyRules} now={now} onSelectRule={openRule} />
              <button
                type="button"
                onClick={() => setManage((v) => !v)}
                aria-expanded={manage}
                className="flex w-full items-center gap-3 rounded-2xl border border-[color:var(--line)] bg-[color:var(--surface)] p-3 text-left hover:border-[color:var(--line-strong)]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--brand-bg)] text-[color:var(--accent-soft)]">
                  <Settings2 className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-bold text-[color:var(--ink)]">Manage classes</span>
                  <span className="block text-[12px] text-[color:var(--muted)]">Add, edit or remove weekly classes</span>
                </span>
                <ChevronDown className={cx("h-4 w-4 shrink-0 text-[color:var(--muted)] transition-transform", manage && "rotate-180")} />
              </button>
            </>
          )}

          {/* With nothing scheduled yet, the editor is shown straight away */}
          {(manage || !weeklyRules.length) && (
            <div ref={manageRef} className="scroll-mt-4">
              <RulesPanel
                setup={setup}
                onChanged={() => {
                  setManage(true);
                  load(anchor);
                }}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Week navigation bar */}
          <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button size="sm" variant="glass" onClick={() => setAnchor((a) => addDays(a || days[0]?.date, -7))}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="text-[14px] font-bold text-[color:var(--ink)] tabular-nums">
                {days[0] ? `${dayLabel(days[0].date)} – ${dayLabel(days[days.length - 1].date)}` : "This week"}
              </span>
              <Button size="sm" variant="glass" onClick={() => setAnchor((a) => addDays(a || days[0]?.date, 7))}>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
            <Button size="sm" variant="glass" onClick={() => setAnchor("")}>
              This week
            </Button>
          </Card>

          {view === "week" ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {days.map((d) => {
                const list = sortClasses(d.classes || []);
                return (
                  <Card key={d.date} className={cx("p-4 space-y-2.5", d.isToday && "border-[color:var(--brand-ring)]")}>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[14.5px] font-bold text-[color:var(--ink)]">{dayLabel(d.date)}</p>
                        {d.isToday && <span className="text-[11px] font-bold text-[color:var(--accent-soft)]">TODAY</span>}
                      </div>
                      <Badge tone="neutral">{list.length} class{list.length === 1 ? "" : "es"}</Badge>
                    </div>
                    {list.length === 0 ? (
                      <p className="text-[12.5px] text-[color:var(--muted)] py-2">No classes scheduled.</p>
                    ) : (
                      <div className="space-y-2">
                        {list.map((c) => {
                          const st = statusOf(c.status);
                          return (
                            <button
                              key={c._id || c.id}
                              type="button"
                              onClick={() => setSheet(c)}
                              className="w-full rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] p-2.5 text-left hover:border-[color:var(--line-strong)] flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-semibold text-[color:var(--ink)] truncate">{c.subject?.name || "Class"}</p>
                                <p className="text-[12px] text-[color:var(--muted)] tabular-nums">
                                  {c.plannedStartTime} – {c.plannedEndTime}{c.room ? ` · ${c.room}` : ""}
                                </p>
                              </div>
                              <span className={`tn tn-${st.tone} tn-soft px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0`}>
                                {st.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              {/* 7-day strip */}
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {days.map((d) => {
                  const on = d.date === selected;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => setSelected(d.date)}
                      className={cx(
                        "rounded-2xl py-2.5 px-1 flex flex-col items-center border transition-all",
                        on
                          ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                          : d.isToday
                            ? "bg-[color:var(--brand-bg)] border-[color:var(--brand-ring)] text-[color:var(--ink)]"
                            : "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--ink)]"
                      )}
                    >
                      <span className="text-[11px] font-bold uppercase opacity-75">{weekdayShort(d.date)}</span>
                      <span className="text-[16px] font-bold tabular-nums">{dayNum(d.date)}</span>
                    </button>
                  );
                })}
              </div>

              {dayClasses.length === 0 ? (
                <EmptyState icon={CalendarDays} title="Free day" text="No classes scheduled for this day." />
              ) : (
                <div className="space-y-2.5">
                  {dayClasses.map((c, idx) => {
                    const prev = idx > 0 ? dayClasses[idx - 1] : null;
                    const gap = prev ? toMin(c.plannedStartTime) - toMin(prev.plannedEndTime) : 0;
                    const st = statusOf(c.status);
                    return (
                      <div key={c._id || c.id} className="space-y-2.5">
                        {gap >= 25 && (
                          <div className="flex items-center gap-2 px-3 text-[12px] font-medium text-[color:var(--muted)]">
                            <Coffee className="w-3.5 h-3.5" />
                            <span>{gap} min break</span>
                          </div>
                        )}
                        <Card
                          onClick={() => setSheet(c)}
                          className="p-4 cursor-pointer hover:border-[color:var(--line-strong)] flex flex-wrap items-center justify-between gap-3"
                          style={{ borderLeftWidth: "4px", borderLeftColor: colorOf(c) }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[12.5px] font-semibold text-[color:var(--muted)] tabular-nums">
                                {c.plannedStartTime} – {c.plannedEndTime}
                              </span>
                              <Badge tone="neutral" className="capitalize">{c.classType || "lecture"}</Badge>
                            </div>
                            <h3 className="text-[15.5px] font-bold text-[color:var(--ink)] mt-0.5">{c.subject?.name || "Class"}</h3>
                            {(c.room || c.professor) && (
                              <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5">
                                {[c.room && `Room ${c.room}`, c.professor].filter(Boolean).join(" · ")}
                              </p>
                            )}
                          </div>
                          <span className={`tn tn-${st.tone} tn-soft px-2.5 py-1 rounded-full text-[12px] font-semibold`}>
                            {st.label}
                          </span>
                        </Card>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Class Details Modal */}
      <Modal open={Boolean(sheet)} onClose={() => setSheet(null)} title={sheet?.subject?.name || "Class details"}>
        {sheet && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] p-4 space-y-2">
              <p className="text-[14px] font-semibold text-[color:var(--ink)] flex items-center gap-2 tabular-nums">
                <Clock className="w-4 h-4 text-[color:var(--accent-soft)]" />
                {sheet.plannedStartTime} – {sheet.plannedEndTime}
              </p>
              {sheet.weekday != null && (
                <p className="text-[13px] text-[color:var(--body)] flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-[color:var(--muted)]" /> Every {LONG_DAYS[sheet.weekday]}
                </p>
              )}
              {sheet.weekday != null && (sheet.classType || sheet.group) && (
                <p className="text-[13px] text-[color:var(--body)] flex items-center gap-2 capitalize">
                  <LayoutGrid className="w-4 h-4 text-[color:var(--muted)]" /> {[sheet.classType, sheet.group].filter(Boolean).join(" · ")}
                </p>
              )}
              {sheet.room && (
                <p className="text-[13px] text-[color:var(--body)] flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[color:var(--muted)]" /> Room {sheet.room}
                </p>
              )}
              {sheet.professor && (
                <p className="text-[13px] text-[color:var(--body)] flex items-center gap-2">
                  <User className="w-4 h-4 text-[color:var(--muted)]" /> {sheet.professor}
                </p>
              )}
              {sheet.attendanceUnits > 1 && (
                <p className="text-[12.5px] text-[color:var(--muted)] inline-flex items-center gap-1.5">
                  <CalendarPlus className="w-4 h-4" /> Counts as {sheet.attendanceUnits} attendance units
                </p>
              )}
            </div>

            {sheet.lock?.locked && (
              <Alert type="warning">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-4 h-4" />
                  {LOCKS[sheet.lock.reason] || sheet.lock.reason || "Locked"}
                </span>
              </Alert>
            )}

            {sheet.weekday != null && (
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" variant="glass" onClick={() => openDay(sheet.weekday)}>
                  <ListTodo className="w-4 h-4" /> Open this day
                </Button>
                <Button size="sm" variant="glass" onClick={editClasses}>
                  <Settings2 className="w-4 h-4" /> Edit or remove
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}