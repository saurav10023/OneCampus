import { Ban, Check, HelpCircle, Lock, Minus, Sun, X } from "lucide-react";
import { afterAttend, afterSkip, round1, statusDelta } from "../lib/attendance";
import { isHolidayClass } from "./HolidayBanner";
import { cx } from "./Ui";

export const projectAttendance = (advice, c) => {
  if (!advice) return null;
  const { dAtt: pAtt, dHeld: pHeld } = statusDelta(c.status, "present", c.attendanceUnits || 1);
  const { dAtt: aAtt, dHeld: aHeld } = statusDelta(c.status, "absent", c.attendanceUnits || 1);
  const { dAtt: eAtt, dHeld: eHeld } = statusDelta(c.status, "excluded", c.attendanceUnits || 1);
  const curA = advice.attended ?? 0;
  const curH = advice.held ?? 0;
  return {
    presentPct: afterAttend(curA + pAtt, curH + pHeld, 0),
    absentPct: afterSkip(curA + aAtt, curH + aHeld, 0),
    excludedPct: afterAttend(curA + eAtt, curH + eHeld, 0),
  };
};

const TAB_BASE =
  "min-w-0 flex flex-col items-center justify-center gap-0.5 rounded-lg border font-semibold leading-none " +
  "transition-all active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-ring)] " +
  "@md:flex-row @md:gap-1.5";

const TAB_IDLE = "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--body)]";

