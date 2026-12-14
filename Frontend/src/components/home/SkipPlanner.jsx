import { useMemo, useState } from "react";
import { Calculator, ChevronDown, Minus, Plus } from "lucide-react";
import { cx } from "../Ui";
import { semesterPlan } from "../../lib/attendance";
import { Card } from "./Shared";

export default function SkipPlanner({ att, target = 75, remaining, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [skipMore, setSkipMore] = useState(0);

  const stats = useMemo(() => {
    const subjects = att?.subjects || [];
    let totalAtt = att?.att || 0;
    let totalHeld = att?.held || 0;
    let totalLeft = 0;

    if (remaining?.bySubject) {
      totalLeft = Object.values(remaining.bySubject).reduce((a, b) => a + (Number(b) || 0), 0);
    } else {
      totalLeft = subjects.reduce((a, s) => a + (Number(s.left) || 0), 0);
    }

    const effectiveLeft = Math.max(skipMore, totalLeft);
    const totalSem = totalHeld + effectiveLeft;
    const plan = semesterPlan(totalAtt, totalHeld, totalLeft, target);
    const projectedPct =
      totalSem > 0 ? Math.round(((totalAtt + Math.max(0, effectiveLeft - skipMore)) / totalSem) * 1000) / 10 : null;
    const minIfSkipMore = totalHeld + skipMore > 0 ? Math.round((totalAtt / (totalHeld + skipMore)) * 1000) / 10 : null;

    return {
      totalAtt,
      totalHeld,
      totalLeft,
      plan,
      projectedPct,
      minIfSkipMore,
    };
  }, [att, remaining, skipMore, target]);

  if (!att || !(att.held > 0)) return null;

  return (
    <Card className="p-4 sm:p-5 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 text-left focus:outline-none"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--accent-soft)] flex items-center justify-center shrink-0">
            <Calculator className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[16px] font-bold text-[color:var(--ink)]">Skip planner</h2>
            <p className="text-[12px] text-[color:var(--muted)] truncate">
              {stats.plan
                ? stats.plan.canReach
                  ? `Can skip up to ${stats.plan.canSkip} class${stats.plan.canSkip === 1 ? "" : "es"} this semester`
                  : `Max possible: ${Math.round(stats.plan.best)}%`
                : "Test skipping classes before deciding"}
            </p>
          </div>
        </div>
        <ChevronDown className={cx("w-4 h-4 text-[color:var(--muted)] transition-transform duration-200 shrink-0", open && "rotate-180")} />
      </button>

      {open && (
        <div className="mt-4 pt-4 border-t border-[color:var(--line-soft)] space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">Simulate skipping classes</p>
              <p className="text-[12px] text-[color:var(--muted)]">Slide or tap +/- to preview the impact</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSkipMore((v) => Math.max(0, v - 1))}
                aria-label="Decrease simulated skips"
                className="w-8 h-8 rounded-lg bg-[color:var(--inset)] border border-[color:var(--line)] flex items-center justify-center hover:bg-[color:var(--hover)]"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="min-w-[2.5rem] text-center text-[15px] font-bold text-[color:var(--ink)] tabular-nums">
                {skipMore}
              </span>
              <button
                type="button"
                onClick={() => setSkipMore((v) => Math.min(25, v + 1))}
                aria-label="Increase simulated skips"
                className="w-8 h-8 rounded-lg bg-[color:var(--inset)] border border-[color:var(--line)] flex items-center justify-center hover:bg-[color:var(--hover)]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={25}
            value={skipMore}
            onChange={(e) => setSkipMore(Number(e.target.value))}
            aria-label="Classes to skip"
            className="w-full accent-[color:var(--accent)] cursor-pointer"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] p-3">
              <p className="text-[11.5px] font-medium text-[color:var(--muted)]">Immediate impact</p>
              <p
                className={cx(
                  "text-[20px] font-bold tabular-nums mt-0.5",
                  (stats.minIfSkipMore ?? 0) >= target ? "text-[color:var(--ok-fg)]" : "text-[color:var(--bad-fg)]"
                )}
              >
                {stats.minIfSkipMore == null ? "–" : `${stats.minIfSkipMore}%`}
              </p>
              <p className="text-[11px] text-[color:var(--muted)] mt-0.5">
                {stats.totalAtt}/{stats.totalHeld + skipMore} units
              </p>
            </div>

            <div className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] p-3">
              <p className="text-[11.5px] font-medium text-[color:var(--muted)]">
                {stats.totalLeft > 0 ? "Semester finish" : "With remaining"}
              </p>
              <p
                className={cx(
                  "text-[20px] font-bold tabular-nums mt-0.5",
                  (stats.projectedPct ?? 0) >= target ? "text-[color:var(--ok-fg)]" : "text-[color:var(--warn-fg)]"
                )}
              >
                {stats.projectedPct == null ? "–" : `${stats.projectedPct}%`}
              </p>
              <p className="text-[11px] text-[color:var(--muted)] mt-0.5">
                Target: {target}%
              </p>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
