import { Fragment, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  Clock,
  Coffee,
  Copy,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { errMsg, rulesApi } from "../api/endpoints";
import { WEEKDAYS } from "../lib/dates";
import { Alert, Button, Field, Modal, cx } from "./Ui";

const BASE_DAYS = [1, 2, 3, 4, 5, 6];
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
const TYPES = ["lecture", "lab", "tutorial"];
const BLANK_BRUSH = { subjectKey: "", classType: "lecture", room: "", professor: "" };

const DURATION_CHIPS = [
  { label: "+45m", mins: 45 },
  { label: "+50m", mins: 50 },
  { label: "+1h", mins: 60 },
  { label: "+1.5h", mins: 90 },
  { label: "+2h", mins: 120 },
  { label: "+3h", mins: 180 },
];

const toMins = (hhmm) => {
  const [h, m] = String(hhmm || "09:00").split(":").map(Number);
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
};
const fromMins = (total) => {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, total));
  const h = String(Math.floor(clamped / 60)).padStart(2, "0");
  const m = String(clamped % 60).padStart(2, "0");
  return `${h}:${m}`;
};
const t12 = (t) => {
  const h24 = Number(String(t || "09:00").slice(0, 2));
  const m = String(t || "09:00").slice(3, 5);
  const ampm = h24 >= 12 ? "p" : "a";
  return `${h24 % 12 || 12}:${m}${ampm}`;
};
const fmtDur = (mins) => (mins >= 60 ? (mins % 60 === 0 ? `${mins / 60}h` : `${(mins / 60).toFixed(1)}h`) : `${mins}m`);
const idOf = (x) => x?._id || x?.id;
const refOf = (r) => r.subject?._id || r.subject?.id || r.subjectId || r.subject;
const dayName = (d) => WEEKDAYS[d].slice(0, 3);
const todayIdx = () => new Date().getDay();
const tint = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, var(--surface))`;
const shortName = (name = "") => {
  const words = String(name).trim().split(/\s+/).filter((w) => w && !/^(and|of|the|&)$/i.test(w));
  if (words.length <= 1) return words[0]?.slice(0, 6).toUpperCase() || "SUB";
  return words.map((w) => w[0]).join("").slice(0, 5).toUpperCase();
};

const makeBlock = (start, mins, isBreak = false) => ({
  id: `b_${Math.random().toString(36).slice(2, 9)}`,
  start,
  end: fromMins(toMins(start) + mins),
  isBreak,
});

const PRESETS = [
  {
    key: "hourly",
    label: "Hourly (9–4)",
    build: () => [
      makeBlock("09:00", 60),
      makeBlock("10:00", 60),
      makeBlock("11:00", 60),
      makeBlock("12:00", 60),
      makeBlock("13:00", 60, true),
      makeBlock("14:00", 60),
      makeBlock("15:00", 60),
    ],
  },
  {
    key: "mixed",
    label: "Mixed (2×1h + 2×2h)",
    build: () => [
      makeBlock("09:00", 60),
      makeBlock("10:00", 60),
      makeBlock("11:00", 120),
      makeBlock("13:00", 60, true),
      makeBlock("14:00", 120),
    ],
  },
  {
    key: "fifty",
    label: "50-min (8–4)",
    build: () => [
      makeBlock("08:00", 50),
      makeBlock("09:00", 50),
      makeBlock("10:00", 50),
      makeBlock("11:00", 50),
      makeBlock("12:00", 50),
      makeBlock("12:50", 40, true),
      makeBlock("13:30", 50),
      makeBlock("14:30", 50),
      makeBlock("15:30", 50),
    ],
  },
];

const storageKeyOf = (setupId) => `bitattend:custom-grid-slots:${setupId}`;

const loadSavedSlots = (setupId) => {
  try {
    const raw = localStorage.getItem(storageKeyOf(setupId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    /* ignore */
  }
  return PRESETS[0].build();
};

const overlapsSlot = (rule, slot) =>
  String(rule.startTime || "") < slot.end && String(rule.endTime || "") > slot.start;

const LABEL = "mb-1 block text-[11px] font-bold uppercase tracking-wider text-[color:var(--muted)]";
const CHIP_ROW = "flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

const Chip = ({ on, dot, title, onClick, children }) => (
  <button
    type="button"
    title={title}
    aria-pressed={on}
    onClick={onClick}
    className={cx(
      "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold transition-all active:scale-[0.97]",
      on
        ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-white shadow-sm"
        : "border-[color:var(--line)] bg-[color:var(--surface)] text-[color:var(--body)] hover:border-[color:var(--line-strong)]"
    )}
  >
    {dot && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: on ? "#fff" : dot }} aria-hidden="true" />}
    {children}
  </button>
);

export default function GeneralAddClasses({
  open,
  onClose,
  setupId,
  subjects = [],
  existingRules = [],
  onDone,
}) {
  const activeSubjects = subjects.filter((s) => !s.archivedAt && !s.isArchived);
  const byId = Object.fromEntries(activeSubjects.map((s) => [idOf(s), s]));
  const nameOf = (k) => byId[k]?.name || "";
  const colorOf = (k) => byId[k]?.color || "var(--accent-soft)";

  const [slots, setSlots] = useState(() => loadSavedSlots(setupId));
  const [startAnchor, setStartAnchor] = useState(() => loadSavedSlots(setupId)[0]?.start || "09:00");
  const [includeSun, setIncludeSun] = useState(false);
  const [slotsOpen, setSlotsOpen] = useState(true);
  const [customDur, setCustomDur] = useState("75");

  const [brush, setBrush] = useState(BLANK_BRUSH);
  const [day, setDay] = useState(todayIdx());
  const [cells, setCells] = useState({}); // key: `${weekday}-${slotId}` -> brush
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [copyFrom, setCopyFrom] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [discard, setDiscard] = useState(false);

  const days = includeSun ? ALL_DAYS : BASE_DAYS;

  useEffect(() => {
    if (!open) return;
    const loaded = loadSavedSlots(setupId);
    setSlots(loaded);
    setStartAnchor(loaded[0]?.start || "09:00");
    setCells({});
    setError("");
    setDiscard(false);
    setDay(todayIdx());
    setBrush((b) => (b.subjectKey && byId[b.subjectKey] ? b : { ...BLANK_BRUSH, subjectKey: idOf(activeSubjects[0]) || "" }));
  }, [open, setupId]);

  useEffect(() => {
    if (!setupId || !slots.length) return;
    try {
      localStorage.setItem(storageKeyOf(setupId), JSON.stringify(slots));
    } catch {
      /* ignore */
    }
  }, [setupId, slots]);

  // Chain-Block Builders
  const nextStart = slots.length ? slots[slots.length - 1].end : startAnchor;

  const appendBlock = (mins, isBreak = false) => {
    const dur = Math.max(15, Math.min(360, Number(mins) || 60));
    setSlots((prev) => [...prev, makeBlock(prev.length ? prev[prev.length - 1].end : startAnchor, dur, isBreak)]);
  };

  const applyPreset = (preset) => {
    const next = preset.build();
    setSlots(next);
    setStartAnchor(next[0]?.start || "09:00");
    setCells({});
  };

  const resizeBlock = (idx, deltaMins) => {
    setSlots((prev) => {
      const next = [...prev];
      const target = next[idx];
      const dur = toMins(target.end) - toMins(target.start) + deltaMins;
      if (dur < 15 || dur > 360) return prev;
      next[idx] = { ...target, end: fromMins(toMins(target.start) + dur) };
      for (let i = idx + 1; i < next.length; i += 1) {
        const d = toMins(next[i].end) - toMins(next[i].start);
        next[i] = { ...next[i], start: next[i - 1].end, end: fromMins(toMins(next[i - 1].end) + d) };
      }
      return next;
    });
  };

  const removeBlock = (idx) => {
    setSlots((prev) => {
      const removed = prev[idx];
      const rest = prev.filter((_, i) => i !== idx);
      setCells((c) => {
        const copy = { ...c };
        for (const k of Object.keys(copy)) {
          if (k.endsWith(`-${removed.id}`)) delete copy[k];
        }
        return copy;
      });
      return rest;
    });
  };

  const existingBySlot = useMemo(() => {
    const live = existingRules.filter((r) => r.isActive !== false);
    const map = {};
    for (const d of ALL_DAYS) {
      for (const s of slots) {
        const match = live.find((r) => Number(r.weekday) === d && overlapsSlot(r, s));
        if (match) map[`${d}-${s.id}`] = match;
      }
    }
    return map;
  }, [existingRules, slots]);

  const toggleCell = (d, s) => {
    if (s.isBreak || existingBySlot[`${d}-${s.id}`]) return;
    const key = `${d}-${s.id}`;
    setError("");
    setCells((prev) => {
      if (prev[key]) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      if (!brush.subjectKey) {
        setError("Select a subject brush first.");
        return prev;
      }
      return { ...prev, [key]: { ...brush } };
    });
  };

  const copyDayTo = (fromDay, toDay) => {
    if (fromDay === "" || toDay === "" || Number(fromDay) === Number(toDay)) return;
    setCells((prev) => {
      const next = { ...prev };
      for (const s of slots) {
        if (s.isBreak || existingBySlot[`${toDay}-${s.id}`]) continue;
        const src = prev[`${fromDay}-${s.id}`];
        if (src) next[`${toDay}-${s.id}`] = { ...src };
      }
      return next;
    });
  };

  // Merge adjacent non-break slots on the same day with identical brush into 1 rule
  const pendingRules = useMemo(() => {
    const out = [];
    for (const d of days) {
      let cur = null;
      for (const s of slots) {
        if (s.isBreak || existingBySlot[`${d}-${s.id}`]) {
          if (cur) {
            out.push(cur);
            cur = null;
          }
          continue;
        }
        const c = cells[`${d}-${s.id}`];
        if (!c?.subjectKey) {
          if (cur) {
            out.push(cur);
            cur = null;
          }
          continue;
        }
        const same =
          cur &&
          cur.subjectId === c.subjectKey &&
          cur.classType === c.classType &&
          cur.room === c.room.trim() &&
          cur.professor === c.professor.trim() &&
          cur.endTime === s.start;
        if (same) {
          cur.endTime = s.end;
          cur._slotIds.push(s.id);
          cur.attendanceUnits = cur.classType === "lab" ? 1 : cur._slotIds.length;
        } else {
          if (cur) out.push(cur);
          cur = {
            subjectId: c.subjectKey,
            weekday: d,
            startTime: s.start,
            endTime: s.end,
            classType: c.classType,
            attendanceUnits: 1,
            room: c.room.trim(),
            professor: c.professor.trim(),
            _slotIds: [s.id],
          };
        }
      }
      if (cur) out.push(cur);
    }
    return out;
  }, [days, slots, cells, existingBySlot]);

  const totalUnits = pendingRules.reduce((sum, r) => sum + r.attendanceUnits, 0);

  const requestClose = () => {
    if (saving) return;
    if (pendingRules.length && !discard) setDiscard(true);
    else onClose();
  };

  const save = async () => {
    if (saving || !pendingRules.length) return;
    setSaving(true);
    setError("");
    const left = { ...cells };
    const failed = [];
    let created = 0;

    for (const item of pendingRules) {
      const { _slotIds, ...payload } = item;
      if (!payload.room) delete payload.room;
      if (!payload.professor) delete payload.professor;
      try {
        await rulesApi.create(setupId, payload);
        created += 1;
        for (const sid of _slotIds) delete left[`${item.weekday}-${sid}`];
      } catch (e) {
        failed.push(`${dayName(item.weekday)} ${t12(item.startTime)}: ${errMsg(e, "could not add")}`);
      }
    }

    setCells(left);
    setSaving(false);
    if (created) onDone?.(created);
    if (failed.length) setError(`${created} added. ${failed.join(" | ")}. Press Add classes to retry.`);
    else onClose();
  };

  const footer = discard ? (
    <div className="space-y-2.5">
      <Alert type="warning">Discard the classes you painted on the grid?</Alert>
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
            {pendingRules.length ? `${pendingRules.length} class${pendingRules.length === 1 ? "" : "es"}` : "Tap slots to paint"}
          </p>
          {pendingRules.length > 0 && <p className="text-[11.5px] text-[color:var(--muted)]">Counts as {totalUnits} unit{totalUnits === 1 ? "" : "s"}</p>}
        </div>
        <Button loading={saving} disabled={!pendingRules.length} onClick={save}>
          <Check className="h-4 w-4" aria-hidden="true" />Add classes
        </Button>
      </div>
    </div>
  );

  return createPortal(
    <Modal open={open} onClose={requestClose} title="Custom Timetable Grid" size="2xl" footer={footer}>
      <div className="@container space-y-3">
        {/* Step 1: Chain-Block Time Slot Builder */}
        <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] overflow-hidden">
          <button
            type="button"
            onClick={() => setSlotsOpen((v) => !v)}
            aria-expanded={slotsOpen}
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-[color:var(--surface)] transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-[color:var(--accent-soft)] shrink-0" />
              <span className="text-[13px] font-semibold text-[color:var(--ink)] truncate">
                1. Time Slots ({slots.filter((s) => !s.isBreak).length} classes)
              </span>
            </span>
            <ChevronDown className={cx("w-4 h-4 text-[color:var(--muted)] shrink-0 transition-transform", slotsOpen && "rotate-180")} />
          </button>

          {slotsOpen && (
            <div className="p-3 pt-2 border-t border-[color:var(--line-soft)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11.5px] font-semibold text-[color:var(--muted)] mr-1">Templates:</span>
                  {PRESETS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className="h-7 px-2.5 rounded-lg border border-[color:var(--line)] bg-[color:var(--surface)] text-[11.5px] font-semibold text-[color:var(--body)] hover:border-[color:var(--accent)] transition-colors"
                    >
                      <Sparkles className="w-3 h-3 inline mr-1 -mt-0.5 text-[color:var(--accent-soft)]" />
                      {p.label}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1.5 text-[12px] text-[color:var(--body)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSun}
                    onChange={(e) => setIncludeSun(e.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  Include Sun
                </label>
              </div>

              {/* Chain-block builder pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--muted)]">
                  Start
                  <input
                    type="time"
                    value={startAnchor}
                    onChange={(e) => {
                      const val = e.target.value || "09:00";
                      setStartAnchor(val);
                      if (!slots.length) return;
                      setSlots((prev) => {
                        const out = [];
                        let cur = val;
                        for (const b of prev) {
                          const dur = toMins(b.end) - toMins(b.start);
                          const end = fromMins(toMins(cur) + dur);
                          out.push({ ...b, start: cur, end });
                          cur = end;
                        }
                        return out;
                      });
                    }}
                    className="h-8 px-2 rounded-lg border border-[color:var(--line)] bg-[color:var(--surface)] text-[12.5px] text-[color:var(--ink)]"
                  />
                </label>

                {DURATION_CHIPS.map((d) => (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => appendBlock(d.mins, false)}
                    className="h-8 px-2.5 rounded-lg border border-[color:var(--line)] bg-[color:var(--surface)] text-[12px] font-semibold text-[color:var(--ink)] hover:border-[color:var(--accent)] hover:text-[color:var(--accent-soft)] transition-colors"
                  >
                    {d.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => appendBlock(60, true)}
                  className="h-8 px-2.5 rounded-lg border border-dashed border-[color:var(--line-strong)] bg-[color:var(--surface)] text-[12px] font-semibold text-[color:var(--muted)] hover:text-[color:var(--ink)] transition-colors"
                >
                  <Coffee className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />+Break (1h)
                </button>
                <div className="inline-flex items-center gap-1">
                  <input
                    type="number"
                    min="15"
                    max="360"
                    step="5"
                    value={customDur}
                    onChange={(e) => setCustomDur(e.target.value)}
                    aria-label="Custom minutes"
                    className="w-14 h-8 px-2 rounded-lg border border-[color:var(--line)] bg-[color:var(--surface)] text-[12px] text-[color:var(--ink)] tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => appendBlock(customDur, false)}
                    className="h-8 px-2 rounded-lg bg-[color:var(--accent)] text-white text-[12px] font-semibold"
                  >
                    +m
                  </button>
                </div>
              </div>

              {/* Active slots list */}
              {slots.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {slots.map((s, idx) => {
                    const dur = toMins(s.end) - toMins(s.start);
                    return (
                      <div
                        key={s.id}
                        className={cx(
                          "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11.5px] tabular-nums",
                          s.isBreak
                            ? "border-dashed border-[color:var(--line-strong)] bg-transparent text-[color:var(--muted)]"
                            : "border-[color:var(--line)] bg-[color:var(--surface)] text-[color:var(--ink)]"
                        )}
                      >
                        <span className="font-semibold">
                          {t12(s.start)}–{t12(s.end)}
                        </span>
                        <span className="text-[10.5px] text-[color:var(--muted)]">
                          ({s.isBreak ? "Break" : fmtDur(dur)})
                        </span>
                        <button
                          type="button"
                          onClick={() => resizeBlock(idx, -15)}
                          title="Shorten 15m"
                          className="p-0.5 text-[color:var(--muted)] hover:text-[color:var(--ink)]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => resizeBlock(idx, 15)}
                          title="Extend 15m"
                          className="p-0.5 text-[color:var(--muted)] hover:text-[color:var(--ink)]"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBlock(idx)}
                          title="Remove slot"
                          className="p-0.5 text-[color:var(--muted)] hover:text-rose-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setSlots([]);
                      setCells({});
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-medium text-[color:var(--muted)] hover:text-rose-500"
                  >
                    <RotateCcw className="w-3 h-3" /> Clear
                  </button>
                </div>
              )}
              <p className="text-[11px] text-[color:var(--muted)]">
                Next slot will start at <span className="font-semibold text-[color:var(--ink)]">{t12(nextStart)}</span>.
              </p>
            </div>
          )}
        </div>

        {/* Step 2: Subject & Type Brush */}
        <div className="space-y-2">
          <div>
            <span className={LABEL}>2. Pick Subject Brush</span>
            {activeSubjects.length ? (
              <div className={CHIP_ROW}>
                {activeSubjects.map((s) => (
                  <Chip
                    key={idOf(s)}
                    title={s.name}
                    dot={s.color || "var(--accent-soft)"}
                    on={brush.subjectKey === idOf(s)}
                    onClick={() => setBrush((b) => ({ ...b, subjectKey: idOf(s) }))}
                  >
                    {s.code || s.name}
                  </Chip>
                ))}
              </div>
            ) : (
              <p className="text-[12.5px] text-[color:var(--muted)]">Add subjects first in the Subjects tab.</p>
            )}
            {brush.subjectKey && <p className="mt-1 truncate text-[12px] text-[color:var(--muted)]">{nameOf(brush.subjectKey)}</p>}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {TYPES.map((t) => (
                <Chip
                  key={t}
                  on={brush.classType === t}
                  onClick={() => setBrush((b) => ({ ...b, classType: t }))}
                >
                  <span className="capitalize">{t}</span>
                </Chip>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDetailsOpen((v) => !v)}
                className="text-[12px] font-semibold text-[color:var(--accent-soft)] hover:underline"
              >
                {detailsOpen ? "Hide room/prof" : "+ Room / Prof"}
              </button>
              <div className="inline-flex items-center gap-1 text-[12px]">
                <Copy className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                <select
                  aria-label="Copy day from"
                  value={copyFrom}
                  onChange={(e) => {
                    const src = e.target.value;
                    setCopyFrom("");
                    if (src !== "") copyDayTo(src, day);
                  }}
                  className="h-7 px-2 rounded-lg border border-[color:var(--line)] bg-[color:var(--inset)] text-[11.5px] text-[color:var(--body)]"
                >
                  <option value="">Copy into {dayName(day)}…</option>
                  {days.filter((d) => d !== day).map((d) => (
                    <option key={d} value={d}>From {WEEKDAYS[d]}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {detailsOpen && (
            <div className="grid grid-cols-2 gap-2">
              <Field
                label="Room"
                value={brush.room}
                onChange={(e) => setBrush((b) => ({ ...b, room: e.target.value }))}
                placeholder="e.g. LH-204"
              />
              <Field
                label="Professor"
                value={brush.professor}
                onChange={(e) => setBrush((b) => ({ ...b, professor: e.target.value }))}
                placeholder="Optional"
              />
            </div>
          )}
        </div>

        {/* Step 3: Time-Proportional Grid */}
        {slots.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[color:var(--line)] p-6 text-center text-[13px] text-[color:var(--muted)]">
            Add at least one time slot above to start painting classes.
          </div>
        ) : (
          <>
            {/* Mobile Day Tabs + Vertical Proportional Cards */}
            <div className="lg:hidden space-y-2.5">
              <div className="grid grid-cols-6 gap-1 rounded-xl bg-[color:var(--inset)] p-1" role="tablist">
                {days.map((d) => {
                  const active = day === d;
                  const count = slots.filter((s) => !s.isBreak && cells[`${d}-${s.id}`]).length;
                  return (
                    <button
                      key={d}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setDay(d)}
                      className={cx(
                        "h-9 rounded-lg text-[12px] font-bold transition-colors relative",
                        active ? "bg-[color:var(--accent)] text-white" : "text-[color:var(--body)] hover:text-[color:var(--ink)]"
                      )}
                    >
                      {dayName(d)}
                      {count > 0 && (
                        <span className={cx("ml-1 text-[10px]", active ? "text-white/90" : "text-[color:var(--accent-soft)]")}>
                          ·{count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                {slots.map((s) => {
                  const dur = toMins(s.end) - toMins(s.start);
                  const minH = Math.max(48, Math.round(dur * 0.65));
                  if (s.isBreak) {
                    return (
                      <div key={s.id} className="flex items-center gap-2 py-1 text-[11px] font-semibold text-[color:var(--muted)]">
                        <span className="h-px flex-1 bg-[color:var(--line)]" />
                        <span>Break · {t12(s.start)}–{t12(s.end)} ({fmtDur(dur)})</span>
                        <span className="h-px flex-1 bg-[color:var(--line)]" />
                      </div>
                    );
                  }
                  const occupied = existingBySlot[`${day}-${s.id}`];
                  const painted = cells[`${day}-${s.id}`];
                  const bg = painted ? tint(colorOf(painted.subjectKey), 18) : undefined;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={Boolean(occupied)}
                      onClick={() => toggleCell(day, s)}
                      style={{ minHeight: `${minH}px`, ...(bg ? { background: bg, borderColor: colorOf(painted.subjectKey) } : {}) }}
                      className={cx(
                        "w-full rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-left transition-all",
                        occupied
                          ? "border-[color:var(--line-soft)] bg-[color:var(--inset)] opacity-60 cursor-not-allowed"
                          : painted
                            ? "border-2"
                            : "border-[color:var(--line)] bg-[color:var(--surface)] hover:border-[color:var(--accent)]"
                      )}
                    >
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-semibold text-[color:var(--muted)] tabular-nums">
                          {t12(s.start)} – {t12(s.end)} · {fmtDur(dur)}
                        </p>
                        <p className="text-[13.5px] font-bold text-[color:var(--ink)] truncate">
                          {occupied
                            ? occupied.subject?.name || "Occupied"
                            : painted
                              ? `${nameOf(painted.subjectKey)} (${painted.classType})`
                              : "Tap to assign"}
                        </p>
                      </div>
                      {occupied ? (
                        <Lock className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                      ) : painted ? (
                        <X className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                      ) : (
                        <Plus className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Desktop Full Proportional Week Grid */}
            <div className="hidden lg:block overflow-x-auto rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)]">
              <div className="min-w-[680px]">
                <div className={cx("grid border-b border-[color:var(--line)] bg-[color:var(--inset)]", includeSun ? "grid-cols-[96px_repeat(7,minmax(0,1fr))]" : "grid-cols-[96px_repeat(6,minmax(0,1fr))]")}>
                  <div className="px-2.5 py-2 text-[11px] font-bold uppercase tracking-wider text-[color:var(--muted)]">Time</div>
                  {days.map((d) => (
                    <div key={d} className="px-2 py-2 text-center text-[12px] font-bold text-[color:var(--ink)] border-l border-[color:var(--line-soft)]">
                      {dayName(d)}
                    </div>
                  ))}
                </div>

                {slots.map((s) => {
                  const dur = toMins(s.end) - toMins(s.start);
                  const rowH = Math.max(44, Math.round(dur * 0.68));
                  if (s.isBreak) {
                    return (
                      <div key={s.id} className="px-3 py-1.5 text-center text-[11px] font-semibold text-[color:var(--muted)] bg-[color:var(--inset)] border-b border-[color:var(--line-soft)]">
                        Break · {t12(s.start)} – {t12(s.end)} ({fmtDur(dur)})
                      </div>
                    );
                  }
                  return (
                    <div
                      key={s.id}
                      style={{ minHeight: `${rowH}px` }}
                      className={cx("grid border-b border-[color:var(--line-soft)] last:border-b-0", includeSun ? "grid-cols-[96px_repeat(7,minmax(0,1fr))]" : "grid-cols-[96px_repeat(6,minmax(0,1fr))]")}
                    >
                      <div className="px-2.5 py-1.5 flex flex-col justify-center text-[11px] tabular-nums bg-[color:var(--inset)]">
                        <span className="font-semibold text-[color:var(--ink)]">{t12(s.start)}</span>
                        <span className="text-[color:var(--muted)]">{t12(s.end)} · {fmtDur(dur)}</span>
                      </div>
                      {days.map((d) => {
                        const occupied = existingBySlot[`${d}-${s.id}`];
                        const painted = cells[`${d}-${s.id}`];
                        const bg = painted ? tint(colorOf(painted.subjectKey), 18) : undefined;
                        return (
                          <button
                            key={d}
                            type="button"
                            disabled={Boolean(occupied)}
                            onClick={() => toggleCell(d, s)}
                            style={bg ? { background: bg } : undefined}
                            className={cx(
                              "border-l border-[color:var(--line-soft)] px-1.5 py-1 flex flex-col items-center justify-center text-center transition-colors",
                              occupied
                                ? "bg-[color:var(--inset)] opacity-55 cursor-not-allowed"
                                : painted
                                  ? "font-semibold text-[color:var(--ink)]"
                                  : "hover:bg-[color:var(--inset)] text-[color:var(--muted)]"
                            )}
                          >
                            {occupied ? (
                              <span className="text-[11px] truncate max-w-full flex items-center gap-1">
                                <Lock className="w-3 h-3 shrink-0" />
                                {shortName(occupied.subject?.name)}
                              </span>
                            ) : painted ? (
                              <>
                                <span className="text-[11.5px] font-bold leading-tight truncate max-w-full">
                                  {shortName(nameOf(painted.subjectKey))}
                                </span>
                                <span className="text-[10px] capitalize text-[color:var(--muted)]">{painted.classType}</span>
                              </>
                            ) : (
                              <Plus className="w-3.5 h-3.5 opacity-35" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>,
    document.body
  );
}