export const MarkButtons = ({
  status,
  locked,
  busy,
  onMark,
  presentPct,
  absentPct,
  excludedPct,
  onHelpPress,
  compact = false,
}) => {
  const act = (next) => {
    if (busy || locked) return;
    onMark(status === next ? "pending" : next);
  };

  const size = compact
    ? "h-10 px-1 text-[12px] @md:h-8 @md:px-2.5"
    : "h-11 px-1 text-[12px] @md:h-9 @md:px-3 @md:text-[12.5px]";

  const tabs = [
    {
      key: "present",
      Icon: Check,
      iconTone: "text-[color:var(--ok-solid)]",
      label: "Present",
      activeLabel: "Marked Present",
      pct: presentPct,
      on: "bg-[color:var(--ok-btn)] border-[color:var(--ok-btn)] text-white shadow-sm",
      off: cx(TAB_IDLE, "hover:bg-[color:var(--ok-bg)] hover:text-[color:var(--ok-fg)] hover:border-[color:var(--ok-line)]"),
    },
    {
      key: "absent",
      Icon: X,
      iconTone: "text-[color:var(--bad-solid)]",
      label: "Absent",
      activeLabel: "Marked Absent",
      pct: absentPct,
      on: "bg-[color:var(--bad-btn)] border-[color:var(--bad-btn)] text-white shadow-sm",
      off: cx(TAB_IDLE, "hover:bg-[color:var(--bad-bg)] hover:text-[color:var(--bad-fg)] hover:border-[color:var(--bad-line)]"),
    },
    {
      key: "excluded",
      Icon: Minus,
      label: "Don't count",
      activeLabel: "Excluded",
      pct: excludedPct,
      iconOnly: true,
      on: "bg-[color:var(--ink)] border-[color:var(--ink)] text-[color:var(--page)] shadow-sm",
      off: cx(TAB_IDLE, "text-[color:var(--muted)] hover:text-[color:var(--ink)] hover:border-[color:var(--line-strong)]"),
    },
  ];

  return (
    <div className="@container w-full min-w-0">
      <div className="flex items-center gap-1">
        <div
          role="group"
          aria-label="Mark attendance"
          className="grid flex-1 grid-cols-3 gap-1 rounded-xl bg-[color:var(--inset)] p-1 @md:max-w-sm"
        >
          {tabs.map(({ key, Icon, iconTone, iconOnly, label, activeLabel, pct, on, off }) => {
            const selected = status === key;
            const name = selected ? activeLabel : label;
            const hint = pct != null ? `${name} (${Math.round(pct)}%)` : name;

            return (
              <button
                key={key}
                type="button"
                disabled={Boolean(busy || locked)}
                onClick={(e) => { e.stopPropagation(); act(key); }}
                aria-pressed={selected}
                aria-label={hint}
                title={hint}
                className={cx(TAB_BASE, size, selected ? on : off)}
              >
                <span className="inline-flex h-3.5 items-center gap-1 whitespace-nowrap">
                  <Icon
                    className={cx("shrink-0", iconOnly ? "w-4 h-4" : "w-3.5 h-3.5", !selected && iconTone)}
                    strokeWidth={2.75}
                    aria-hidden="true"
                  />
                  {!iconOnly && <span>{label}</span>}
                </span>
                {pct != null && (
                  <span className="text-[11px] font-medium tabular-nums opacity-80 @md:text-[12px]">
                    {Math.round(pct)}%
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {onHelpPress && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onHelpPress(); }}
            aria-label="What do the attendance buttons do?"
            className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-[color:var(--faint)] hover:text-[color:var(--ink)] hover:bg-[color:var(--inset)] transition-colors"
          >
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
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
    <div className={cx("inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11.5px] font-semibold leading-snug", ADVICE_TONE[k] || ADVICE_TONE.info)}>
      <span className={cx("w-1.5 h-1.5 rounded-full shrink-0", ADVICE_DOT[k] || ADVICE_DOT.info)} aria-hidden="true" />
      <span className="min-w-0">
        {advice.label}
        {advice.detail ? ` · ${advice.detail}` : ""}
      </span>
    </div>
  );
};

const Badge = ({ className, children }) => (
  <span className={cx("inline-flex items-center gap-1 rounded-md border px-1.5 py-px text-[10.5px] font-semibold", className)}>
    {children}
  </span>
);

const NEUTRAL_BADGE = "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--muted)]";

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
  const holidayCancelled = isHolidayClass(c);
  const proj = projectAttendance(advice, c);
  const note = holidayCancelled
    ? `Off for ${c.cancelledBy?.title || c.reason || "Holiday"}`
    : c.cancelledBy?.title
      ? `Cancelled by ${c.cancelledBy.title}`
      : c.reason || lockReason;
  const adviceVisible = showAdvice && advice && !cancelled;

  const edgeColor =
    c.status === "present"
      ? "var(--ok-solid)"
      : c.status === "absent"
        ? "var(--bad-solid)"
        : holidayCancelled
          ? "var(--warn-solid)"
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

  const handleKeyDown = (e) => {
    // Ignore key presses coming from the buttons inside the card.
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onInspect(c);
    }
  };

  return (
    <div
      onClick={() => onInspect?.(c)}
      role={onInspect ? "button" : undefined}
      tabIndex={onInspect ? 0 : undefined}
      onKeyDown={onInspect ? handleKeyDown : undefined}
      className={cx(
        "relative rounded-2xl border py-3 pr-3 pl-4 sm:py-3.5 sm:pr-4 sm:pl-5 transition-all overflow-hidden",
        onInspect && "cursor-pointer hover:border-[color:var(--line-strong)]",
        isNext
          ? "bg-[color:var(--surface)] border-[color:var(--brand-ring)] sh-card"
          : holidayCancelled
            ? "bg-amber-500/[0.06] border-amber-500/25"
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

      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] font-semibold text-[color:var(--muted)] tabular-nums">
                {c.start || "--:--"}{c.end ? ` – ${c.end}` : ""}
              </span>
              {isNext && (
                <Badge className="bg-[color:var(--brand-bg)] border-[color:var(--brand-line)] text-[color:var(--brand-fg)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--accent-soft)] animate-pulse" aria-hidden="true" />
                  Up next
                </Badge>
              )}
              {c.oneOff && (
                <Badge className="bg-[color:var(--info-bg)] border-[color:var(--info-line)] text-[color:var(--info-fg)]">
                  Extra class
                </Badge>
              )}
              {holidayCancelled ? (
                <Badge className="bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300">
                  <Sun className="w-3 h-3" aria-hidden="true" />
                  Holiday
                </Badge>
              ) : cancelled ? (
                <Badge className={NEUTRAL_BADGE}>
                  <Ban className="w-3 h-3" aria-hidden="true" />
                  Cancelled
                </Badge>
              ) : null}
              {locked && (
                <Badge className={NEUTRAL_BADGE}>
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Locked
                </Badge>
              )}
              {busy && (
                <span role="status" className="text-[11px] text-[color:var(--muted)]">Saving…</span>
              )}
              {onHelpPress && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onHelpPress(); }}
                  aria-label="What do the attendance buttons do?"
                  className="-my-1.5 -ml-1 p-1.5 rounded-lg text-[color:var(--faint)] hover:text-[color:var(--ink)] transition-colors"
                >
                  <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <h4 className={cx("text-[14.5px] sm:text-[15.5px] font-bold text-[color:var(--ink)] mt-0.5 leading-snug line-clamp-2", cancelled && !holidayCancelled && "line-through opacity-75", holidayCancelled && "opacity-85")}>
              {c.name}
            </h4>
            {metaParts.length > 0 && (
              <p className="text-[12px] text-[color:var(--muted)] truncate">{metaParts.join(" · ")}</p>
            )}
          </div>

          {advice?.pct != null && (
            <div className="text-right shrink-0">
              <span className="block text-[17px] font-bold text-[color:var(--ink)] tabular-nums leading-tight">{round1(advice.pct)}%</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[color:var(--muted)]">Attendance</span>
            </div>
          )}
        </div>

        {(adviceVisible || note) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {adviceVisible && <AdviceLine advice={advice} />}
            {note && <span className="text-[11.5px] text-[color:var(--muted)]">{note}</span>}
          </div>
        )}

        <MarkButtons
          status={c.status}
          locked={locked}
          busy={busy}
          onMark={(nextStatus) => onMark?.(c, nextStatus)}
          presentPct={proj?.presentPct}
          absentPct={proj?.absentPct}
          excludedPct={proj?.excludedPct}
        />
      </div>
    </div>
  );
};