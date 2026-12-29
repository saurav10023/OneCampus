import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ListPlus, Plus, Trash2, X } from "lucide-react";
import { errMsg } from "../api/endpoints";
import { Alert, Button, Modal, cx } from "./Ui";

/* ------------------------------------------------------------------------------------------
   Add many subjects at once. Shared by the student's Subjects tab and the CR's Subjects panel.

   Props
     open, onClose
     existing    [{ name, code }]   subjects already there, used to flag duplicates
     createOne   async ({ name, code, credits }, index) => void   creates ONE subject (throws on failure)
     onDone      (savedCount) => void   called after at least one subject was saved (reload the list)
     withCredits show a credits box (student subjects only)
     maxTotal    optional cap on active subjects; activeCount is how many exist now
------------------------------------------------------------------------------------------ */

const MAX_ROWS = 30;
const CODE = /^[A-Za-z]{2,5}-?\d{2,4}[A-Za-z]?$/;

// "Operating Systems, OS"  "DBMS Lab - CS302"  "Engineering Maths, MA201, 4"  "CS301 Operating Systems"
const isShortForm = (p) =>
  p.length <= 10 && p.split(/\s+/).length <= 2 && !/^\d+$/.test(p) && (p.length <= 5 || (p.match(/[A-Z]/g) || []).length >= 2);

export const parseSubjects = (text) =>
  text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s+/, "").trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line
        .split(/\s*[,;\t|]\s*|\s+[-\u2013\u2014]\s+/)
        .map((p) => p.trim())
        .filter(Boolean);
      let code = "";
      let credits = "";
      let nameBits = [];

      if (parts.length === 1) {
        const m = parts[0].match(/^([A-Za-z]{2,5}-?\d{2,4}[A-Za-z]?)\s+(.+)$/);
        if (m) {
          code = m[1];
          nameBits.push(m[2]);
        } else nameBits.push(parts[0]);
      } else {
        parts.forEach((p, i) => {
          if (i > 0 && !credits && /^\d{1,2}$/.test(p)) credits = p;
          else if (!code && CODE.test(p)) code = p;
          else nameBits.push(p);
        });
        // No numbered code: a short second part is the short form
        if (!code && nameBits.length > 1 && isShortForm(nameBits[nameBits.length - 1])) code = nameBits.pop();
      }
      return { name: nameBits.join(" ").trim(), code: code.toUpperCase(), credits };
    });

// min-w-0 lets inputs shrink inside flex and grid rows instead of pushing their neighbours
const inputCls =
  "h-11 w-full min-w-0 rounded-xl bg-[color:var(--surface)] border border-[color:var(--line)] px-3 " +
  "text-[16px] sm:text-[14px] text-[color:var(--ink)] placeholder:text-[color:var(--faint)] hover:border-[color:var(--line-strong)] " +
  "focus:outline-none focus:border-[color:var(--ring)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--ring)_25%,transparent)] disabled:bg-[color:var(--inset)] disabled:opacity-60";

const StepTitle = ({ n, children, aside }) => (
  <div className="mb-2 flex flex-wrap items-center gap-2">
    <span
      aria-hidden="true"
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--inset)] border border-[color:var(--line)] text-[12px] font-bold text-[color:var(--ink)]"
    >
      {n}
    </span>
    <h3 className="text-[14px] font-semibold text-[color:var(--ink)]">{children}</h3>
    {aside && <div className="ml-auto flex flex-wrap items-center gap-1.5">{aside}</div>}
  </div>
);

const Field = ({ label, className, children }) => (
  <label className={cx("block min-w-0", className)}>
    <span className="mb-1 block px-1 text-[11px] font-semibold text-[color:var(--muted)]">{label}</span>
    {children}
  </label>
);

