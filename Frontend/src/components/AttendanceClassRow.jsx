import { Ban, Check, HelpCircle, Lock, Minus, X } from "lucide-react";
import { afterAttend, afterSkip, round1, statusDelta } from "../lib/attendance";
import { cx } from "./Ui";

export const projectAttendance = (advice, c) => {
  if (!advice) return null;
  const { dAtt: pAtt, dHeld: pHeld } = statusDelta(c.status, "present", c.attendanceUnits || 1);
  const { dAtt: aAtt, dHeld: aHeld } = statusDelta(c.status, "absent", c.attendanceUnits || 1);
  const curA = advice.attended ?? 0;
  const curH = advice.held ?? 0;
  return {
    presentPct: afterAttend(curA + pAtt, curH + pHeld, 0),
    absentPct: afterSkip(curA + aAtt, curH + aHeld, 0),
  };
};

export const MarkButtons = ({
  status,
  locked,
  busy,
  onMark,
  presentPct,
  absentPct,
  onHelpPress,
  compact = false,
}) => {
  const act = (next) => {
    if (busy || locked) return;
    onMark(status === next ? "pending" : next);
  };

  const pLabel = status === "present" ? "Marked Present" : "Present";
  const aLabel = status === "absent" ? "Marked Absent" : "Absent";
  const eLabel = status === "excluded" ? "Excluded" : "Don't count";

  const presentTxt = presentPct != null ? `${pLabel} (${Math.round(presentPct)}%)` : pLabel;
  const absentTxt = absentPct != null ? `${aLabel} (${Math.round(absentPct)}%)` : aLabel;

  return (
    <div className={cx("flex items-center gap-1.5 flex-wrap", compact && "gap-1")}>
      <button
        type="button"
        disabled={Boolean(busy || locked)}
        onClick={(e) => { e.stopPropagation(); act("present"); }}
        aria-pressed={status === "present"}
        className={cx(
          "inline-flex items-center gap-1.5 rounded-xl font-semibold border transition-all active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed",
          compact ? "h-8 px-2.5 text-[12px]" : "h-9 px-3 text-[12.5px]",
          status === "present"
            ? "bg-[color:var(--ok-btn)] border-[color:var(--ok-btn)] text-white shadow-sm"
            : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--body)] hover:bg-[color:var(--ok-bg)] hover:text-[color:var(--ok-fg)] hover:border-[color:var(--ok-line)]"
        )}
      >
        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="tabular-nums">{presentTxt}</span>
      </button>

      <button
        type="button"
        disabled={Boolean(busy || locked)}
        onClick={(e) => { e.stopPropagation(); act("absent"); }}
        aria-pressed={status === "absent"}
        className={cx(
          "inline-flex items-center gap-1.5 rounded-xl font-semibold border transition-all active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed",
          compact ? "h-8 px-2.5 text-[12px]" : "h-9 px-3 text-[12.5px]",
          status === "absent"
            ? "bg-[color:var(--bad-btn)] border-[color:var(--bad-btn)] text-white shadow-sm"
            : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--body)] hover:bg-[color:var(--bad-bg)] hover:text-[color:var(--bad-fg)] hover:border-[color:var(--bad-line)]"
        )}
      >
        <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="tabular-nums">{absentTxt}</span>
      </button>

      <button
        type="button"
        disabled={Boolean(busy || locked)}
        onClick={(e) => { e.stopPropagation(); act("excluded"); }}
        aria-pressed={status === "excluded"}
        className={cx(
          "inline-flex items-center gap-1 rounded-xl font-medium border transition-all active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed",
          compact ? "h-8 px-2.5 text-[12px]" : "h-9 px-3 text-[12.5px]",
          status === "excluded"
            ? "bg-[color:var(--ink)] border-[color:var(--ink)] text-[color:var(--page)]"
            : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--muted)] hover:text-[color:var(--ink)] hover:border-[color:var(--line-strong)]"
        )}
      >
        <Minus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{eLabel}</span>
      </button>

      {onHelpPress && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onHelpPress(); }}
          aria-label="What do the attendance buttons do?"
          className="w-8 h-8 rounded-xl flex items-center justify-center text-[color:var(--faint)] hover:text-[color:var(--ink)] hover:bg-[color:var(--inset)] transition-colors"
        >
          <HelpCircle className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

const ADVICE_TONE = {
  bad: "bg-[color:var(--bad-bg)] border-[color:var(--bad-line)] text-[color:var(--bad-fg)]",
  warn: "bg-[color:var(--warn-bg)] border-[color:var(--warn-line)] text-[color:var(--warn-fg)]",
  ok: "bg-[color:var(--ok-bg)] border-[color:var(--ok-line)] text-[color:var(--ok-fg)]",
  info: "bg-[color:var(--info-bg)] border-[color:var(--info-line)] text-[color:var(--info-fg)]",
};

const ADVICE_DOT = {
  bad: "bg-[color:var(--bad-solid)]",
  warn: "bg-[color:var(--warn-solid)]",
  ok: "bg-[color:var(--ok-solid)]",
  info: "bg-[color:var(--info-solid)]",
};

