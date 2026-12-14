import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  CalendarPlus,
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
import { addDays, dayLabel, WEEKDAYS } from "../lib/dates";
import { dayNum } from "../lib/dateui";
import OfficialConnectPrompt from "../components/OfficialConnectPrompt";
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

const MATRIX_DAYS = [1, 2, 3, 4, 5, 6]; // Mon -> Sat
const MATRIX_SLOTS = [
  { id: 1, label: "8–9", start: "08:00", end: "09:00" },
  { id: 2, label: "9–10", start: "09:00", end: "10:00" },
  { id: 3, label: "10–11", start: "10:00", end: "11:00" },
  { id: 4, label: "11–12", start: "11:00", end: "12:00" },
  { id: 5, label: "12–12:50", start: "12:00", end: "12:50" },
  { id: 6, label: "1:30–2:20", start: "13:30", end: "14:20" },
  { id: 7, label: "2:20–3:20", start: "14:20", end: "15:20" },
  { id: 8, label: "3:20–4:20", start: "15:20", end: "16:20" },
  { id: 9, label: "4:20–5:20", start: "16:20", end: "17:20" },
];

const weekdayShort = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
const toMin = (t) => {
  const [h, m] = String(t || "0:0").split(":").map(Number);
  return h * 60 + (m || 0);
};
const nowMin = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const sortClasses = (list = []) => [...list].sort((a, b) => toMin(a.plannedStartTime) - toMin(b.plannedStartTime));
const colorOf = (c) => c.subject?.color || c.subjectId?.color || "#6366F1";

const NowCard = ({ days = [] }) => {
  const todayDay = days.find((d) => d.isToday);
  if (!todayDay) return null;
  const activeList = sortClasses(todayDay.classes || []).filter((c) => c.status !== "cancelled");
  const nm = nowMin();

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
        <div className="text-right text-[12.5px] font-semibold text-[color:var(--body)] tabular-nums">
          {target.plannedStartTime} – {target.plannedEndTime}
          {target.room ? ` · ${target.room}` : ""}
        </div>
      </div>
    </Card>
  );
};

const WeeklyGrid = ({ rules = [], onSelectRule }) => {
  const matchesSlot = (r, slot) => r.startTime <= slot.start && r.endTime >= slot.end;

  return (
    <Card className="p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-bold text-[color:var(--ink)]">Weekly class matrix</h2>
          <p className="text-[12.5px] text-[color:var(--muted)]">Mon–Sat period overview across regular weekly classes</p>
        </div>
        <Badge tone="neutral">{rules.length} weekly rule{rules.length === 1 ? "" : "s"}</Badge>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[color:var(--line)] bg-[color:var(--inset)] p-2">
        <table className="w-full min-w-[680px] border-separate border-spacing-1.5">
          <thead>
            <tr>
              <th className="w-16 text-left px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[color:var(--muted)]">Day</th>
              {MATRIX_SLOTS.map((s) => (
                <th key={s.id} className="px-1 py-1 text-center text-[11px] font-semibold text-[color:var(--muted)] whitespace-nowrap">
                  <div>P{s.id}</div>
                  <div className="text-[10px] font-normal text-[color:var(--faint)]">{s.label}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MATRIX_DAYS.map((wd) => (
              <tr key={wd}>
                <td className="px-2 py-1 text-[12.5px] font-bold text-[color:var(--ink)]">{WEEKDAYS[wd].slice(0, 3)}</td>
                {MATRIX_SLOTS.map((s) => {
                  const rule = rules.find((r) => r.isActive !== false && Number(r.weekday) === wd && matchesSlot(r, s));
                  const subj = rule?.subjectId;
                  const label = subj?.code || subj?.name?.slice(0, 6) || (rule ? "CLASS" : "");
                  return (
                    <td key={s.id} className={cx(s.id === 5 && "pr-2")}>
                      {rule ? (
                        <button
                          type="button"
                          onClick={() => onSelectRule?.(rule)}
                          title={`${subj?.name || "Class"} (${rule.startTime}–${rule.endTime})`}
                          className="w-full h-11 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] px-1 flex flex-col items-center justify-center hover:border-[color:var(--accent-soft)] transition-colors"
                          style={{ borderTopWidth: "3px", borderTopColor: subj?.color || "var(--accent-soft)" }}
                        >
                          <span className="text-[11px] font-bold text-[color:var(--ink)] truncate max-w-[60px]">{label}</span>
                          <span className="text-[9.5px] text-[color:var(--muted)] uppercase">{(rule.classType || "lec").slice(0, 3)}</span>
                        </button>
                      ) : (
                        <div className="w-full h-11 rounded-xl border border-[color:var(--line-soft)] bg-[color:var(--surface)]/35 flex items-center justify-center text-[11px] text-[color:var(--dim2)]">
                          –
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
};

export default function Timetable() {
  const { setup, reload: reloadSetup } = useOutletContext();
  const setupId = setup._id;
  const [params, setParams] = useSearchParams();

  const [view, setView] = useState(() => (VIEWS.some((v) => v.key === params.get("view")) ? params.get("view") : "rules"));
  const [anchor, setAnchor] = useState("");
  const [selected, setSelected] = useState("");
  const [days, setDays] = useState([]);
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState(null);

  const load = useCallback(async (date) => {
    setLoading(true);
    setError("");
    try {
      const [weekRes, rulesRes] = await Promise.all([
        occurrencesApi.week(setupId, date || undefined, 1),
        rulesApi.list(setupId).catch(() => []),
      ]);
      const d = weekRes?.days || [];
      setDays(d);
      setRules(rulesRes);
      if (d.length) {
        const tod = d.find((x) => x.isToday)?.date || d[0].date;
        setAnchor((a) => a || weekRes.weekStart || d[0].date);
        setSelected((s) => (d.some((x) => x.date === s) ? s : tod));
      }
    } catch (e) {
      setError(errMsg(e, "Could not load timetable"));
    } finally {
      setLoading(false);
    }
  }, [setupId]);

  useEffect(() => {
    load(anchor);
  }, [anchor, load]);

  const setViewSync = (v) => {
    setView(v);
    setParams(v === "rules" ? {} : { view: v }, { replace: true });
  };

  const selectedDay = days.find((d) => d.date === selected) || days[0];
  const dayClasses = useMemo(() => sortClasses(selectedDay?.classes || []), [selectedDay]);

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5">
      <PageHeader
        title="Timetable"
        subtitle={setup.name}
        action={
          <Tabs items={VIEWS} value={view} onChange={setViewSync} size="sm" label="Timetable views" />
        }
      />

      <OfficialConnectPrompt setup={setup} onJoined={() => { reloadSetup?.(); load(anchor); }} />

      {error && <Alert type="error">{error}</Alert>}

      <NowCard days={days} />

      {loading && !days.length ? (
        <div className="space-y-3">
          <Skeleton className="h-52 rounded-2xl" />
          <Skeleton className="h-44 rounded-2xl" />
        </div>
      ) : view === "rules" ? (
        <div className="space-y-5">
          <WeeklyGrid
            rules={rules}
            onSelectRule={(r) =>
              setSheet({
                subject: r.subjectId,
                plannedStartTime: r.startTime,
                plannedEndTime: r.endTime,
                classType: r.classType,
                room: r.room,
                professor: r.professor,
                attendanceUnits: r.attendanceUnits,
                status: "weekly rule",
              })
            }
          />
          <RulesPanel setup={setup} onChanged={() => load(anchor)} />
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
          </div>
        )}
      </Modal>
    </div>
  );
}
