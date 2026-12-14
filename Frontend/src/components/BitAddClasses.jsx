import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Eraser, Sparkles } from "lucide-react";
import { errMsg, rulesApi } from "../api/endpoints";
import { WEEKDAYS } from "../lib/dates";
import { Alert, Button, Field, Modal, cx } from "./Ui";

const DAYS = [1, 2, 3, 4, 5, 6]; // Mon -> Sat

const SLOTS = [
  { id: 1, start: "08:00", end: "09:00", label: "8:00 – 9:00" },
  { id: 2, start: "09:00", end: "10:00", label: "9:00 – 10:00" },
  { id: 3, start: "10:00", end: "11:00", label: "10:00 – 11:00" },
  { id: 4, start: "11:00", end: "12:00", label: "11:00 – 12:00" },
  { id: 5, start: "12:00", end: "12:50", label: "12:00 – 12:50" },
  { id: 6, start: "13:30", end: "14:20", label: "1:30 – 2:20" },
  { id: 7, start: "14:20", end: "15:20", label: "2:20 – 3:20" },
  { id: 8, start: "15:20", end: "16:20", label: "3:20 – 4:20" },
  { id: 9, start: "16:20", end: "17:20", label: "4:20 – 5:20" },
];

const TYPES = [
  { key: "lecture", label: "Lecture", short: "LEC" },
  { key: "lab", label: "Lab", short: "LAB" },
  { key: "tutorial", label: "Tutorial", short: "TUT" },
];

const slotIndexOfTime = (start) => SLOTS.findIndex((s) => s.start === start);

const slotMatchesRule = (rule, slot) => {
  const rs = String(rule.startTime || "");
  const re = String(rule.endTime || "");
  if (!rs || !re) return false;
  return slot.start >= rs && slot.end <= re;
};

const shortName = (name = "") => {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return words[0]?.slice(0, 6).toUpperCase() || "SUB";
  return words.map((w) => w[0]).join("").slice(0, 5).toUpperCase();
};

export const buildMergedBitRules = (draftGrid, existingRules = []) => {
  const occupied = new Set();
  for (const r of existingRules) {
    if (r.isActive === false) continue;
    for (const s of SLOTS) {
      if (slotMatchesRule(r, s)) occupied.add(`${r.weekday}-${s.id}`);
    }
  }

  const out = [];
  for (const day of DAYS) {
    let run = null;
    for (let idx = 0; idx < SLOTS.length; idx += 1) {
      const slot = SLOTS[idx];
      const cellKey = `${day}-${slot.id}`;
      const cell = !occupied.has(cellKey) ? draftGrid[cellKey] : null;
      const canMerge =
        run &&
        cell &&
        idx !== 5 && // never merge across lunch (slot 5 -> slot 6)
        run.subjectId === cell.subjectId &&
        run.classType === cell.classType &&
        (run.room || "") === (cell.room || "") &&
        (run.professor || "") === (cell.professor || "");

      if (canMerge) {
        run.endSlot = slot;
        run.periods += 1;
      } else {
        if (run) out.push(run);
        run = cell ? { ...cell, weekday: day, startSlot: slot, endSlot: slot, periods: 1 } : null;
      }
    }
    if (run) out.push(run);
  }

  return out.map((r) => ({
    subjectId: r.subjectId,
    weekday: r.weekday,
    startTime: r.startSlot.start,
    endTime: r.endSlot.end,
    classType: r.classType,
    attendanceUnits: r.classType === "lab" ? 1 : r.periods,
    ...(r.room ? { room: r.room } : {}),
    ...(r.professor ? { professor: r.professor } : {}),
  }));
};

