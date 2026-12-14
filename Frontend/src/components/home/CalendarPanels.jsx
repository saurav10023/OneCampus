import { Link } from "react-router-dom";
import { Bell, CalendarRange, CheckCircle2, Clock, Link2 } from "lucide-react";
import { Badge, cx } from "../Ui";
import { Card, ROUTES, Title, dayName, fmtShort, tone } from "./Shared";

// Keep your existing imports (Card, Link, cx, dayName, fmtShort) and add these two.
// If this file already imports useState or useId, merge them.
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";

export function WeekCard({ week = [], demo }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  if (!week.length) return null;

  const days = week.map((d) => ({
    ...d,
    active: (d.classes || []).filter((c) => c.status !== "cancelled"),
  }));
  const total = days.reduce((sum, d) => sum + d.active.length, 0);
  const today = days.find((d) => d.isToday);
  const plural = (n) => `${n} ${n === 1 ? "class" : "classes"}`;

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <h3 className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls={panelId}
            className="group flex w-full items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-ring)]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] text-[color:var(--muted)] group-hover:text-[color:var(--ink)] group-hover:border-[color:var(--line-strong)] transition-colors">
              <ChevronDown className={cx("h-4 w-4 transition-transform duration-300", open && "rotate-180")} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-bold leading-snug text-[color:var(--ink)]">This week</span>
              <span className="block truncate text-[12px] font-normal text-[color:var(--muted)]">
                {plural(total)}
                {today ? ` · ${today.active.length} today` : ""}
              </span>
            </span>
          </button>
        </h3>

        {!demo && (
          <Link to="/timetable" className="shrink-0 text-[12.5px] font-semibold text-[color:var(--accent-soft)] hover:underline">
            Full timetable
          </Link>
        )}
      </div>

      <div
        id={panelId}
        className={cx(
          "grid transition-[grid-template-rows,visibility] duration-300 ease-out motion-reduce:transition-none",
          open ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          {/* Stacked day rows when narrow, seven columns when the card is wide. */}
          <div className="@container pt-3">
            <ul className="grid grid-cols-1 gap-1.5 @4xl:grid-cols-7 @4xl:gap-2">
              {days.map((d) => (
                <li
                  key={d.date}
                  aria-current={d.isToday ? "date" : undefined}
                  className={cx(
                    "flex min-w-0 gap-2.5 rounded-xl border p-2 @4xl:flex-col @4xl:gap-2",
                    d.isToday
                      ? "bg-[color:var(--brand-bg)] border-[color:var(--brand-ring)]"
                      : "bg-[color:var(--inset)] border-[color:var(--line-soft)]"
                  )}
                >
                  <div className="w-12 shrink-0 self-center @4xl:flex @4xl:w-auto @4xl:items-baseline @4xl:justify-between @4xl:gap-1 @4xl:self-auto">
                    <span className={cx("block text-[12.5px] font-bold", d.isToday ? "text-[color:var(--brand-fg)]" : "text-[color:var(--ink)]")}>
                      {dayName(d.date)}
                    </span>
                    <span className="block text-[11px] text-[color:var(--muted)] tabular-nums">{fmtShort(d.date)}</span>
                  </div>

                  {d.active.length === 0 ? (
                    <p className="self-center text-[11.5px] text-[color:var(--faint)] @4xl:self-auto">No classes</p>
                  ) : (
                    <ul className="grid min-w-0 flex-1 grid-cols-2 content-start gap-1.5 @sm:grid-cols-3 @xl:grid-cols-4 @3xl:grid-cols-6 @4xl:flex-none @4xl:grid-cols-1">
                      {d.active.map((c) => (
                        <li
                          key={c.id}
                          title={c.name}
                          className="min-w-0 rounded-lg border border-[color:var(--line-soft)] bg-[color:var(--surface)] px-2 py-1"
                        >
                          <p className="truncate text-[11.5px] font-bold text-[color:var(--ink)]">{c.code || c.name}</p>
                          <p className="text-[10.5px] text-[color:var(--muted)] tabular-nums">{c.start}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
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
