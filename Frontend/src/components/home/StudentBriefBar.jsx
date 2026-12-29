import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Info,
  Link2,
  ShieldCheck,
  Sparkles,
  Umbrella,
  X,
} from "lucide-react";
import { Card, Modal, cx } from "../Ui";
import { ROUTES, fmtShort, mins } from "./Shared";
import { nowMinutesInZone, todayInZone } from "../../lib/dates";
import { useRemainingClasses } from "../../lib/useRemainingClasses";
import { needToAttend, round1, semesterPlan, skipBudget } from "../../lib/attendance";

const dayDiff = (fromIso, toIso) => {
  if (!fromIso || !toIso) return null;
  return Math.round((new Date(`${toIso}T00:00:00Z`) - new Date(`${fromIso}T00:00:00Z`)) / 86400000);
};

const TABS = [
  { key: "all", label: "All" },
  { key: "todo", label: "To do" },
  { key: "att", label: "Attendance" },
  { key: "exams", label: "Exams" },
  { key: "holidays", label: "Holidays" },
  { key: "updates", label: "Updates" },
];

const BADGE_STYLE = {
  red: "bg-[color:var(--bad-bg)] border-[color:var(--bad-line)] text-[color:var(--bad-fg)]",
  amber: "bg-[color:var(--warn-bg)] border-[color:var(--warn-line)] text-[color:var(--warn-fg)]",
  blue: "bg-[color:var(--info-bg)] border-[color:var(--info-line)] text-[color:var(--info-fg)]",
  violet: "bg-[color:var(--violet-bg)] border-[color:var(--violet-line)] text-[color:var(--violet-fg)]",
  green: "bg-[color:var(--ok-bg)] border-[color:var(--ok-line)] text-[color:var(--ok-fg)]",
  neutral: "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--body)]",
};

const COUNT_BG = {
  red: "bg-[color:var(--bad-solid)] text-white",
  amber: "bg-[color:var(--warn-solid)] text-[#111113]",
  blue: "bg-[color:var(--info-solid)] text-[#04141F]",
  violet: "bg-[#8B5CF6] text-white",
  green: "bg-[color:var(--ok-solid)] text-[#06231A]",
  neutral: "bg-[color:var(--ink)] text-[color:var(--page)]",
};