export const AdviceLine = ({ advice }) => {
  if (!advice) return null;
  const k = advice.toneKey || "info";
  return (
    <div className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold", ADVICE_TONE[k] || ADVICE_TONE.info)}>
      <span className={cx("w-1.5 h-1.5 rounded-full shrink-0", ADVICE_DOT[k] || ADVICE_DOT.info)} aria-hidden="true" />
      <span>
        {advice.label}
        {advice.detail ? ` · ${advice.detail}` : ""}
      </span>
    </div>
  );
};

export const AttendanceClassRow = ({
  c,
  advice,
  busy = false,
  isNext = false,
  onMark,
  onInspect,
  onHelpPress,
  showAdvice = true,
}) => {
  const locked = Boolean(c.lock?.locked);
  const lockReason = c.lock?.reason;
  const cancelled = c.status === "cancelled";
  const proj = projectAttendance(advice, c);

  const edgeColor =
    c.status === "present"
      ? "var(--ok-solid)"
      : c.status === "absent"
        ? "var(--bad-solid)"
        : cancelled
          ? "var(--faint)"
          : c.color || "var(--accent-soft)";

  const metaParts = [
    c.code,
    c.type && c.type !== "lecture" ? c.type : null,
    c.attendanceUnits > 1 ? `${c.attendanceUnits} units` : null,
    c.room ? `Room ${c.room}` : null,
    c.group ? `Group: ${c.group}` : null,
  ].filter(Boolean);

  return (
    <div
      onClick={() => onInspect?.(c)}
      role={onInspect ? "button" : undefined}
      tabIndex={onInspect ? 0 : undefined}
      onKeyDown={onInspect ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onInspect(c); } } : undefined}
      className={cx(
        "relative rounded-2xl border p-3.5 sm:p-4 transition-all overflow-hidden",
        onInspect && "cursor-pointer hover:border-[color:var(--line-strong)]",
        isNext
          ? "bg-[color:var(--surface)] border-[color:var(--brand-ring)] sh-card"
          : cancelled
            ? "bg-[color:var(--inset)]/70 border-[color:var(--line-soft)] opacity-85"
            : "bg-[color:var(--surface)] border-[color:var(--line)] sh-card"
      )}
    >
      <span
        aria-hidden="true"
        className="absolute left-0 top-3 bottom-3 w-[3.5px] rounded-r-full"
        style={{ backgroundColor: edgeColor }}
      />

      <div className="pl-2.5 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {isNext && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--brand-fg)] px-2 py-0.5 text-[11px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--accent-soft)] animate-pulse" aria-hidden="true" />
                  Up next
                </span>
              )}
              <span className="text-[12.5px] font-semibold text-[color:var(--muted)] tabular-nums">
                {c.start || "--:--"}{c.end ? ` – ${c.end}` : ""}
              </span>
              {c.oneOff && (
                <span className="rounded-full bg-[color:var(--info-bg)] border border-[color:var(--info-line)] text-[color:var(--info-fg)] px-2 py-0.5 text-[11px] font-semibold">
                  Extra class
                </span>
              )}
              {cancelled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--inset)] border border-[color:var(--line)] text-[color:var(--muted)] px-2 py-0.5 text-[11px] font-semibold">
                  <Ban className="w-3 h-3" aria-hidden="true" />
                  Cancelled
                </span>
              )}
              {locked && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--inset)] border border-[color:var(--line)] text-[color:var(--muted)] px-2 py-0.5 text-[11px] font-semibold">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Locked
                </span>
              )}
            </div>

            <h4 className={cx("text-[15.5px] font-bold text-[color:var(--ink)] mt-1 leading-snug", cancelled && "line-through opacity-75")}>
              {c.name}
            </h4>
            {metaParts.length > 0 && (
              <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5 truncate">{metaParts.join(" · ")}</p>
            )}
          </div>

          {advice?.pct != null && (
            <div className="text-right shrink-0">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[color:var(--muted)]">Attendance</span>
              <span className="text-[16px] font-bold text-[color:var(--ink)] tabular-nums">{round1(advice.pct)}%</span>
            </div>
          )}
        </div>

        {(showAdvice && advice && !cancelled) || lockReason || c.cancelledBy?.title || c.reason ? (
          <div className="flex flex-wrap items-center gap-2">
            {showAdvice && advice && !cancelled && <AdviceLine advice={advice} />}
            {(c.cancelledBy?.title || c.reason || lockReason) && (
              <span className="text-[12px] text-[color:var(--muted)]">
                {c.cancelledBy?.title ? `Cancelled by ${c.cancelledBy.title}` : c.reason || lockReason}
              </span>
            )}
          </div>
        ) : null}

        <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
          <MarkButtons
            status={c.status}
            locked={locked}
            busy={busy}
            onMark={(nextStatus) => onMark?.(c, nextStatus)}
            presentPct={proj?.presentPct}
            absentPct={proj?.absentPct}
            onHelpPress={onHelpPress}
          />
          {busy && <span className="text-[12px] text-[color:var(--muted)]">Saving…</span>}
        </div>
      </div>
    </div>
  );
};
