import { AlertTriangle, Upload } from "lucide-react";
import { Alert, Button, cx } from "./Ui";
import { BetaBadge } from "./ImportBetaWarning";

const fileCls =
  "block mt-1.5 w-full min-w-0 text-[13px] text-[color:var(--body)] " +
  "file:mr-3 file:h-10 file:px-4 file:rounded-xl file:border file:border-[color:var(--line)] file:bg-[color:var(--surface)] " +
  "file:text-[13px] file:font-semibold file:text-[color:var(--ink)] hover:file:bg-[color:var(--inset)] file:cursor-pointer";

const ImportPickStep = ({
  ttFile,
  holFile,
  onPickTt,
  onPickHol,
  busy = false,
  status = "",
  progress = 0,
  onRead,
  subtitle = "Upload a clear screenshot or photo of your timetable and/or holiday list.",
}) => (
  <div className="space-y-4">
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <p className="text-[13.5px] text-[color:var(--muted)]">{subtitle}</p>
      <BetaBadge label="OCR Beta" />
    </div>

    <Alert type="warning">
      <div className="flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>Review every subject name, weekday, start/end time, and holiday date on the next step before saving.</span>
      </div>
    </Alert>

    <div className="grid sm:grid-cols-2 gap-3">
      <label className={cx("block rounded-2xl border border-[color:var(--line)] bg-[color:var(--inset)] p-4 cursor-pointer hover:border-[color:var(--line-strong)] transition-colors")}>
        <span className="flex items-center gap-2 text-[13.5px] font-semibold text-[color:var(--ink)]">
          <Upload className="w-4 h-4 text-[color:var(--accent-soft)]" aria-hidden="true" />
          Timetable image
        </span>
        <span className="block text-[12px] text-[color:var(--muted)] mt-0.5">
          {ttFile ? ttFile.name : "JPG, PNG or WebP (max 15 MB)"}
        </span>
        <input type="file" accept="image/*" onChange={onPickTt} className={fileCls} disabled={busy} />
      </label>

      <label className={cx("block rounded-2xl border border-[color:var(--line)] bg-[color:var(--inset)] p-4 cursor-pointer hover:border-[color:var(--line-strong)] transition-colors")}>
        <span className="flex items-center gap-2 text-[13.5px] font-semibold text-[color:var(--ink)]">
          <Upload className="w-4 h-4 text-[color:var(--accent-soft)]" aria-hidden="true" />
          Holiday calendar image (optional)
        </span>
        <span className="block text-[12px] text-[color:var(--muted)] mt-0.5">
          {holFile ? holFile.name : "JPG, PNG or WebP (max 15 MB)"}
        </span>
        <input type="file" accept="image/*" onChange={onPickHol} className={fileCls} disabled={busy} />
      </label>
    </div>

    {busy && (
      <div className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] px-4 py-3 space-y-2">
        <div className="flex items-center justify-between text-[13px] font-medium text-[color:var(--ink)]">
          <span>{status || "Reading image…"}</span>
          <span className="tabular-nums text-[color:var(--muted)]">{Math.round((progress || 0) * 100)}%</span>
        </div>
        <div className="h-1.5 rounded-full bg-[color:var(--track)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[color:var(--accent)] transition-all duration-300"
            style={{ width: `${Math.max(8, Math.round((progress || 0) * 100))}%` }}
          />
        </div>
      </div>
    )}

    {onRead && (
      <div className="flex justify-end">
        <Button onClick={onRead} loading={busy} disabled={!ttFile && !holFile}>
          Read images
        </Button>
      </div>
    )}
  </div>
);

export default ImportPickStep;