export default function StudentBriefBar({ vm, note, onBulkMark, onReadAll }) {
  const { user } = useAuth();
  const isGeneral = !vm?.demo && user?.campusMode === "general";
  const visibleTabs = useMemo(
    () => (isGeneral ? TABS.filter((t) => t.key !== "updates") : TABS),
    [isGeneral]
  );
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("all");
  const [bulkBusy, setBulkBusy] = useState("");

  const remaining = useRemainingClasses(vm?.setup, {
    subjects: vm?.att?.subjects,
    enabled: Boolean(vm?.setup?._id && !vm?.demo),
  });

  const data = useMemo(() => {
    const todayIso = vm?.today?.date || todayInZone(vm?.setup?.timezone);
    const nowMin = nowMinutesInZone(vm?.setup?.timezone);
    const classes = (vm?.today?.classes || []).filter((c) => c.status !== "cancelled");

    let activeClass = null;
    let nextClass = null;
    for (const c of classes) {
      const s = c.start ? mins(c.start) : null;
      const e = c.end ? mins(c.end) : null;
      if (s != null && e != null && nowMin >= s && nowMin < e) {
        activeClass = c;
        break;
      }
      if (!nextClass && s != null && nowMin < s) nextClass = c;
    }

    const pendingToday = classes.filter((c) => (!c.status || c.status === "pending") && !c.lock);
    const backlogList = Array.isArray(vm?.backlog) ? vm.backlog : [];
    const backlogCount = backlogList.reduce((acc, g) => acc + (g.classes?.length || 0), 0);
    const unmarkedCount = pendingToday.length + backlogCount;

    const subjects = (vm?.att?.subjects || []).filter((s) => s.held > 0);
    const critical = [];
    const atRisk = [];

    for (const s of subjects) {
      const t = Number(s.target ?? vm?.target ?? 75);
      const pct = s.pct ?? (s.held ? (s.att / s.held) * 100 : 100);
      const left = s.left ?? remaining?.bySubject?.[String(s.id ?? s._id)];
      if (pct < t) {
        const need = left != null ? semesterPlan(s.att, s.held, left, t)?.mustAttend : needToAttend(s.att, s.held, t);
        critical.push({ ...s, pct, target: t, need });
      } else {
        const spare = left != null ? semesterPlan(s.att, s.held, left, t)?.canSkip : skipBudget(s.att, s.held, t);
        if (pct - t < 3 || spare === 0) {
          atRisk.push({ ...s, pct, target: t, spare });
        }
      }
    }

    const events = (vm?.events || []).filter((e) => (e.endDate || e.startDate) >= todayIso);
    const upcomingExams = events
      .filter((e) => e.type === "exam" || e.type === "quiz")
      .filter((e) => {
        const d = dayDiff(todayIso, e.startDate);
        return d != null && d <= 21;
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const upcomingHolidays = events
      .filter((e) => e.type === "holiday")
      .filter((e) => {
        const d = dayDiff(todayIso, e.startDate);
        return d != null && d <= 21;
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const unreadUpdates = isGeneral ? 0 : vm?.official?.unread || 0;
    const updates = isGeneral ? [] : vm?.official?.updates || [];
    const joinable = isGeneral ? null : !vm?.official?.joined ? vm?.official?.joinable : null;

    const badges = [];
    if (critical.length) badges.push({ key: "att", label: "Critical", count: critical.length, tone: "red" });
    if (atRisk.length) badges.push({ key: "att", label: "At risk", count: atRisk.length, tone: "amber" });
    const quizCount = upcomingExams.filter((e) => e.type === "quiz").length;
    const examCount = upcomingExams.filter((e) => e.type === "exam").length;
    if (examCount) badges.push({ key: "exams", label: "Exam", count: examCount, tone: "blue" });
    if (quizCount) badges.push({ key: "exams", label: "Quiz", count: quizCount, tone: "violet" });
    if (unmarkedCount) badges.push({ key: "todo", label: "Unmarked", count: unmarkedCount, tone: "amber" });
    if (unreadUpdates) badges.push({ key: "updates", label: "CR", count: unreadUpdates, tone: "blue" });
    if (upcomingHolidays.length) badges.push({ key: "holidays", label: "Holiday", count: upcomingHolidays.length, tone: "green" });
    if (joinable) badges.push({ key: "updates", label: "Connect CR", count: 1, tone: "blue" });

    let heroLine = classes.length ? "All done for today" : "No classes scheduled today";
    let heroTone = "neutral";
    if (activeClass) {
      const leftMin = Math.max(1, mins(activeClass.end) - nowMin);
      heroLine = `Now: ${activeClass.code || activeClass.name} · ${leftMin}m left`;
      heroTone = "green";
    } else if (nextClass) {
      const waitMin = Math.max(1, mins(nextClass.start) - nowMin);
      const hr = Math.floor(waitMin / 60);
      const rem = waitMin % 60;
      const inStr = hr > 0 ? `${hr}h ${rem}m` : `${rem}m`;
      heroLine = `Up next: ${nextClass.code || nextClass.name} in ${inStr}`;
      heroTone = "blue";
    }

    const totalAlerts = critical.length + atRisk.length + unmarkedCount + unreadUpdates + upcomingExams.length;

    return {
      todayIso,
      activeClass,
      nextClass,
      pendingToday,
      backlogList,
      backlogCount,
      unmarkedCount,
      critical,
      atRisk,
      upcomingExams,
      upcomingHolidays,
      unreadUpdates,
      updates,
      joinable,
      badges,
      heroLine,
      heroTone,
      totalAlerts,
    };
  }, [vm, remaining, isGeneral]);

  const handleBulk = async (status) => {
    if (!onBulkMark || bulkBusy) return;
    setBulkBusy(status);
    try {
      await onBulkMark(status);
    } finally {
      setBulkBusy("");
    }
  };

  const openTab = (k = "all") => {
    setTab(k);
    setOpen(true);
  };

  return (
    <>
      <Card className="p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => openTab("all")}
            className="flex items-center gap-2.5 text-left min-w-0 flex-1 group focus:outline-none"
          >
            <span
              className={cx(
                "w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border",
                data.heroTone === "green"
                  ? "bg-[color:var(--ok-bg)] border-[color:var(--ok-line)] text-[color:var(--ok-icon)]"
                  : data.heroTone === "blue"
                    ? "bg-[color:var(--brand-bg)] border-[color:var(--brand-line)] text-[color:var(--accent-soft)]"
                    : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--muted)]"
              )}
            >
              {data.heroTone === "neutral" ? <CheckCircle2 className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-bold text-[color:var(--ink)] truncate group-hover:text-[color:var(--accent-soft)] transition-colors">
                {data.heroLine}
              </p>
              <p className="text-[12px] text-[color:var(--muted)] truncate">
                {data.badges.length
                  ? `${data.badges.length} thing${data.badges.length === 1 ? "" : "s"} in your brief · tap to inspect`
                  : "Everything looks caught up today"}
              </p>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {data.badges.slice(0, 5).map((b) => (
              <button
                key={`${b.key}-${b.label}`}
                type="button"
                onClick={() => openTab(b.key)}
                className={cx(
                  "inline-flex items-center gap-1.5 h-7 pl-2.5 pr-1.5 rounded-full border text-[11.5px] font-semibold transition-transform active:scale-95",
                  BADGE_STYLE[b.tone] || BADGE_STYLE.neutral
                )}
              >
                <span>{b.label}</span>
                <span className={cx("min-w-[18px] h-[18px] px-1 rounded-full text-[10.5px] font-bold flex items-center justify-center tabular-nums", COUNT_BG[b.tone])}>
                  {b.count}
                </span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => openTab("all")}
              aria-label="Open Student Brief"
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-[12px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)] transition-colors"
            >
              <span className="hidden sm:inline">Brief</span>
              {data.totalAlerts > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[color:var(--accent)] text-white text-[10.5px] font-bold flex items-center justify-center tabular-nums">
                  {data.totalAlerts}
                </span>
              )}
              <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)]" aria-hidden="true" />
            </button>
          </div>
        </div>

        {data.joinable && !vm?.demo && (
          <div className="mt-2.5 pt-2.5 border-t border-[color:var(--line-soft)] flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
            <span className="inline-flex items-center gap-2 text-[color:var(--info-fg)] font-medium">
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              Official CR timetable found ({[data.joinable.branch, data.joinable.section && `Sec ${data.joinable.section}`].filter(Boolean).join(" ")})
            </span>
            <Link to={ROUTES.official} className="inline-flex items-center gap-1 font-semibold text-[color:var(--accent-soft)] hover:underline">
              Review & connect <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        )}

        {note && <p className="mt-2 text-[12.5px] text-[color:var(--bad-fg)]">{note}</p>}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Student Brief" size="xl">
        <div className="space-y-4">
          <div className="flex gap-1.5 overflow-x-auto pb-1 oc-noscroll">
            {visibleTabs.map((t) => {
              const on = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={cx(
                    "h-8 px-3 rounded-xl text-[12.5px] font-semibold whitespace-nowrap border transition-colors",
                    on
                      ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                      : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--body)] hover:text-[color:var(--ink)]"
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {(tab === "all" || tab === "todo") && (
            <div className="space-y-2.5">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)]">
                Unmarked attendance ({data.unmarkedCount})
              </h3>
              {data.unmarkedCount === 0 ? (
                <div className="rounded-xl bg-[color:var(--ok-bg)] border border-[color:var(--ok-line)] px-4 py-3 text-[13px] text-[color:var(--ok-ink)] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  No pending classes today or in the last 7 days.
                </div>
              ) : (
                <div className="space-y-2">
                  {data.pendingToday.length > 0 && (
                    <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold text-[color:var(--ink)]">
                          Today ({data.pendingToday.length} pending)
                        </span>
                        {onBulkMark && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={Boolean(bulkBusy)}
                              onClick={() => handleBulk("present")}
                              className="inline-flex items-center gap-1 h-8 px-3 rounded-xl bg-[color:var(--ok-btn)] text-white text-[12px] font-semibold disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              {bulkBusy === "present" ? "Saving…" : "All present"}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(bulkBusy)}
                              onClick={() => handleBulk("absent")}
                              className="inline-flex items-center gap-1 h-8 px-3 rounded-xl bg-[color:var(--bad-btn)] text-white text-[12px] font-semibold disabled:opacity-50"
                            >
                              <X className="w-3.5 h-3.5" />
                              {bulkBusy === "absent" ? "Saving…" : "All absent"}
                            </button>
                          </div>
                        )}
                      </div>
                      <p className="text-[12.5px] text-[color:var(--muted)]">
                        {data.pendingToday.map((c) => c.name).join(", ")}
                      </p>
                    </div>
                  )}

                  {data.backlogList.map((grp) => (
                    <div key={grp.date} className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">
                          {fmtShort(grp.date)} · {grp.classes.length} unmarked
                        </p>
                        <p className="text-[12px] text-[color:var(--muted)] truncate">
                          {grp.classes.map((c) => c.name).join(", ")}
                        </p>
                      </div>
                      {!vm?.demo && (
                        <Link
                          to={ROUTES.calendar}
                          state={{ focusDate: grp.date }}
                          onClick={() => setOpen(false)}
                          className="shrink-0 h-8 px-3 rounded-xl bg-[color:var(--surface)] border border-[color:var(--line)] text-[12px] font-semibold text-[color:var(--ink)] inline-flex items-center gap-1 hover:bg-[color:var(--hover)]"
                        >
                          Mark <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {(tab === "all" || tab === "att") && (
            <div className="space-y-2.5">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)]">
                Attendance alerts ({data.critical.length + data.atRisk.length})
              </h3>
              {data.critical.length === 0 && data.atRisk.length === 0 ? (
                <div className="rounded-xl bg-[color:var(--ok-bg)] border border-[color:var(--ok-line)] px-4 py-3 text-[13px] text-[color:var(--ok-ink)] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  All subjects are comfortably above target.
                </div>
              ) : (
                <div className="space-y-2">
                  {data.critical.map((s) => (
                    <div key={s.id || s.name} className="rounded-2xl bg-[color:var(--bad-bg)] border border-[color:var(--bad-line)] px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-[color:var(--bad-fg)] truncate">{s.name}</p>
                        <p className="text-[12px] text-[color:var(--bad-fg)]/85">
                          {s.att}/{s.held} attended · target {s.target}%
                          {s.need ? ` · attend next ${s.need}` : ""}
                        </p>
                      </div>
                      <span className="text-[16px] font-bold text-[color:var(--bad-fg)] tabular-nums">{round1(s.pct)}%</span>
                    </div>
                  ))}
                  {data.atRisk.map((s) => (
                    <div key={s.id || s.name} className="rounded-2xl bg-[color:var(--warn-bg)] border border-[color:var(--warn-line)] px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-[color:var(--warn-fg)] truncate">{s.name}</p>
                        <p className="text-[12px] text-[color:var(--warn-ink)]">
                          {s.att}/{s.held} attended · {s.spare === 0 ? "0 skips left" : `${s.spare} spare`}
                        </p>
                      </div>
                      <span className="text-[16px] font-bold text-[color:var(--warn-fg)] tabular-nums">{round1(s.pct)}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {(tab === "all" || tab === "exams") && (
            <div className="space-y-2">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)]">
                Upcoming exams & quizzes ({data.upcomingExams.length})
              </h3>
              {data.upcomingExams.length === 0 ? (
                <p className="text-[13px] text-[color:var(--muted)]">No exams or quizzes in the next 3 weeks.</p>
              ) : (
                data.upcomingExams.map((e) => (
                  <div key={e.id} className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CalendarClock className="w-4 h-4 text-[color:var(--accent-soft)] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[color:var(--ink)] truncate">{e.title}</p>
                        <p className="text-[12px] text-[color:var(--muted)] capitalize">{e.type} · {fmtShort(e.startDate)}</p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {(tab === "all" || tab === "holidays") && (
            <div className="space-y-2">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)]">
                Upcoming holidays ({data.upcomingHolidays.length})
              </h3>
              {data.upcomingHolidays.length === 0 ? (
                <p className="text-[13px] text-[color:var(--muted)]">No holidays in the next 3 weeks.</p>
              ) : (
                data.upcomingHolidays.map((h) => (
                  <div key={h.id} className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Umbrella className="w-4 h-4 text-[color:var(--ok-icon)] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[color:var(--ink)] truncate">{h.title}</p>
                        <p className="text-[12px] text-[color:var(--muted)]">
                          {fmtShort(h.startDate)}{h.endDate && h.endDate !== h.startDate ? ` – ${fmtShort(h.endDate)}` : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {(tab === "all" || tab === "updates") && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)]">
                  CR updates ({data.unreadUpdates} unread)
                </h3>
                {data.unreadUpdates > 0 && onReadAll && (
                  <button type="button" onClick={onReadAll} className="text-[12px] font-semibold text-[color:var(--accent-soft)] hover:underline">
                    Mark all read
                  </button>
                )}
              </div>
              {data.updates.length === 0 ? (
                <p className="text-[13px] text-[color:var(--muted)] flex items-center gap-1.5">
                  <Info className="w-4 h-4" /> No CR updates right now.
                </p>
              ) : (
                data.updates.slice(0, 6).map((u) => (
                  <div key={u.id || u._id} className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] px-4 py-3 flex items-start gap-2.5">
                    <Bell className="w-4 h-4 text-[color:var(--accent-soft)] shrink-0 mt-0.5" />
                    <p className="text-[13px] text-[color:var(--body)] leading-snug">{u.summary || u.title || "Official update"}</p>
                  </div>
                ))
              )}
              {!vm?.demo && (
                <div className="pt-1">
                  <Link
                    to={ROUTES.official}
                    onClick={() => setOpen(false)}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[color:var(--accent-soft)] hover:underline"
                  >
                    Open Official Schedule & Updates <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}
            </div>
          )}

          {data.critical.length > 0 && tab === "all" && !vm?.demo && (
            <div className="pt-2 flex justify-end">
              <Link
                to={ROUTES.attendance}
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[color:var(--accent)] text-white text-[13px] font-semibold"
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Review Attendance Plan
              </Link>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
