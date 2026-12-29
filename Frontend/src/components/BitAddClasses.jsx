import { Fragment, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, CheckCircle2, ChevronDown, Lock, Plus, X } from "lucide-react";
import { errMsg, rulesApi } from "../api/endpoints";
import { WEEKDAYS } from "../lib/dates";
import { Alert, Button, Field, Modal, cx } from "./Ui";

// BIT periods (same as the mobile app). Edit here if the college timing changes.
const PERIODS = [
  ["08:00", "08:50"], ["09:00", "09:50"], ["10:00", "10:50"], ["11:00", "11:50"], ["12:00", "12:50"],
  ["13:30", "14:20"], ["14:30", "15:20"], ["15:30", "16:20"], ["16:30", "17:20"],
];
const LUNCH_BEFORE = 5; // index of the first afternoon period
const DAYS = [1, 2, 3, 4, 5, 6, 0];
const TYPES = ["lecture", "lab", "tutorial"];
const BLANK_BRUSH = { subjectKey: "", classType: "lecture", room: "", professor: "" };

const idOf = (x) => x?._id || x?.id;
const refOf = (r) => r.subject?._id || r.subject?.id || r.subjectId || r.subject;
// Labs count once per block. Lectures and tutorials count once per period.
const unitsOf = (b) => (b.classType === "lab" ? 1 : b.to - b.from + 1);
const t12 = (t) => `${Number(t.slice(0, 2)) % 12 || 12}${t.slice(2)}`;
const today = () => new Date().getDay(); // 0 = Sunday, which is the last tab
const dayName = (d) => WEEKDAYS[d].slice(0, 3);
const shortName = (name = "") => {
  const words = String(name).trim().split(/\s+/).filter((w) => w && !/^(and|of|the|&)$/i.test(w));
  if (words.length <= 1) return words[0]?.slice(0, 6).toUpperCase() || "SUB";
  return words.map((w) => w[0]).join("").slice(0, 5).toUpperCase();
};
const tint = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, var(--surface))`;

const slotIndexOfTime = (start) => PERIODS.findIndex((p) => p[0] === start);
const overlaps = (rule, i) =>
  String(rule.startTime || "") < PERIODS[i][1] && String(rule.endTime || "") > PERIODS[i][0];

// Draft cells are keyed "weekday-periodNumber" (periods start at 1).
// Back-to-back periods with the same details become one class. Lunch always splits.
export const buildMergedBitRules = (draftGrid, existingRules = []) => {
  const live = existingRules.filter((r) => r.isActive !== false);
  const blocks = [];
  DAYS.forEach((day) => {
    let last = null;
    PERIODS.forEach((_, i) => {
      const taken = live.some((r) => Number(r.weekday) === day && overlaps(r, i));
      const c = taken ? null : draftGrid[`${day}-${i + 1}`];
      if (!c) {
        last = null;
        return;
      }
      const same =
        last && i !== LUNCH_BEFORE && last.subjectId === c.subjectId && last.classType === c.classType &&
        (last.room || "") === (c.room || "") && (last.professor || "") === (c.professor || "");
      if (same) last.to = i;
      else {
        last = { ...c, day, from: i, to: i };
        blocks.push(last);
      }
    });
  });

  return blocks.map((b) => ({
    subjectId: b.subjectId,
    weekday: b.day,
    startTime: PERIODS[b.from][0],
    endTime: PERIODS[b.to][1],
    classType: b.classType,
    attendanceUnits: unitsOf(b),
    ...(b.room ? { room: b.room } : {}),
    ...(b.professor ? { professor: b.professor } : {}),
  }));
};

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-ring)]";
const ON = "bg-[color:var(--accent)] border-[color:var(--accent)] text-white";

const OFF = "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--body)] hover:bg-[color:var(--inset)]";
const LABEL = "mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-[color:var(--muted)]";
// One swipeable line on phones, wrapping rows when there is room.
const CHIP_ROW = "flex gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap";

const Chip = ({ on, onClick, dot, title, children }) => (
  <button
    type="button"
    title={title}
    aria-pressed={on}
    onClick={onClick}
    className={cx("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[12.5px] font-bold transition-colors", FOCUS, on ? ON : OFF)}
  >
    {dot && <span aria-hidden="true" className="h-2 w-2 rounded-full ring-1 ring-white/60" style={{ backgroundColor: dot }} />}
    {children}
  </button>
);

const BitAddClasses = ({ open, onClose, setupId, subjects = [], existingRules = [], onDone, onOpenCustomGrid }) => {
  const [day, setDay] = useState(today);
  const [brush, setBrush] = useState(BLANK_BRUSH);
  const [cells, setCells] = useState({});
  const [showDetails, setShowDetails] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Reset only when the dialog opens, so a parent refresh never wipes unsaved periods.
  useEffect(() => {
    if (!open) return;
    setDay(today());
    setBrush(BLANK_BRUSH);
    setCells({});
    setShowDetails(false);
    setDiscard(false);
    setError("");
  }, [open]);

  const activeSubjects = subjects.filter((s) => !s.archivedAt && s.isActive !== false);
  const liveRules = existingRules.filter((r) => r.isActive !== false);
  const pending = buildMergedBitRules(cells, existingRules);
  const blocks = pending.map((r) => ({
    ...r,
    day: r.weekday,
    from: slotIndexOfTime(r.startTime),
    to: PERIODS.findIndex((p) => p[1] === r.endTime),
  }));
  const total = blocks.reduce((n, b) => n + b.attendanceUnits, 0);

  const find = (k) => subjects.find((s) => idOf(s) === k);
  const nameOf = (k) => find(k)?.name || "Subject";
  const codeOf = (k) => find(k)?.code || shortName(find(k)?.name);
  const colorOf = (k) => find(k)?.color || "var(--accent-soft)";

  const takenBy = (d, i) => liveRules.find((r) => Number(r.weekday) === d && overlaps(r, i));

  // Everything a period needs to draw itself, shared by the phone list and the week grid.
  const slot = (d, i) => {
    const taken = takenBy(d, i);
    const cell = taken ? null : cells[`${d}-${i + 1}`];
    const key = cell?.subjectId || (taken ? refOf(taken) : null);
    const block = cell && blocks.find((b) => b.day === d && i >= b.from && i <= b.to);
    return {
      cell,
      taken,
      key,
      color: key ? colorOf(key) : null,
      units: block && block.from === i ? block.attendanceUnits : null,
      label: `${WEEKDAYS[d]} ${t12(PERIODS[i][0])} to ${t12(PERIODS[i][1])}, ${cell ? `${nameOf(key)}, selected` : taken ? "already added" : "free"}`,
    };
  };

  const setB = (k, v) => {
    setError("");
    setBrush((b) => ({ ...b, [k]: v }));
  };

  const tap = (d, i) => {
    const id = `${d}-${i + 1}`;
    const cur = cells[id];
    const clear = cur && (!brush.subjectKey || cur.subjectId === brush.subjectKey);
    if (!clear && !brush.subjectKey) {
      setError("Pick a subject first, then tap its periods.");
      return;
    }
    setError("");
    setDiscard(false);
    setCells((all) => {
      const next = { ...all };
      if (clear) delete next[id];
      else {
        next[id] = {
          subjectId: brush.subjectKey,
          classType: brush.classType,
          room: brush.room.trim(),
          professor: brush.professor.trim(),
        };
      }
      return next;
    });
  };

  // Closing with unsaved periods asks before discarding.
  const requestClose = () => {
    if (saving) return;
    if (blocks.length && !discard) setDiscard(true);
    else onClose();
  };

  const save = async () => {
    if (saving || !pending.length) return;
    setSaving(true);
    setError("");
    const left = { ...cells };
    const failed = [];
    let created = 0;
    for (const rule of pending) {
      const from = slotIndexOfTime(rule.startTime);
      const to = PERIODS.findIndex((p) => p[1] === rule.endTime);
      try {
        await rulesApi.create(setupId, rule);
        created += 1;
        for (let i = from; i <= to; i += 1) delete left[`${rule.weekday}-${i + 1}`];
      } catch (e) {
        failed.push(`${WEEKDAYS[rule.weekday]} ${t12(rule.startTime)}: ${errMsg(e, "could not be added")}`);
      }
    }
    // Only the classes that failed stay selected, so pressing add again cannot duplicate.
    setCells(left);
    setSaving(false);
    if (created) onDone?.(created);
    if (failed.length) setError(`${created} added. ${failed.join(" | ")}. Press Add classes to retry.`);
    else onClose();
  };

  const details = [brush.room, brush.professor].filter(Boolean).join(" · ");

  const footer = discard ? (
    <div className="space-y-2.5">
      <Alert type="warning">Discard the classes you have not added?</Alert>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <Button variant="glass" onClick={() => setDiscard(false)}>Keep editing</Button>
        <Button variant="danger" onClick={onClose}>Discard</Button>
      </div>
    </div>
  ) : (
    <div className="space-y-2">
      {error && <Alert type="error">{error}</Alert>}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0" aria-live="polite">
          <p className="text-[13.5px] font-bold text-[color:var(--ink)]">
            {blocks.length ? `${blocks.length} class${blocks.length === 1 ? "" : "es"}` : "Nothing selected"}
          </p>
          {blocks.length > 0 && <p className="text-[11.5px] text-[color:var(--muted)]">Counts as {total}</p>}
        </div>
        <Button loading={saving} disabled={!blocks.length} onClick={save}>
          <Check className="h-4 w-4" aria-hidden="true" />Add classes
        </Button>
      </div>
    </div>
  );

  // Rendered on <body> so a parent page layer cannot trap the dialog under the navbar.
  return createPortal(
    <Modal open={open} onClose={requestClose} title="BIT Format" size="2xl" footer={footer}>
      <div className="@container space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] px-3 py-2 text-[12.5px] text-[color:var(--body)]">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[color:var(--ok-solid)]" aria-hidden="true" />
            <p>
              <span className="font-bold text-[color:var(--ink)]">Recommended.</span> Standard BIT period slots. Tap to mark or clear.
            </p>
          </div>
          {onOpenCustomGrid && (
            <button
              type="button"
              onClick={onOpenCustomGrid}
              className="shrink-0 rounded-lg border border-[color:var(--line)] bg-[color:var(--surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[color:var(--accent-soft)] hover:border-[color:var(--accent)] transition-colors"
            >
              Custom Grid
            </button>
          )}
        </div>

        {/* brush: subject */}
        <div role="group" aria-label="Subject">
          <span className={LABEL}>Subject</span>
          {activeSubjects.length ? (
            <div className={CHIP_ROW}>
              {activeSubjects.map((s) => (
                <Chip key={idOf(s)} title={s.name} dot={s.color || "var(--accent-soft)"} on={brush.subjectKey === idOf(s)} onClick={() => { setB("subjectKey", idOf(s)); }}>
                  {s.code || s.name}
                </Chip>
              ))}
            </div>
          ) : (
            <p className="text-[12.5px] text-[color:var(--muted)]">Add subjects first.</p>
          )}
          {brush.subjectKey && <p className="mt-1 truncate text-[12px] text-[color:var(--muted)]">{nameOf(brush.subjectKey)}</p>}
        </div>

        {/* brush: type and details */}
        <div className="grid gap-2 @xl:grid-cols-2 @xl:items-start">
          <div role="group" aria-label="Class type" className="grid grid-cols-3 gap-1 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] p-1">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={brush.classType === t}
                onClick={() => setB("classType", t)}
                className={cx("h-9 rounded-lg border text-[12.5px] font-bold capitalize transition-colors", FOCUS, brush.classType === t ? ON : "border-transparent text-[color:var(--body)] hover:bg-[color:var(--surface)]")}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)]">
            <button type="button" aria-expanded={showDetails} onClick={() => setShowDetails((v) => !v)} className={cx("flex h-11 w-full items-center gap-2 px-3 text-left", FOCUS)}>
              <span className="flex-1 text-[13px] font-bold text-[color:var(--ink)]">Room and professor</span>
              <span className="max-w-[140px] truncate text-[11.5px] text-[color:var(--muted)]">{details || "Optional"}</span>
              <ChevronDown className={cx("h-4 w-4 shrink-0 text-[color:var(--muted)] transition-transform", showDetails && "rotate-180")} aria-hidden="true" />
            </button>
            {showDetails && (
              <div className="grid grid-cols-1 gap-2 border-t border-[color:var(--line)] p-3 min-[400px]:grid-cols-2">
                <Field label="Room" value={brush.room} onChange={(e) => setB("room", e.target.value)} placeholder="LH-201" maxLength={30} />
                <Field label="Professor" value={brush.professor} onChange={(e) => setB("professor", e.target.value)} placeholder="Optional" maxLength={80} />
              </div>
            )}
          </div>
        </div>

        {/* narrow: one day at a time, like the app */}
        <div className="space-y-2 @xl:hidden">
          <div role="group" aria-label="Day" className="grid grid-cols-7 gap-0.5 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] p-1">
            {DAYS.map((d) => {
              const on = d === day;
              const marked = blocks.some((b) => b.day === d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${WEEKDAYS[d]}${marked ? ", has selected classes" : ""}`}
                  onClick={() => setDay(d)}
                  className={cx("flex h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-lg border text-[11.5px] font-bold", FOCUS, on ? ON : "border-transparent text-[color:var(--body)]")}
                >
                  {dayName(d)}
                  <span aria-hidden="true" className={cx("h-1 w-1 rounded-full", marked && (on ? "bg-white" : "bg-[color:var(--accent)]"))} />
                </button>
              );
            })}
          </div>

          <div className="overflow-hidden rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)]">
            {PERIODS.map(([start, end], i) => {
              const s = slot(day, i);
              const Icon = s.taken ? Lock : s.cell ? X : Plus;
              return (
                <Fragment key={start}>
                  {i === LUNCH_BEFORE && (
                    <div className="border-t border-[color:var(--line)] bg-[color:var(--inset)] py-1 text-center text-[10.5px] font-bold uppercase tracking-wide text-[color:var(--muted)]">
                      Lunch · 12:50 – 1:30
                    </div>
                  )}
                  <button
                    type="button"
                    aria-label={s.label}
                    aria-pressed={Boolean(s.cell)}
                    disabled={Boolean(s.taken) || saving}
                    onClick={() => tap(day, i)}
                    className={cx("relative flex h-12 w-full items-center gap-2 px-3 text-left disabled:cursor-not-allowed", FOCUS, i > 0 && "border-t border-[color:var(--line-soft)]", !s.cell && !s.taken && "hover:bg-[color:var(--inset)]")}
                    style={s.cell ? { backgroundColor: tint(s.color, 14) } : undefined}
                  >
                    {s.cell && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-[3px] rounded-r-full" style={{ backgroundColor: s.color }} />}
                    <span className="w-[82px] shrink-0 whitespace-nowrap text-[11px] tabular-nums text-[color:var(--muted)]">{t12(start)} – {t12(end)}</span>
                    <span aria-hidden="true" className="h-4 w-[3px] shrink-0 rounded-full" style={{ backgroundColor: s.color || "var(--line)" }} />
                    <span className={cx("min-w-0 flex-1 truncate text-[13px] font-semibold", s.cell ? "text-[color:var(--ink)]" : "text-[color:var(--muted)]")}>
                      {s.key ? nameOf(s.key) : s.taken?.subjectName || "Free"}
                      {s.cell ? ` · ${s.cell.classType}` : s.taken ? " · added" : ""}
                    </span>
                    {s.units && (
                      <span className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold text-[color:var(--ink)]" style={{ backgroundColor: tint(s.color, 30) }}>
                        {s.units}×
                      </span>
                    )}
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[color:var(--muted)]" aria-hidden="true" />
                  </button>
                </Fragment>
              );
            })}
          </div>
        </div>

        {/* wide: the whole week at once */}
        <div className="hidden rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] p-2 @xl:block">
          <div className="grid grid-cols-[4.5rem_repeat(7,minmax(0,1fr))] gap-1">
            <span />
            {DAYS.map((d) => (
              <span key={d} className={cx("rounded-md py-1 text-center text-[11.5px] font-extrabold", d === today() ? "bg-[color:var(--accent)] text-white" : "text-[color:var(--muted)]")}>
                {dayName(d)}
              </span>
            ))}
            {PERIODS.map(([start, end], i) => (
              <Fragment key={start}>
                {i === LUNCH_BEFORE && (
                  <p className="col-span-full py-0.5 text-center text-[10.5px] font-bold uppercase tracking-wide text-[color:var(--muted)]">Lunch · 12:50 – 1:30</p>
                )}
                <span className="self-center text-[11px] font-semibold leading-tight tabular-nums text-[color:var(--muted)]">
                  {t12(start)}
                  <span className="block font-normal opacity-70">{t12(end)}</span>
                </span>
                {DAYS.map((d) => {
                  const s = slot(d, i);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-label={s.label}
                      aria-pressed={Boolean(s.cell)}
                      title={s.key ? nameOf(s.key) : s.label}
                      disabled={Boolean(s.taken) || saving}
                      onClick={() => tap(d, i)}
                      className={cx(
                        "group relative flex h-11 min-w-0 flex-col items-center justify-center rounded-lg border px-0.5 text-[11px] font-bold transition-colors disabled:cursor-not-allowed",
                        FOCUS,
                        s.cell ? "border-t-[3px] text-[color:var(--ink)]" : s.taken ? "border-dashed border-[color:var(--line)] text-[color:var(--muted)]" : "border-[color:var(--line-soft)] bg-[color:var(--surface)] text-[color:var(--faint)] hover:border-[color:var(--accent-soft)] hover:text-[color:var(--ink)]"
                      )}
                      style={s.cell ? { backgroundColor: tint(s.color, 18), borderColor: s.color } : undefined}
                    >
                      {s.cell || s.taken ? (
                        <>
                          <span className="max-w-full truncate">{s.key ? codeOf(s.key) : "SET"}</span>
                          <span className="flex items-center gap-0.5 text-[9.5px] font-medium uppercase opacity-80">
                            {s.taken && <Lock className="h-2.5 w-2.5" aria-hidden="true" />}
                            {(s.cell || s.taken).classType?.slice(0, 3) || "lec"}
                            {s.units > 1 && ` ${s.units}×`}
                          </span>
                        </>
                      ) : (
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </Fragment>
            ))}
          </div>
        </div>

        <p className="text-[11.5px] text-[color:var(--muted)]">Lectures and tutorials count each period. A lab block counts as 1.</p>
      </div>
    </Modal>,
    document.body
  );
};

export { slotIndexOfTime };
export default BitAddClasses;