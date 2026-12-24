import { useState } from "react";
import { Link } from "react-router-dom";
import { Archive, CalendarClock, Pencil, X } from "lucide-react";
import { toDateInput } from "../api/endpoints";
import { isScheduleEnded } from "../lib/dates";
import { Button, Card, cx, fmtDate } from "./Ui";

const dismissKey = (schedule) => {
  const id = schedule?._id || schedule?.id;
  return id ? `bitattend:cr-ended-dismiss:${id}:${toDateInput(schedule.semesterEnd)}` : "";
};

const isDismissed = (key) => {
  if (!key || typeof sessionStorage === "undefined") return false;
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};

const markDismissed = (key) => {
  if (!key || typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
};

/**
 * Shown on CR Studio / CR Schedule when a non-archived official schedule's end date has passed.
 */
const OfficialScheduleEndedPrompt = ({
  schedule,
  extraEndedCount = 0,
  onArchive,
  onEdit,
  className,
}) => {
  const sid = schedule?._id || schedule?.id;
  const [dismissedKey, setDismissedKey] = useState("");

  const key = dismissKey(schedule);
  const dismissed = Boolean(key) && (dismissedKey === key || isDismissed(key));

  const ended = isScheduleEnded({
    endDate: schedule?.semesterEnd,
    status: schedule?.status,
  });

  if (!sid || !ended || dismissed) return null;

  const title =
    [schedule.branch, schedule.section && `Section ${schedule.section}`, schedule.semesterLabel]
      .filter(Boolean)
      .join(" · ") || "Official schedule";

  const dismiss = () => {
    markDismissed(key);
    setDismissedKey(key);
  };

  return (
    <Card
      role="region"
      aria-label="Official schedule ended"
      className={cx(
        "p-3.5 sm:p-4 border-[color:var(--warn-line)] bg-[color:var(--warn-bg)]/55",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-[color:var(--surface)] border border-[color:var(--warn-line)] text-[color:var(--warn-icon)] flex items-center justify-center shrink-0">
          <CalendarClock className="w-4 h-4" aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-[color:var(--ink)]">
                {title} ended on {fmtDate(schedule.semesterEnd)}
                {extraEndedCount > 0 ? ` (+${extraEndedCount} more ended)` : ""}
              </p>
              <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5 leading-snug">
                Archive this schedule when the semester is over to make it read-only and automatically archive attached students&apos; setups.
              </p>
            </div>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Remind me later"
              title="Remind me later"
              className="w-8 h-8 -mr-1 -mt-1 rounded-lg flex items-center justify-center text-[color:var(--muted)] hover:bg-[color:var(--surface)] hover:text-[color:var(--ink)] transition-colors shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {onArchive && (
              <Button size="sm" onClick={() => onArchive(schedule)}>
                <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                Archive schedule
              </Button>
            )}
            {onEdit ? (
              <Button size="sm" variant="glass" onClick={() => onEdit(schedule)}>
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                Edit dates
              </Button>
            ) : (
              <Link
                to={`/cr-studio/${sid}`}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] text-[13px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)] transition-colors"
              >
                Open schedule
              </Link>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
};

export default OfficialScheduleEndedPrompt;