const Chip = ({ tone, children }) => (
  <span
    className={cx(
      "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-bold tabular-nums text-white",
      tone === "ok" ? "bg-emerald-700" : "bg-red-600",
    )}
  >
    {tone === "ok" ? <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> : <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
    {children}
  </span>
);

const BulkSubjects = ({ open, onClose, existing = [], createOne, onDone, withCredits = false, maxTotal, activeCount = 0 }) => {
  const [text, setText] = useState("");
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [focusId, setFocusId] = useState(null);
  const nextId = useRef(1);

  useEffect(() => {
    if (open) {
      setText("");
      setRows([]);
      setError("");
      setSaving(false);
      setFocusId(null);
    }
  }, [open]);

  const newRow = (r = {}) => ({ id: nextId.current++, name: "", code: "", credits: "", serverError: "", ...r });

  const lines = text.split(/\r?\n/).filter((l) => parseSubjects(l).length);
  const space = MAX_ROWS - rows.length;
  const addCount = Math.min(lines.length, space);

  const addFromText = () => {
    if (!addCount) return;
    const parsed = parseSubjects(lines.slice(0, addCount).join("\n"));
    setRows((rs) => [...rs, ...parsed.map((p) => newRow(p))]);
    setText(lines.slice(addCount).join("\n")); // lines that did not fit stay in the box
    setFocusId(null);
    setError("");
  };

  const addBlank = () => {
    if (rows.length >= MAX_ROWS) return;
    const row = newRow();
    setFocusId(row.id);
    setRows((rs) => [...rs, row]);
  };
  const removeRow = (id) => setRows((rs) => rs.filter((r) => r.id !== id));
  const edit = (id, k) => (e) => {
    const v = e.target.value;
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [k]: v, serverError: "" } : r)));
  };

  // Problem with each row, by id. A row with a problem is skipped when saving.
  const issues = useMemo(() => {
    const out = {};
    const exName = new Set(existing.map((s) => (s.name || "").trim().toLowerCase()));
    const exCode = new Set(existing.map((s) => (s.code || "").trim().toLowerCase()).filter(Boolean));
    const seenName = new Set();
    const seenCode = new Set();
    rows.forEach((r) => {
      const n = r.name.trim().toLowerCase();
      const c = r.code.trim().toLowerCase();
      let msg = "";
      if (!n) msg = "Enter a name.";
      else if (r.name.trim().length > 80) msg = "Keep the name under 80 characters.";
      else if (exName.has(n)) msg = "You already have a subject with this name.";
      else if (seenName.has(n)) msg = "This name appears twice in your list.";
      else if (c && exCode.has(c)) msg = "Another subject already uses this short form or code.";
      else if (c && seenCode.has(c)) msg = "This short form or code appears twice in your list.";
      else if (withCredits && r.credits !== "" && !(Number(r.credits) >= 0 && Number(r.credits) <= 30))
        msg = "Credits must be from 0 to 30.";
      if (n) seenName.add(n);
      if (c) seenCode.add(c);
      if (msg) out[r.id] = msg;
    });
    return out;
  }, [rows, existing, withCredits]);

  const valid = rows.filter((r) => !issues[r.id]);
  const room = maxTotal ? Math.max(0, maxTotal - activeCount) : Infinity;
  const overLimit = valid.length > room;

  const saveAll = async () => {
    if (saving || !valid.length || overLimit) return;
    setSaving(true);
    setError("");
    let ok = 0;
    let failed = 0;
    for (let i = 0; i < valid.length; i++) {
      const r = valid[i];
      try {
        await createOne({ name: r.name.trim(), code: r.code.trim(), credits: r.credits }, i);
        ok++;
        setRows((rs) => rs.filter((x) => x.id !== r.id)); // saved rows leave the list
      } catch (e) {
        failed++;
        setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, serverError: errMsg(e, "Could not save this subject") } : x)));
      }
    }
    setSaving(false);
    if (ok) onDone?.(ok);
    if (!failed && rows.length === valid.length) onClose();
    else if (failed) setError(`${ok} saved, ${failed} failed. Fix the rows marked below and save again.`);
    else setError(`${ok} saved. Fix the rows marked below to add the rest.`);
  };

  const skipped = rows.length - valid.length;
  const removeProblems = () => setRows((rs) => rs.filter((r) => !issues[r.id]));

  return (
    <Modal open={open} onClose={() => !saving && onClose()} title="Add many subjects">
      {/* Capped to the screen: the middle scrolls and the action bar stays visible */}
      <div className="@container flex max-h-[calc(100dvh-13rem)] min-w-0 flex-col sm:max-h-[calc(100dvh-11rem)]">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-0.5 pr-1">
          <Alert type="error">{error}</Alert>

          <section>
            <StepTitle n="1">Type one subject per line</StepTitle>
            {rows.length > 0 ? (
              <p id="bulk-help" className="mb-2 px-1 text-[12.5px] text-[color:var(--muted)]">
                Add more as: Subject name, Short form{withCredits ? ", Credits" : ""}
              </p>
            ) : (
              <div id="bulk-help" className="mb-2 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] px-3 py-2">
                <p className="text-[13px] font-bold text-[color:var(--ink)]">
                  Subject name<span className="text-[color:var(--ring)]"> , </span>Short form
                  {withCredits && (
                    <>
                      <span className="text-[color:var(--ring)]"> , </span>Credits
                    </>
                  )}
                </p>
                <p className="mt-0.5 text-[12.5px] text-[color:var(--muted)]">
                  Example: <span className="font-semibold text-[color:var(--body)]">Operating Systems, OS{withCredits ? ", 4" : ""}</span>.
                  Only the name is required. A subject code like CS301 also works.
                </p>
              </div>
            )}
            <textarea
              id="bulk-paste"
              aria-label="Subjects, one per line"
              aria-describedby="bulk-help"
              rows={rows.length ? 2 : 5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  if (!saving) addFromText();
                }
              }}
              disabled={saving}
              placeholder={
                rows.length
                  ? "Type or paste more subjects"
                  : withCredits
                    ? "Operating Systems, OS, 4\nDatabase Management Systems, DBMS\nEngineering Maths, MA201, 3"
                    : "Operating Systems, OS\nDatabase Management Systems, DBMS\nEngineering Maths, MA201"
              }
              className={cx(inputCls, "h-auto resize-y py-2.5 leading-relaxed")}
              autoCapitalize="words"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="hidden min-w-0 flex-1 px-1 text-[12px] text-[color:var(--muted)] sm:block">Ctrl/⌘ + Enter also adds them.</p>
              <Button
                type="button"
                size="sm"
                variant="glass"
                onClick={addFromText}
                disabled={saving || !addCount}
                className="min-h-11 w-full shrink-0 @sm:w-auto"
              >
                <ListPlus className="h-4 w-4" aria-hidden="true" />
                {addCount ? `Add ${addCount} to list` : "Add to list"}
              </Button>
            </div>
            {lines.length > space && (
              <p className="mt-1 px-1 text-[12.5px] text-[color:var(--bad-fg)]">
                The list holds {MAX_ROWS} rows. Extra lines stay in the box for the next round.
              </p>
            )}
          </section>

          <section>
            <StepTitle
              n="2"
              aside={
                rows.length > 0 && (
                  <>
                    {valid.length > 0 && <Chip tone="ok">{valid.length} ready</Chip>}
                    {skipped > 0 && <Chip tone="bad">{skipped} to fix</Chip>}
                  </>
                )
              }
            >
              Check the list
            </StepTitle>

            {rows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[color:var(--line)] px-3 py-4 text-center text-[13px] text-[color:var(--muted)]">
                Your subjects will show here so you can check them before saving.
              </p>
            ) : (
              <ul className="space-y-2">
                {rows.map((r, i) => {
                  const msg = issues[r.id] || r.serverError;
                  return (
                    <li
                      key={r.id}
                      className={cx(
                        "min-w-0 rounded-xl border p-2",
                        msg ? "border-[color:var(--bad-line)] bg-[color:var(--bad-bg)]" : "border-transparent bg-[color:var(--inset)]",
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-2">
                        <span
                          className="flex mt-[21px] h-11 w-5 shrink-0 items-center justify-center text-[12px] tabular-nums text-[color:var(--muted)]"
                          aria-hidden="true"
                        >
                          {i + 1}
                        </span>
                        <div
                          className={cx(
                            "grid min-w-0 flex-1 gap-2",
                            withCredits
                              ? "grid-cols-[minmax(0,1fr)_5.5rem] @md:grid-cols-[minmax(0,1fr)_6.5rem_5rem]"
                              : "grid-cols-1 @md:grid-cols-[minmax(0,1fr)_9rem]",
                          )}
                        >
                          <Field label="Subject name" className={cx(withCredits && "col-span-2 @md:col-span-1")}>
                            <input
                              value={r.name}
                              onChange={edit(r.id, "name")}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.nativeEvent.isComposing && i === rows.length - 1 && r.name.trim()) {
                                  e.preventDefault();
                                  addBlank();
                                }
                              }}
                              autoFocus={r.id === focusId}
                              disabled={saving}
                              placeholder="Subject name"
                              aria-label={`Subject ${i + 1} name`}
                              aria-invalid={Boolean(msg)}
                              maxLength={80}
                              className={inputCls}
                            />
                          </Field>
                          <Field label="Short form">
                            <input
                              value={r.code}
                              onChange={edit(r.id, "code")}
                              disabled={saving}
                              placeholder="Optional"
                              aria-label={`Subject ${i + 1} short form`}
                              maxLength={20}
                              autoCapitalize="characters"
                              className={inputCls}
                            />
                          </Field>
                          {withCredits && (
                            <Field label="Credits">
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                max="30"
                                value={r.credits}
                                onChange={edit(r.id, "credits")}
                                disabled={saving}
                                placeholder="0-30"
                                aria-label={`Subject ${i + 1} credits`}
                                className={inputCls}
                              />
                            </Field>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeRow(r.id)}
                          disabled={saving}
                          aria-label={`Remove subject ${i + 1}`}
                          className="mt-[21px] flex h-11 w-10 shrink-0 items-center justify-center rounded-xl text-[color:var(--muted)] transition-colors hover:bg-[color:var(--surface)] hover:text-[color:var(--bad-icon)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] motion-reduce:transition-none"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      {msg && (
                        <p className="mt-1.5 flex items-start gap-1.5 pl-7 text-[12.5px] text-[color:var(--bad-fg)]" role="alert">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="min-w-0">{msg}</span>
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="glass"
                disabled={saving || rows.length >= MAX_ROWS}
                onClick={addBlank}
                className="min-h-11"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add a row
              </Button>
              {skipped > 0 && (
                <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={removeProblems} className="min-h-11">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Remove rows to fix
                </Button>
              )}
            </div>
          </section>

          {overLimit && (
            <Alert type="warning">
              A schedule can hold {maxTotal} subjects and it has {activeCount}. Remove {valid.length - room} row
              {valid.length - room === 1 ? "" : "s"} to continue.
            </Alert>
          )}
        </div>

        <div className="mt-2 shrink-0 border-t border-[color:var(--line)] pt-3">
          {text.trim() && rows.length > 0 && (
            <p className="mb-2 text-[12.5px] text-[color:var(--muted)]">Text still in the box is not saved until you add it to the list.</p>
          )}
          <div className="flex gap-2 @sm:justify-end">
            <Button type="button" variant="glass" disabled={saving} onClick={onClose} className="min-h-11">
              Close
            </Button>
            <Button
              type="button"
              loading={saving}
              disabled={!valid.length || overLimit}
              onClick={saveAll}
              className="min-h-11 flex-1 @sm:flex-none"
            >
              {saving ? "Adding..." : valid.length ? `Add ${valid.length} subject${valid.length === 1 ? "" : "s"}` : "Add subjects"}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default BulkSubjects;