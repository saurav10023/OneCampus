import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Archive, CalendarClock, SlidersHorizontal, Trash2, X } from "lucide-react";
import { errMsg, setupsApi, toDateInput } from "../api/endpoints";
import { isScheduleEnded } from "../lib/dates";
import { useAuth } from "../context/AuthContext";
import { Alert, Button, Card, cx, fmtDate } from "./Ui";
import { ConfirmDialog } from "./Ux";
import DeleteSetupModal from "./DeleteSetupModal";

const dismissKey = (setup) =>
  setup?._id ? `bitattend:ended-dismiss:${setup._id}:${toDateInput(setup.endDate)}` : "";

const isDismissedInSession = (key) => {
  if (!key || typeof sessionStorage === "undefined") return false;
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};

const markDismissedInSession = (key) => {
  if (!key || typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
};

/**
 * Shown on student pages when an active setup's end date has passed.
 * Lets the user archive (keep history read-only), permanently delete, or extend dates.
 */
const SetupEndedPrompt = ({
  setup,
  extraEndedCount = 0,
  onArchived,
  onDeleted,
  onExtend,
  className,
}) => {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();

  const [dismissedKey, setDismissedKey] = useState("");
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveErr, setArchiveErr] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);

  const key = dismissKey(setup);
  const dismissed = Boolean(key) && (dismissedKey === key || isDismissedInSession(key));

  const ended = isScheduleEnded({
    endDate: setup?.endDate,
    timezone: setup?.timezone,
    status: setup?.status,
  });

  if (!setup?._id || !ended || dismissed) return null;

  const isCurrent = user?.activeSetupId === setup._id;

  const dismiss = () => {
    markDismissedInSession(key);
    setDismissedKey(key);
  };

  const confirmArchive = async () => {
    setArchiveBusy(true);
    setArchiveErr("");
    try {
      await setupsApi.archive(setup._id);
      await refreshUser();
      setArchiveOpen(false);
      if (onArchived) {
        await onArchived(setup);
      } else {
        navigate("/setups", { replace: true });
      }
    } catch (e) {
      setArchiveErr(errMsg(e, "Could not archive setup"));
    } finally {
      setArchiveBusy(false);
    }
  };

  const handleDeleted = async () => {
    setDeleteOpen(false);
    if (onDeleted) {
      await onDeleted(setup);
    } else {
      navigate("/setups", { replace: true });
    }
  };

  return (
    <>
      <Card
        role="region"
        aria-label="Semester ended"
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
                  {setup.name} ended on {fmtDate(setup.endDate)}
                  {extraEndedCount > 0 ? ` (+${extraEndedCount} more ended)` : ""}
                </p>
                <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5 leading-snug">
                  Archive this setup to keep your attendance history read-only, delete it permanently, or extend its end date if classes are still running.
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
              <Button
                size="sm"
                onClick={() => {
                  setArchiveErr("");
                  setArchiveOpen(true);
                }}
              >
                <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                Archive setup
              </Button>
              <Button size="sm" variant="danger" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Delete
              </Button>
              {onExtend ? (
                <Button size="sm" variant="glass" onClick={onExtend}>
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  Extend end date
                </Button>
              ) : (
                <Link
                  to={`/setups/${setup._id}?tab=settings`}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] text-[13px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)] transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  Extend end date
                </Link>
              )}
            </div>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        open={archiveOpen}
        title="Archive this setup?"
        confirmLabel="Archive setup"
        tone="primary"
        busy={archiveBusy}
        onConfirm={confirmArchive}
        onClose={() => setArchiveOpen(false)}
      >
        <p>
          <span className="font-semibold text-[color:var(--ink)]">{setup.name}</span> becomes read-only: your classes and attendance records stay saved for reference, and you can start a new setup for your next semester.
        </p>
        {isCurrent && (
          <p className="mt-2">
            Since it is your current setup, you&apos;ll be taken to Setups to pick or create your next active semester.
          </p>
        )}
        <Alert type="error" className="mt-3">
          {archiveErr}
        </Alert>
      </ConfirmDialog>

      <DeleteSetupModal
        setup={setup}
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onDeleted={handleDeleted}
      />
    </>
  );
};

export default SetupEndedPrompt;
