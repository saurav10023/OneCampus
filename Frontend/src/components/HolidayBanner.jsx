import { ChevronDown, Coffee, Sparkles, Sun } from "lucide-react";
import { cx } from "./Ui";

export const isWeekendIso = (iso = "") => {
  if (!iso) return false;
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
};

export const isHolidayEvent = (e) => e?.type === "holiday" || e?.type === "break";

export const isHolidayClass = (c) =>
  c?.status === "cancelled" &&
  (c?.cancelledBy?.type === "holiday" ||
    c?.cancelledBy?.type === "break" ||
    /holiday/i.test(c?.cancelledBy?.title || c?.reason || ""));

/**
 * Derive holiday entries for a day from explicit calendar events first,
 * falling back to `cancelledBy` metadata on that day's occurrences.
 */
export const collectDayHolidays = (events = [], iso = "", classes = []) => {
  const fromEvents = (events || []).filter((e) => {
    if (!isHolidayEvent(e)) return false;
    const s = e.startDate || e.start;
    const end = e.endDate || e.end || s;
    return Boolean(s && s <= iso && end >= iso);
  });
  if (fromEvents.length > 0) return fromEvents;

  const seen = new Set();
  const inferred = [];
  for (const c of classes || []) {
    if (!isHolidayClass(c)) continue;
    const title = c.cancelledBy?.title || c.reason || "Holiday";
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    inferred.push({
      id: `inferred-${key}`,
      title,
      type: c.cancelledBy?.type === "break" ? "break" : "holiday",
      startDate: iso,
      endDate: iso,
    });
  }
  return inferred;
};

export default function HolidayBanner({
  holidays = [],
  cancelledCount = 0,
  showClasses = false,
  onToggleClasses,
  compact = false,
  footer = null,
  className = "",
}) {
  if (!holidays.length) return null;

  const primary = holidays[0];
  const isBreak = holidays.every((h) => h.type === "break");
  const titleText = holidays.map((h) => h.title).filter(Boolean).join(" · ") || (isBreak ? "Break" : "Holiday");
  const extraNotes = holidays.map((h) => h.note).filter(Boolean);

  if (compact) {
    return (
      <div
        className={cx(
          "relative overflow-hidden rounded-2xl border border-amber-500/30 dark:border-amber-400/25",
          "bg-gradient-to-br from-amber-500/14 via-orange-500/8 to-rose-500/8",
          "px-3.5 py-3 flex items-start gap-3 min-w-0",
          className
        )}
      >
        <span className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
          <Sun className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
              {isBreak ? "Break" : "Holiday"}
            </span>
          </div>
          <p className="text-[13.5px] font-bold text-[color:var(--ink)] mt-1 break-words">{titleText}</p>
          <p className="text-[12px] text-[color:var(--body)] mt-0.5">
            No classes count against your attendance.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cx(
        "relative overflow-hidden rounded-2xl border border-amber-500/35 dark:border-amber-400/25",
        "bg-gradient-to-br from-amber-500/16 via-orange-500/10 to-rose-500/8",
        "p-4 sm:p-5 min-w-0",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full bg-amber-400/15 blur-2xl"
      />
      <div className="relative flex items-start gap-3 sm:gap-3.5 min-w-0">
        <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-500/20 border border-amber-500/30 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0 shadow-sm">
          <Sun className="w-5 h-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-500/25 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-200">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              {isBreak ? "Academic break" : "Holiday"}
            </span>
            {primary?.draft && (
              <span className="inline-flex items-center rounded-full bg-[color:var(--surface)]/80 border border-[color:var(--line)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--muted)]">
                Unconfirmed draft
              </span>
            )}
          </div>

          <h3 className="text-[16px] sm:text-[18px] font-bold text-[color:var(--ink)] mt-1.5 leading-snug break-words">
            {titleText}
          </h3>
          <p className="text-[12.5px] sm:text-[13px] text-[color:var(--body)] mt-0.5">
            {cancelledCount > 0
              ? `${cancelledCount} regular class${cancelledCount === 1 ? " is" : "es are"} off — attendance won't be affected.`
              : "Enjoy your day off. No regular classes count against your attendance."}
          </p>
          {extraNotes.length > 0 && (
            <p className="text-[12px] text-[color:var(--muted)] mt-1 break-words">{extraNotes.join(" · ")}</p>
          )}

          {onToggleClasses && cancelledCount > 0 && (
            <button
              type="button"
              onClick={onToggleClasses}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[color:var(--surface)]/80 hover:bg-[color:var(--surface)] border border-amber-500/30 px-3 py-1.5 text-[12px] font-semibold text-[color:var(--ink)] transition-colors"
            >
              <span>{showClasses ? "Hide" : "View"} {cancelledCount} off-day class{cancelledCount === 1 ? "" : "es"}</span>
              <ChevronDown className={cx("w-3.5 h-3.5 transition-transform duration-200", showClasses && "rotate-180")} />
            </button>
          )}
          {footer}
        </div>
      </div>
    </div>
  );
}

export function FreeDayBanner({
  isToday = false,
  isWeekend = false,
  label = "",
  compact = false,
  className = "",
}) {
  const badgeText = isWeekend ? "Weekend" : "Free day";
  const titleText = label
    ? `No classes ${label.toLowerCase()}`
    : isToday
      ? "No classes today"
      : "No classes scheduled";
  const bodyText = isWeekend
    ? "Enjoy your weekend — nothing scheduled on your timetable."
    : isToday
      ? "Your schedule is clear today. Catch up on anything else or take a breather."
      : "Nothing scheduled on this day. Browse another date if you're looking ahead.";

  if (compact) {
    return (
      <div
        className={cx(
          "relative overflow-hidden rounded-2xl border border-sky-500/25 dark:border-sky-400/20",
          "bg-gradient-to-br from-sky-500/12 via-indigo-500/6 to-emerald-500/8",
          "px-3.5 py-3 flex items-start gap-3 min-w-0",
          className
        )}
      >
        <span className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/25 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
          <Coffee className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
            {badgeText}
          </span>
          <p className="text-[13.5px] font-bold text-[color:var(--ink)] mt-1 break-words">{titleText}</p>
          <p className="text-[12px] text-[color:var(--body)] mt-0.5">{bodyText}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cx(
        "relative overflow-hidden rounded-2xl border border-sky-500/25 dark:border-sky-400/20",
        "bg-gradient-to-br from-sky-500/12 via-indigo-500/8 to-emerald-500/8",
        "p-4 sm:p-5 min-w-0",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full bg-sky-400/15 blur-2xl"
      />
      <div className="relative flex items-start gap-3 sm:gap-3.5 min-w-0">
        <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-sky-500/15 border border-sky-500/25 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0 shadow-sm">
          <Coffee className="w-5 h-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 border border-sky-500/25 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-200">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            {badgeText}
          </span>
          <h3 className="text-[16px] sm:text-[18px] font-bold text-[color:var(--ink)] mt-1.5 leading-snug break-words">
            {titleText}
          </h3>
          <p className="text-[12.5px] sm:text-[13px] text-[color:var(--body)] mt-0.5">
            {bodyText}
          </p>
        </div>
      </div>
    </div>
  );
}
