import { useEffect, useState } from "react";
import { errMsg, setupsApi } from "../api/endpoints";
import { useAuth } from "../context/AuthContext";
import ConfirmDeleteCountdown, { DELETE_DELAY_SECONDS } from "./ConfirmDeleteCountdown";
import { Alert, Button, Modal } from "./Ui";

const DELETE_DELAY = DELETE_DELAY_SECONDS; // seconds the user has to stop a confirmed delete

const DeleteSetupModalInner = ({ setup, onClose, onDeleted, impact: givenImpact = null }) => {
  const { refreshUser } = useAuth();
  const [step, setStep] = useState("confirm"); // "confirm" | "counting" | "deleting"
  const [alsoUnpublish, setAlsoUnpublish] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [fetchedImpact, setFetchedImpact] = useState(null);

  const published = Boolean(setup?.publishedAs);
  const impact = givenImpact ?? fetchedImpact;

  useEffect(() => {
    if (givenImpact || !setup?._id) return undefined;
    let alive = true;
    setupsApi
      .deleteImpact(setup._id)
      .then((d) => alive && setFetchedImpact(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [setup?._id, givenImpact]);

  const remove = async () => {
    if (!setup?._id) return;
    setStep("deleting");
    try {
      await setupsApi.remove(setup._id, setup.name, published ? alsoUnpublish : undefined);
      await refreshUser();
      onDeleted?.(setup);
    } catch (e) {
      setDeleteError(errMsg(e, "Could not delete the setup"));
      setStep("confirm");
    }
  };

  const handleClose = () => {
    if (step === "deleting") return;
    onClose?.();
  };

  const counts = impact?.counts || {};

  return (
    <Modal open onClose={handleClose} title={step === "confirm" ? "Delete this setup?" : "Deleting setup"}>
      {step === "confirm" ? (
        <div className="space-y-4">
          <p className="text-[13.5px] text-[color:var(--body)] break-words">
            <span className="font-semibold text-[color:var(--ink)]">{setup?.name}</span> and everything inside it will be permanently deleted. This cannot be undone.
          </p>

          {impact?.counts && (
            <div className="grid grid-cols-3 gap-2">
              {[
                ["Subjects", counts.subjects ?? 0],
                ["Classes", counts.occurrences ?? 0],
                ["Marks", counts.attendanceRecords ?? 0],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-[color:var(--inset)] px-3 py-2 text-center">
                  <p className="text-[16px] font-semibold text-[color:var(--ink)] tabular-nums leading-tight">{value}</p>
                  <p className="text-[11px] text-[color:var(--muted)]">{label}</p>
                </div>
              ))}
            </div>
          )}

          {published && (
            <fieldset className="space-y-2.5 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] p-3">
              <legend className="px-1 text-[12.5px] font-semibold text-[color:var(--ink)]">
                This setup is published. What should happen to the listing?
              </legend>
              {[
                [true, "Take the listing down (copies people already made keep working)"],
                [false, "Keep it listed (it can no longer be refreshed)"],
              ].map(([value, label]) => (
                <label key={String(value)} className="flex items-start gap-2.5 text-[13px] text-[color:var(--ink)] cursor-pointer">
                  <input
                    type="radio"
                    name="alsoUnpublish"
                    checked={alsoUnpublish === value}
                    onChange={() => setAlsoUnpublish(value)}
                    className="mt-0.5 accent-indigo-600"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>
          )}

          <Alert type="error">{deleteError}</Alert>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="glass" className="w-full sm:w-auto" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              variant="danger"
              className="w-full sm:w-auto"
              disabled={published && alsoUnpublish === null}
              onClick={() => {
                setDeleteError("");
                setStep("counting");
              }}
            >
              Confirm delete ({DELETE_DELAY}s timer)
            </Button>
          </div>
        </div>
      ) : (
        <ConfirmDeleteCountdown
          seconds={DELETE_DELAY}
          busy={step === "deleting"}
          itemLabel="my setup"
          onStop={handleClose}
          onComplete={remove}
        />
      )}
    </Modal>
  );
};

const DeleteSetupModal = ({ open, setup, ...rest }) =>
  open && setup ? <DeleteSetupModalInner key={setup._id} setup={setup} {...rest} /> : null;

export default DeleteSetupModal;
