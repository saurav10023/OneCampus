import { useState } from "react";
import { cx } from "./Ui";

const SemesterMeter = ({ start, end, className }) => {
  const [now] = useState(() => Date.now());
  const s = Date.parse(start);
  const e = Date.parse(end);
  if (!s || !e || e <= s) return null;

  const pct = Math.round(Math.min(1, Math.max(0, (now - s) / (e - s))) * 100);
  const daysLeft = Math.ceil((e - now) / 86400000);
  const status =
    now < s
      ? "Hasn't started yet"
      : now > e
        ? "Ended"
        : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`;

  return (
    <div className={className}>
      <div className="flex items-baseline gap-2 mb-1.5 tabular-nums">
        <span className="text-[11.5px] font-bold uppercase tracking-wider text-[color:var(--muted)]">Semester</span>
        <span className="text-[13.5px] font-bold text-[color:var(--ink)]">{pct}%</span>
        <span className="text-[12px] text-[color:var(--muted)] ml-auto">{status}</span>
      </div>
      <div
        className="h-1.5 rounded-full bg-[color:var(--track)] overflow-hidden"
        role="progressbar"
        aria-label={`Semester ${pct}% done. ${status}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div
          className={cx("h-full rounded-full bg-[color:var(--accent-soft)] transition-[width] duration-700 motion-reduce:transition-none")}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

export default SemesterMeter;
