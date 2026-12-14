import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck2, ChevronDown } from "lucide-react";
import Ring from "../Ring";
import { cx } from "../Ui";
import { Card, ROUTES } from "./Shared";

export default function AttendanceCard({ att, target = 75, demo }) {
  const [open, setOpen] = useState(false);

  if (!att) {
    return (
      <Card className="p-5 text-[13.5px] text-[color:var(--muted)]">
        Attendance summary could not be loaded.
      </Card>
    );
  }

  const pct = att.pct;
  const ok = pct == null ? true : pct >= target;
  const subjects = att.subjects || [];
  const onTarget = subjects.filter((s) => s.held > 0 && (s.pct ?? 0) >= (s.target ?? target)).length;
  const missed = Math.max(0, (att.held || 0) - (att.att || 0));

  return (
    <Card className="p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-[color:var(--inset)] border border-[color:var(--line)] flex items-center justify-center text-[color:var(--accent-soft)]">
            <CalendarCheck2 className="w-4 h-4" aria-hidden="true" />
          </span>
          <h2 className="text-[17px] font-bold tracking-tight text-[color:var(--ink)]">Attendance</h2>
        </div>
        {!demo && (
          <Link to={ROUTES.attendance} className="text-[12.5px] font-semibold text-[color:var(--accent-soft)] hover:underline">
            See all
          </Link>
        )}
      </div>

      <div className="flex items-center gap-4">
        <Ring value={pct ?? 0} size={84} stroke={8} tone={pct == null ? "neutral" : ok ? "green" : "amber"} target={target}>
          <span className="text-[17px] font-bold text-[color:var(--ink)] tabular-nums">
            {pct == null ? "–" : `${Math.round(pct)}%`}
          </span>
        </Ring>

        <div className="flex-1 grid grid-cols-3 gap-2">
          {[
            [att.att ?? 0, "Attended", "text-[color:var(--ink)]"],
            [missed, "Missed", missed > 0 ? "text-[color:var(--bad-fg)]" : "text-[color:var(--ink)]"],
            [`${onTarget}/${subjects.length}`, "On target", "text-[color:var(--ok-fg)]"],
          ].map(([val, label, cls]) => (
            <div key={label} className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] px-2 py-2.5 text-center">
              <p className={cx("text-[16px] font-bold leading-none tabular-nums", cls)}>{val}</p>
              <p className="text-[11px] font-medium text-[color:var(--muted)] mt-1.5 truncate">{label}</p>
            </div>
          ))}
        </div>
      </div>

      {subjects.length > 0 && (
        <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] overflow-hidden">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-[13px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)] transition-colors"
          >
            <span>Subject-wise ({subjects.length})</span>
            <ChevronDown className={cx("w-4 h-4 text-[color:var(--muted)] transition-transform duration-200", open && "rotate-180")} />
          </button>

          {open && (
            <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-[color:var(--line-soft)]">
              {subjects.map((s) => {
                const sp = s.pct ?? (s.held ? (s.att / s.held) * 100 : null);
                const st = s.target ?? target;
                const sOk = sp == null ? true : sp >= st;
                return (
                  <div key={s.id || s.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="font-semibold text-[color:var(--ink)] truncate">{s.name}</span>
                      <span className={cx("font-bold tabular-nums shrink-0", sp == null ? "text-[color:var(--muted)]" : sOk ? "text-[color:var(--ok-fg)]" : "text-[color:var(--bad-fg)]")}>
                        {sp == null ? "–" : `${Math.round(sp)}%`} <span className="font-normal text-[color:var(--muted)]">({s.att}/{s.held})</span>
                      </span>
                    </div>
                    <div className="relative h-1.5 rounded-full bg-[color:var(--track)] overflow-hidden">
                      <div
                        className={cx("h-full rounded-full transition-all", sp == null ? "bg-transparent" : sOk ? "bg-[color:var(--ok-solid)]" : "bg-[color:var(--bad-solid)]")}
                        style={{ width: `${Math.max(0, Math.min(100, sp || 0))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
