import { Link } from "react-router-dom";
import { Bell, CalendarRange, CheckCircle2, Clock, Link2 } from "lucide-react";
import { Badge, cx } from "../Ui";
import { Card, ROUTES, Title, dayName, fmtShort, tone } from "./Shared";

export function WeekCard({ week = [], demo }) {
  if (!week.length) return null;
  return (
    <Card className="p-4 sm:p-5">
      <Title
        right={
          !demo && (
            <Link to="/timetable" className="text-[12.5px] font-semibold text-[color:var(--accent-soft)] hover:underline">
              Full timetable
            </Link>
          )
        }
      >
        This week
      </Title>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {week.map((d) => {
          const activeClasses = (d.classes || []).filter((c) => c.status !== "cancelled");
          return (
            <div
              key={d.date}
              className={cx(
                "rounded-2xl border p-3 flex flex-col gap-2 min-w-0",
                d.isToday
                  ? "bg-[color:var(--brand-bg)] border-[color:var(--brand-ring)]"
                  : "bg-[color:var(--inset)] border-[color:var(--line-soft)]"
              )}
            >
              <div className="flex items-baseline justify-between gap-1">
                <span className={cx("text-[12.5px] font-bold", d.isToday ? "text-[color:var(--brand-fg)]" : "text-[color:var(--ink)]")}>
                  {dayName(d.date)}
                </span>
                <span className="text-[11px] text-[color:var(--muted)] tabular-nums">{fmtShort(d.date)}</span>
              </div>

              {activeClasses.length === 0 ? (
                <p className="text-[11.5px] text-[color:var(--faint)] py-1">No classes</p>
              ) : (
                <div className="space-y-1.5">
                  {activeClasses.slice(0, 4).map((c) => (
                    <div key={c.id} className="rounded-lg bg-[color:var(--surface)] border border-[color:var(--line-soft)] px-2 py-1 text-[11.5px]">
                      <p className="font-bold text-[color:var(--ink)] truncate">{c.code || c.name}</p>
                      <p className="text-[10.5px] text-[color:var(--muted)] tabular-nums">{c.start}</p>
                    </div>
                  ))}
                  {activeClasses.length > 4 && (
                    <p className="text-[11px] font-medium text-[color:var(--muted)]">+{activeClasses.length - 4} more</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export function EventsCard({ events = [], today, demo }) {
  const upcoming = events
    .filter((e) => (e.endDate || e.startDate) >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 5);

  return (
    <Card className="p-4 sm:p-5 h-full">
      <Title
        right={
          !demo && (
            <Link to={ROUTES.calendar} className="text-[12.5px] font-semibold text-[color:var(--accent-soft)] hover:underline">
              Calendar
            </Link>
          )
        }
      >
        Coming up
      </Title>

      {upcoming.length === 0 ? (
        <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] p-5 text-center space-y-1">
          <CalendarRange className="w-5 h-5 mx-auto text-[color:var(--faint)]" aria-hidden="true" />
          <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">Nothing on the horizon</p>
          <p className="text-[12px] text-[color:var(--muted)]">Exams, quizzes and holidays appear here.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {upcoming.map((e) => (
            <div key={e.id} className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] px-3.5 py-2.5 flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[color:var(--ink)] truncate">{e.title}</p>
                <p className="text-[12px] text-[color:var(--muted)] inline-flex items-center gap-1 mt-0.5 tabular-nums">
                  <Clock className="w-3 h-3" />
                  {fmtShort(e.startDate)}
                  {e.endDate && e.endDate !== e.startDate ? ` – ${fmtShort(e.endDate)}` : ""}
                </p>
              </div>
              <Badge tone={tone[e.type] || "neutral"} className="capitalize shrink-0">
                {e.type}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function OfficialCard({ official, onReadAll, demo }) {
  const updates = official?.updates || [];
  const unread = official?.unread || 0;

  return (
    <Card className="p-4 sm:p-5 h-full">
      <Title
        right={
          <div className="flex items-center gap-3">
            {unread > 0 && onReadAll && (
              <button type="button" onClick={onReadAll} className="text-[12px] font-semibold text-[color:var(--accent-soft)] hover:underline">
                Mark read
              </button>
            )}
            {!demo && (
              <Link to={ROUTES.official} className="text-[12.5px] font-semibold text-[color:var(--accent-soft)] hover:underline">
                Official
              </Link>
            )}
          </div>
        }
      >
        Updates {unread > 0 && <Badge tone="brand">{unread} new</Badge>}
      </Title>

      {!official?.joined ? (
        <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] p-5 text-center space-y-2">
          <Link2 className="w-5 h-5 mx-auto text-[color:var(--accent-soft)]" aria-hidden="true" />
          <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">
            {official?.joinable ? "Your CR has published a schedule" : "Not following an official schedule"}
          </p>
          <p className="text-[12px] text-[color:var(--muted)]">
            {official?.joinable
              ? "Connect it to receive automatic class updates and holidays."
              : "Once your CR publishes one, you can join from the Official tab."}
          </p>
          {!demo && (
            <div className="pt-1">
              <Link
                to={ROUTES.official}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[color:var(--accent)] text-white text-[12.5px] font-semibold"
              >
                {official?.joinable ? "Review & connect" : "Check official schedules"}
              </Link>
            </div>
          )}
        </div>
      ) : updates.length === 0 ? (
        <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] p-5 text-center space-y-1">
          <CheckCircle2 className="w-5 h-5 mx-auto text-[color:var(--ok-icon)]" aria-hidden="true" />
          <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">All caught up</p>
          <p className="text-[12px] text-[color:var(--muted)]">Schedule changes from your CR appear here.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {updates.slice(0, 4).map((u) => {
            const isUnread = !u.read && !u.readAt;
            return (
              <div
                key={u.id || u._id}
                className={cx(
                  "rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5",
                  isUnread
                    ? "bg-[color:var(--brand-bg)]/60 border-[color:var(--brand-line)]"
                    : "bg-[color:var(--inset)] border-[color:var(--line-soft)]"
                )}
              >
                <Bell className={cx("w-4 h-4 shrink-0 mt-0.5", isUnread ? "text-[color:var(--accent-soft)]" : "text-[color:var(--muted)]")} aria-hidden="true" />
                <p className="text-[13px] text-[color:var(--body)] leading-snug">{u.summary || u.title || "Official update"}</p>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
