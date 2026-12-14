import { AlertTriangle, FlaskConical } from "lucide-react";
import { Alert, Button, Modal, cx } from "./Ui";

export const BetaBadge = ({ label = "Beta", className }) => (
  <span
    className={cx(
      "inline-flex items-center gap-1 rounded-full bg-[color:var(--warn-bg)] border border-[color:var(--warn-line)] text-[color:var(--warn-fg)] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide",
      className
    )}
  >
    <FlaskConical className="w-3 h-3" aria-hidden="true" />
    {label}
  </span>
);

export const ImportBetaModal = ({ open, onClose, onProceed, subjectLabel = "your schedule" }) => (
  <Modal
    open={open}
    onClose={onClose}
    title="Image Import is in Beta"
    footer={
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="glass" onClick={onClose}>Cancel</Button>
        <Button onClick={onProceed}>I understand, continue</Button>
      </div>
    }
  >
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl bg-[color:var(--warn-bg)] border border-[color:var(--warn-line)] p-4">
        <AlertTriangle className="w-5 h-5 text-[color:var(--warn-icon)] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1 text-[13.5px] text-[color:var(--warn-ink)]">
          <p className="font-semibold">Automatic reading can occasionally miss cells or misread times.</p>
          <p>Always review the extracted subjects, rooms, and timings before saving them to {subjectLabel}.</p>
        </div>
      </div>

      <Alert type="info">
        Tip: For BIT students, adding classes with the <strong>BIT Format Grid</strong> or connecting your CR&apos;s official schedule is usually even faster and 100% exact.
      </Alert>
    </div>
  </Modal>
);
