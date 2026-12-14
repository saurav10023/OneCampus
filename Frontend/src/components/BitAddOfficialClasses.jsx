import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Eraser, Sparkles } from "lucide-react";
import { errMsg, officialSchedulesApi } from "../api/endpoints";
import { WEEKDAYS } from "../lib/dates";
import { buildMergedBitRules } from "./BitAddClasses";
import { Alert, Button, Field, Modal, cx } from "./Ui";

const DAYS = [1, 2, 3, 4, 5, 6];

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
  { key: "lecture", label: "Lecture" },
  { key: "lab", label: "Lab" },
  { key: "tutorial", label: "Tutorial" },
];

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

const BitAddOfficialClasses = ({
  open,
  onClose,
  scheduleId,
  subjects = [],
  groups = [],
  existingRules = [],
  onDone,
}) => {
  const activeSubjects = useMemo(() => subjects.filter((s) => s.status !== "withdrawn" && !s.withdrawnAt && s.isActive !== false), [subjects]);
  const [brushKey, setBrushKey] = useState("");
  const [brushType, setBrushType] = useState("lecture");
  const [brushGroupKey, setBrushGroupKey] = useState("");
  const [brushRoom, setBrushRoom] = useState("");
  const [brushProf, setBrushProf] = useState("");
  const [eraser, setEraser] = useState(false);
  const [grid, setGrid] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const keyOf = (s) => s.key || s._id || s.id;

  useEffect(() => {
    if (open) {
      setBrushKey(activeSubjects[0] ? keyOf(activeSubjects[0]) : "");
      setBrushType("lecture");
      setBrushGroupKey("");
      setBrushRoom("");
      setBrushProf("");
      setEraser(false);
      setGrid({});
      setError("");
      setConfirmDiscard(false);
    }
  }, [open, activeSubjects]);

  const subjectByKey = useMemo(() => {
    const m = {};
    for (const s of subjects) m[keyOf(s)] = s;
    return m;
  }, [subjects]);

  const existingCells = useMemo(() => {
    const m = {};
    for (const r of existingRules) {
      if (r.status === "withdrawn" || r.withdrawnAt || r.isActive === false) continue;
      for (const s of SLOTS) {
        if (slotMatchesRule(r, s)) m[`${r.weekday}-${s.id}`] = r;
      }
    }
    return m;
  }, [existingRules]);

  const count = Object.keys(grid).length;

  const rulesToCreate = useMemo(() => {
    const base = buildMergedBitRules(grid, existingRules);
    return base.map((r) => {
      const cellMatch = Object.values(grid).find(
        (c) => c.subjectId === r.subjectId && c.classType === r.classType && (c.room || "") === (r.room || "")
      );
      const gk = cellMatch?.groupKey || "";
      return {
        subjectKey: r.subjectId,
        weekday: r.weekday,
        startTime: r.startTime,
        endTime: r.endTime,
        classType: r.classType,
        attendanceUnits: r.attendanceUnits,
        ...(gk ? { groupKey: gk } : {}),
        ...(r.room ? { room: r.room } : {}),
        ...(r.professor ? { professor: r.professor } : {}),
      };
    });
  }, [existingRules, grid]);

  const toggleCell = useCallback(
    (day, slotId) => {
      const k = `${day}-${slotId}`;
      if (existingCells[k]) return;
      if (eraser || (!brushKey && grid[k])) {
        setGrid((g) => {
          const n = { ...g };
          delete n[k];
          return n;
        });
        return;
      }
      if (!brushKey) return setError("Pick a subject first.");
      setError("");
      setGrid((g) => {
        const cur = g[k];
        if (cur && cur.subjectId === brushKey && cur.classType === brushType && (cur.groupKey || "") === brushGroupKey) {
          const n = { ...g };
          delete n[k];
          return n;
        }
        return {
          ...g,
          [k]: {
            subjectId: brushKey,
            classType: brushType,
            groupKey: brushGroupKey,
            room: brushRoom.trim(),
            professor: brushProf.trim(),
          },
        };
      });
    },
    [brushGroupKey, brushKey, brushProf, brushRoom, brushType, eraser, existingCells, grid]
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
        await officialSchedulesApi.rules.create(scheduleId, body);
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
      title="BIT Format Official Grid"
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
                {rulesToCreate.length} merged rule{rulesToCreate.length === 1 ? "" : "s"} from {count} period{count === 1 ? "" : "s"}
              </p>
              <div className="flex flex-wrap gap-2.5">
                <Button variant="glass" disabled={saving} onClick={requestClose}>Cancel</Button>
                <Button loading={saving} disabled={!rulesToCreate.length} onClick={save}>
                  <Check className="w-4 h-4" />
                  Publish {rulesToCreate.length || ""} rule{rulesToCreate.length === 1 ? "" : "s"}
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
            Select a subject below and tap cells on the BIT 9-slot grid. Consecutive slots merge into single weekly rules.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {activeSubjects.map((s) => {
            const k = keyOf(s);
            const on = !eraser && brushKey === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => { setEraser(false); setBrushKey(k); }}
                className={cx(
                  "inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-[13px] font-semibold transition-all",
                  on
                    ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white shadow-sm"
                    : "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--ink)] hover:bg-[color:var(--inset)]"
                )}
              >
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

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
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

          {groups.length > 0 && (
            <Field as="select" label="Batch / group" value={brushGroupKey} onChange={(e) => setBrushGroupKey(e.target.value)}>
              <option value="">Whole section</option>
              {groups.map((g) => (
                <option key={g.key} value={g.key}>{g.label || g.key}</option>
              ))}
            </Field>
          )}

          <Field label="Room (optional)" value={brushRoom} onChange={(e) => setBrushRoom(e.target.value)} placeholder="LH-104" maxLength={30} />
          <Field label="Professor (optional)" value={brushProf} onChange={(e) => setBrushProf(e.target.value)} placeholder="Dr. Verma" maxLength={80} />
        </div>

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
                      ? subjectByKey[existing.subjectKey || existing.subject?._id || existing.subject]
                      : drafted
                        ? subjectByKey[drafted.subjectId]
                        : null;
                    const label = subj ? subj.code || shortName(subj.name) : "";
                    return (
                      <td key={s.id} className={cx(s.id === 5 && "pr-2")}>
                        <button
                          type="button"
                          disabled={Boolean(existing)}
                          onClick={() => toggleCell(day, s.id)}
                          className={cx(
                            "w-full h-11 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center transition-all",
                            existing
                              ? "bg-[color:var(--surface)]/50 border-[color:var(--line-soft)] text-[color:var(--faint)] cursor-not-allowed"
                              : drafted
                                ? "bg-[color:var(--brand-bg)] border-[color:var(--accent-soft)] text-[color:var(--brand-fg)] shadow-sm"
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

export default BitAddOfficialClasses;