const BitAddClasses = ({ open, onClose, setupId, subjects = [], existingRules = [], onDone }) => {
  const activeSubjects = useMemo(() => subjects.filter((s) => !s.archivedAt && s.isActive !== false), [subjects]);
  const [brushSubjectId, setBrushSubjectId] = useState("");
  const [brushType, setBrushType] = useState("lecture");
  const [brushRoom, setBrushRoom] = useState("");
  const [brushProf, setBrushProf] = useState("");
  const [eraser, setEraser] = useState(false);
  const [grid, setGrid] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (open) {
      setBrushSubjectId(activeSubjects[0]?._id || activeSubjects[0]?.id || "");
      setBrushType("lecture");
      setBrushRoom("");
      setBrushProf("");
      setEraser(false);
      setGrid({});
      setError("");
      setConfirmDiscard(false);
    }
  }, [open, activeSubjects]);

  const subjectById = useMemo(() => {
    const m = {};
    for (const s of subjects) m[s._id || s.id] = s;
    return m;
  }, [subjects]);

  const existingCells = useMemo(() => {
    const m = {};
    for (const r of existingRules) {
      if (r.isActive === false) continue;
      for (const s of SLOTS) {
        if (slotMatchesRule(r, s)) m[`${r.weekday}-${s.id}`] = r;
      }
    }
    return m;
  }, [existingRules]);

  const count = Object.keys(grid).length;
  const rulesToCreate = useMemo(() => buildMergedBitRules(grid, existingRules), [grid, existingRules]);

  const toggleCell = useCallback(
    (day, slotId) => {
      const k = `${day}-${slotId}`;
      if (existingCells[k]) return;
      if (eraser || (!brushSubjectId && grid[k])) {
        setGrid((g) => {
          const n = { ...g };
          delete n[k];
          return n;
        });
        return;
      }
      if (!brushSubjectId) return setError("Pick a subject first.");
      setError("");
      setGrid((g) => {
        const cur = g[k];
        if (cur && cur.subjectId === brushSubjectId && cur.classType === brushType) {
          const n = { ...g };
          delete n[k];
          return n;
        }
        return {
          ...g,
          [k]: {
            subjectId: brushSubjectId,
            classType: brushType,
            room: brushRoom.trim(),
            professor: brushProf.trim(),
          },
        };
      });
    },
    [brushProf, brushRoom, brushSubjectId, brushType, eraser, existingCells, grid]
  );

  const requestClose = () => {
    if (saving) return;
    if (count > 0 && !confirmDiscard) return setConfirmDiscard(true);
    onClose();
  };

  const save = async () => {
    if (!rulesToCreate.length) return setError("Tap grid cells to place at least one class.");
    setSaving(true);
    setError("");
    try {
      let created = 0;
      for (const body of rulesToCreate) {
        await rulesApi.create(setupId, body);
        created += 1;
      }
      onDone?.(created);
      onClose();
    } catch (e) {
      setError(errMsg(e, "Could not add classes"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={requestClose}
      title="BIT Format Timetable Grid"
      size="2xl"
      footer={
        confirmDiscard ? (
          <div className="space-y-3">
            <Alert type="warning">Discard {count} placed period{count === 1 ? "" : "s"}?</Alert>
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="glass" onClick={() => setConfirmDiscard(false)}>Keep editing</Button>
              <Button variant="danger" onClick={onClose}>Discard</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <Alert type="error">{error}</Alert>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-[color:var(--muted)]">
                {rulesToCreate.length} merged class{rulesToCreate.length === 1 ? "" : "es"} from {count} period{count === 1 ? "" : "s"}
              </p>
              <div className="flex flex-wrap gap-2.5">
                <Button variant="glass" disabled={saving} onClick={requestClose}>Cancel</Button>
                <Button loading={saving} disabled={!rulesToCreate.length} onClick={save}>
                  <Check className="w-4 h-4" />
                  Add {rulesToCreate.length || ""} class{rulesToCreate.length === 1 ? "" : "es"}
                </Button>
              </div>
            </div>
          </div>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] px-3.5 py-2.5 text-[13px] text-[color:var(--brand-fg)]">
          <Sparkles className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Select a subject below and tap cells on the BIT 9-slot grid. Consecutive same-subject slots merge automatically (Labs count 1 unit; Lectures & Tutorials count per period).
          </p>
        </div>

        {/* Subject Brush Picker */}
        <div className="space-y-2">
          <p className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)]">1. Pick subject brush</p>
          <div className="flex flex-wrap gap-1.5">
            {activeSubjects.map((s) => {
              const id = s._id || s.id;
              const on = !eraser && brushSubjectId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => { setEraser(false); setBrushSubjectId(id); }}
                  className={cx(
                    "inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-[13px] font-semibold transition-all",
                    on
                      ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white shadow-sm"
                      : "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--ink)] hover:bg-[color:var(--inset)]"
                  )}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color || "#6366F1" }} />
                  <span>{s.code || shortName(s.name)}</span>
                  <span className={cx("text-[11.5px] font-normal max-w-[120px] truncate", on ? "text-white/80" : "text-[color:var(--muted)]")}>{s.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setEraser((v) => !v)}
              className={cx(
                "inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-[13px] font-semibold transition-all",
                eraser
                  ? "bg-[color:var(--bad-btn)] border-[color:var(--bad-btn)] text-white"
                  : "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--muted)] hover:text-[color:var(--ink)]"
              )}
            >
              <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
              Eraser
            </button>
          </div>
        </div>

        {/* Type + Optional Room/Prof */}
        <div className="grid sm:grid-cols-3 gap-2.5">
          <div>
            <span className="block text-[12px] font-medium text-[color:var(--body)] mb-1">Class type</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)]">
              {TYPES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setBrushType(t.key)}
                  className={cx(
                    "h-8 rounded-lg text-[12px] font-semibold transition-all",
                    brushType === t.key
                      ? "bg-[color:var(--surface)] text-[color:var(--ink)] sh-card border border-[color:var(--line)]"
                      : "text-[color:var(--muted)] hover:text-[color:var(--ink)]"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <Field label="Room (optional)" value={brushRoom} onChange={(e) => setBrushRoom(e.target.value)} placeholder="LH-104" maxLength={30} />
          <Field label="Professor (optional)" value={brushProf} onChange={(e) => setBrushProf(e.target.value)} placeholder="Dr. Verma" maxLength={80} />
        </div>

        {/* 9-slot Timetable Grid */}
        <div className="overflow-x-auto rounded-2xl border border-[color:var(--line)] bg-[color:var(--inset)] p-2">
          <table className="w-full min-w-[680px] border-separate border-spacing-1.5">
            <thead>
              <tr>
                <th className="w-20 text-left px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[color:var(--muted)]">Day</th>
                {SLOTS.map((s) => (
                  <th key={s.id} className="px-1 py-1 text-center text-[11px] font-semibold text-[color:var(--muted)] whitespace-nowrap">
                    <div>P{s.id}</div>
                    <div className="text-[10px] font-normal text-[color:var(--faint)]">{s.start}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAYS.map((day) => (
                <tr key={day}>
                  <td className="px-2 py-1 text-[12.5px] font-bold text-[color:var(--ink)] whitespace-nowrap">
                    {WEEKDAYS[day].slice(0, 3)}
                  </td>
                  {SLOTS.map((s) => {
                    const k = `${day}-${s.id}`;
                    const existing = existingCells[k];
                    const drafted = grid[k];
                    const subj = existing
                      ? subjectById[existing.subject?._id || existing.subject?.id || existing.subjectId || existing.subject]
                      : drafted
                        ? subjectById[drafted.subjectId]
                        : null;
                    const label = subj ? subj.code || shortName(subj.name) : "";
                    return (
                      <td key={s.id} className={cx(s.id === 5 && "pr-2")}>
                        <button
                          type="button"
                          disabled={Boolean(existing)}
                          onClick={() => toggleCell(day, s.id)}
                          title={
                            existing
                              ? `Already scheduled: ${subj?.name || "Class"}`
                              : drafted
                                ? `${subj?.name || "Class"} (${drafted.classType}) — click to remove`
                                : `Assign ${WEEKDAYS[day]} ${s.label}`
                          }
                          className={cx(
                            "w-full h-11 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center transition-all",
                            existing
                              ? "bg-[color:var(--surface)]/50 border-[color:var(--line-soft)] text-[color:var(--faint)] cursor-not-allowed"
                              : drafted
                                ? "bg-[color:var(--brand-bg)] border-[color:var(--accent-soft)] text-[color:var(--brand-fg)] shadow-sm scale-[1.01]"
                                : "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--faint)] hover:border-[color:var(--line-strong)] hover:text-[color:var(--ink)]"
                          )}
                        >
                          {existing || drafted ? (
                            <>
                              <span className="truncate max-w-[58px]">{label || "SET"}</span>
                              <span className="text-[9.5px] font-medium opacity-75 uppercase">
                                {(existing?.classType || drafted?.classType || "lec").slice(0, 3)}
                              </span>
                            </>
                          ) : (
                            <span className="text-[13px]">+</span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
};

export { slotIndexOfTime };
export default BitAddClasses;
