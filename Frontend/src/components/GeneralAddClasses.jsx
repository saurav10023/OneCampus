import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  Clock,
  Coffee,
  Copy,
  Eraser,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { errMsg, rulesApi } from "../api/endpoints";
import { WEEKDAYS } from "../lib/dates";
import { Alert, Button, Modal, cx } from "./Ui";

const BASE_DAYS = [1, 2, 3, 4, 5, 6];
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
const TYPES = ["lecture", "lab", "tutorial"];
const BLANK_BRUSH = { subjectKey: "", classType: "lecture", room: "", professor: "" };
const EMPTY = [];
const DAY_END = 23 * 60 + 55;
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
  const c = Math.max(0, Math.min(DAY_END, total));
  return `${String(Math.floor(c / 60)).padStart(2, "0")}:${String(c % 60).padStart(2, "0")}`;
};
const t12 = (t) => {
  const mins = toMins(t);
  const h = Math.floor(mins / 60);
  return `${h % 12 || 12}:${String(mins % 60).padStart(2, "0")}${h >= 12 ? " PM" : " AM"}`;
};
const lengthOf = (s) => toMins(s.end) - toMins(s.start);
const fmtDur = (m) => (m < 60 ? `${m}m` : m % 60 === 0 ? `${m / 60}h` : `${Math.floor(m / 60)}h ${m % 60}m`);
const idOf = (x) => x?._id || x?.id;
const refOf = (r) => {
  const s = r?.subjectId ?? r?.subject;
  return s && typeof s === "object" ? idOf(s) : s;
};
const dayName = (d) => WEEKDAYS[d].slice(0, 3);
const tint = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, var(--surface))`;
const shortName = (name = "") => {
  const words = String(name).trim().split(/\s+/).filter((w) => w && !/^(and|of|the|&)$/i.test(w));
  if (words.length <= 1) return words[0]?.slice(0, 6).toUpperCase() || "SUB";
  return words.map((w) => w[0]).join("").slice(0, 5).toUpperCase();
};

// Long codes go on two lines in narrow cells ("GEN." / "LAN") instead of being cut off
const codeLines = (code) => {
  if (code.length <= 4) return [code];
  const dot = code.search(/[.\-\s]/);
  const at = dot > 0 && dot < code.length - 1 ? dot + 1 : Math.ceil(code.length / 2);
  return [code.slice(0, at).trim(), code.slice(at).trim()];
};

const makeBlock = (start, mins, isBreak = false) => ({
  id: `b_${Math.random().toString(36).slice(2, 9)}`,
  start,
  end: fromMins(toMins(start) + mins),
  isBreak,
});

// Builds back-to-back blocks from [minutes, isBreak] pairs
const chain = (start, parts) => {
  let cur = start;
  return parts.map(([mins, isBreak]) => {
    const block = makeBlock(cur, mins, isBreak);
    cur = block.end;
    return block;
  });
};

const PRESETS = [
  {
    key: "hourly",
    label: "Hourly (9–4)",
    build: () => chain("09:00", [[60], [60], [60], [60], [60, true], [60], [60]]),
  },
  {
    key: "mixed",
    label: "Mixed (2×1h + 2×2h)",
    build: () => chain("09:00", [[60], [60], [120], [60, true], [120]]),
  },
  {
    key: "fifty",
    label: "50-min (8–4)",
    build: () => [
      ...["08:00", "09:00", "10:00", "11:00", "12:00"].map((t) => makeBlock(t, 50)),
      makeBlock("12:50", 40, true),
      ...["13:30", "14:30", "15:30"].map((t) => makeBlock(t, 50)),
    ],
  },
];

const storageKeyOf = (setupId) => `bitattend:custom-grid-slots:${setupId}`;

const readStored = (setupId) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKeyOf(setupId)));
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    /* ignore */
  }
  return null;
};
const loadSavedSlots = (setupId) => readStored(setupId) || PRESETS[0].build();

const overlapsSlot = (rule, slot) =>
  String(rule.startTime || "") < slot.end && String(rule.endTime || "") > slot.start;

const INPUT =
  "h-9 min-w-0 rounded-lg border border-[color:var(--line)] bg-[color:var(--surface)] px-2 text-[12px] text-[color:var(--ink)]";
const SOFT_BTN =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[color:var(--line)] bg-[color:var(--surface)] px-2.5 text-[12px] font-semibold text-[color:var(--body)] disabled:opacity-40";
const ICON_BTN =
  "inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--surface)] text-[color:var(--body)] disabled:opacity-35";
const MINI_BTN =
  "inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-md text-[color:var(--muted)] hover:text-[color:var(--ink)]";
const PANEL = "rounded-xl bg-[color:var(--inset)] p-2.5";
const HEADING = "text-[10.5px] font-bold uppercase tracking-wide text-[color:var(--muted)]";

// Fixed-width time label: digits and AM/PM are sized separately so it never spills into the grid
const GridTime = ({ value, strong }) => {
  const [clock, meridiem] = t12(value).split(" ");
  return (
    <span
      className={cx(
        "flex items-baseline justify-end gap-px whitespace-nowrap leading-none tabular-nums tracking-tight",
        strong ? "text-[11.5px] font-bold text-[color:var(--ink)]" : "text-[10.5px] font-medium text-[color:var(--muted)]"
      )}
    >
      {clock}
      <span className="w-[11px] shrink-0 text-left text-[7.5px] font-semibold">{meridiem}</span>
    </span>
  );
};

// Commits on blur / Enter so that half-typed times are never applied
const TimeInput = ({ value, onCommit, label }) => (
  <input
    key={value}
    type="time"
    defaultValue={value}
    aria-label={label}
    onBlur={(e) => {
      const next = e.target.value;
      if (!next || next === value) e.target.value = value;
      else if (!onCommit(next)) e.target.value = value;
    }}
    onKeyDown={(e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.currentTarget.blur();
      }
    }}
    className={cx(INPUT, "w-0 flex-1 px-1.5 tabular-nums max-sm:[&::-webkit-calendar-picker-indicator]:hidden")}
  />
);

export default function GeneralAddClasses({
  open,
  onClose,
  setupId,
  subjects = EMPTY,
  existingRules = EMPTY,
  onDone,
}) {
  const activeSubjects = subjects.filter((s) => !s.archivedAt && !s.isArchived);
  const byId = Object.fromEntries(activeSubjects.map((s) => [String(idOf(s)), s]));

  const subjOfRule = (r) => {
    if (!r) return null;
    const rid = refOf(r);
    const pop =
      (r.subjectId && typeof r.subjectId === "object" ? r.subjectId : null) ||
      (r.subject && typeof r.subject === "object" ? r.subject : null);
    return (rid ? byId[String(rid)] : null) || pop;
  };
  const nameOf = (k, r) => byId[String(k)]?.name || subjOfRule(r)?.name || r?.subjectName || "";
  const codeOf = (k, r) => {
    const s = byId[String(k)] || subjOfRule(r);
    return s?.code || shortName(s?.name || r?.subjectName || "");
  };
  const colorOf = (k, r) => byId[String(k)]?.color || subjOfRule(r)?.color || "var(--accent-soft)";

  const [pickerOpen, setPickerOpen] = useState(false);
  const [timesOpen, setTimesOpen] = useState(false);
  const [slots, setSlots] = useState(() => loadSavedSlots(setupId));
  const [startAnchor, setStartAnchor] = useState("09:00");
  const [includeSun, setIncludeSun] = useState(false);
  const [customDur, setCustomDur] = useState("75");

  const [brush, setBrush] = useState(BLANK_BRUSH);
  const [erasing, setErasing] = useState(false);
  const [day, setDay] = useState(null); // day whose menu is open
  const [cells, setCells] = useState({}); // key: `${weekday}-${slotId}` -> brush
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [rulesState, setRulesState] = useState(existingRules);
  const [selectedRule, setSelectedRule] = useState(null);
  const [ruleForm, setRuleForm] = useState({ subjectId: "", classType: "lecture", room: "", professor: "" });
  const [ruleBusy, setRuleBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [discard, setDiscard] = useState(false);

  const dragRef = useRef(null); // "paint" | "erase" while the mouse is held
  const mouseHandled = useRef(false);

  const days = includeSun ? ALL_DAYS : BASE_DAYS;
  const busy = saving || ruleBusy;

  const clearMessages = () => {
    setError("");
    setStatusMsg("");
  };

  useEffect(() => {
    setRulesState(existingRules);
    if (existingRules.some((r) => r.isActive !== false && Number(r.weekday) === 0)) setIncludeSun(true);
  }, [existingRules]);

  useEffect(() => {
    if (!open) return;
    const stored = readStored(setupId);
    const loaded = stored || PRESETS[0].build();
    setSlots(loaded);
    setStartAnchor(loaded[0]?.start || "09:00");
    setTimesOpen(false);
    setPickerOpen(false);
    setCells({});
    setPast([]);
    setFuture([]);
    setRulesState(existingRules);
    setSelectedRule(null);
    setConfirmDeleteId("");
    setErasing(false);
    clearMessages();
    setDiscard(false);
    setDay(null);
  }, [open, setupId]);

  // Keep a valid subject selected, even if subjects load late
  useEffect(() => {
    if (!open) return;
    setBrush((b) => (b.subjectKey && byId[b.subjectKey] ? b : { ...BLANK_BRUSH, subjectKey: idOf(activeSubjects[0]) || "" }));
  }, [open, subjects]);

  useEffect(() => {
    if (!setupId || !slots.length) return;
    try {
      localStorage.setItem(storageKeyOf(setupId), JSON.stringify(slots));
    } catch {
      /* ignore */
    }
  }, [setupId, slots]);

  useEffect(() => {
    const stop = () => {
      dragRef.current = null;
    };
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, []);

  /* ---------- history ---------- */
  const remember = () => {
    setPast((p) => [...p.slice(-39), { slots, cells }]);
    setFuture([]);
    setDiscard(false);
    clearMessages();
  };

  const undo = () => {
    if (!past.length || busy) return;
    const prev = past[past.length - 1];
    setPast(past.slice(0, -1));
    setFuture([{ slots, cells }, ...future]);
    setSlots(prev.slots);
    setCells(prev.cells);
  };

  const redo = () => {
    if (!future.length || busy) return;
    const [next, ...rest] = future;
    setFuture(rest);
    setPast([...past, { slots, cells }]);
    setSlots(next.slots);
    setCells(next.cells);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (k === "y" || (k === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /* ---------- time slots ---------- */
  const nextStart = slots.length ? slots[slots.length - 1].end : startAnchor;

  // Moves blocks from `from` onwards by `delta` minutes, keeping the gaps between them
  const shift = (list, from, delta) => {
    if (list.slice(from).some((b) => toMins(b.end) + delta > DAY_END)) return null;
    return list.map((b, i) =>
      i < from ? b : { ...b, start: fromMins(toMins(b.start) + delta), end: fromMins(toMins(b.end) + delta) }
    );
  };

  const applySlots = (next) => {
    if (!next) {
      setError("That would run past midnight. Use shorter or fewer slots.");
      return false;
    }
    remember();
    setSlots(next);
    if (next[0]) setStartAnchor(next[0].start);
    return true;
  };

  const appendBlock = (mins, isBreak = false) => {
    const len = Math.max(15, Math.min(360, Number(mins) || 60));
    applySlots(toMins(nextStart) + len > DAY_END ? null : [...slots, makeBlock(nextStart, len, isBreak)]);
  };

  const setLength = (idx, len) => {
    if (len < 15 || len > 360) {
      setError("A slot must be between 15 minutes and 6 hours.");
      return false;
    }
    const s = slots[idx];
    if (toMins(s.start) + len > DAY_END) return applySlots(null);
    const moved = shift(slots, idx + 1, len - lengthOf(s));
    if (moved) moved[idx] = { ...s, end: fromMins(toMins(s.start) + len) };
    return applySlots(moved);
  };

  const setSlotStart = (idx, value) => {
    if (idx > 0 && value < slots[idx - 1].end) {
      setError(`This slot can't start before ${t12(slots[idx - 1].end)}.`);
      return false;
    }
    return applySlots(shift(slots, idx, toMins(value) - toMins(slots[idx].start)));
  };

  const removeBlock = (idx) => {
    const removed = slots[idx];
    applySlots(slots.filter((_, i) => i !== idx));
    setCells(Object.fromEntries(Object.entries(cells).filter(([k]) => !k.endsWith(`-${removed.id}`))));
  };

  const replaceSlots = (next) => {
    if (applySlots(next)) setCells({});
  };

  /* ---------- saved classes ---------- */
  const liveRules = useMemo(() => rulesState.filter((r) => r.isActive !== false), [rulesState]);

  const existingBySlot = useMemo(() => {
    const map = {};
    for (const d of ALL_DAYS) {
      for (const s of slots) {
        if (s.isBreak) continue;
        const match = liveRules.find((r) => Number(r.weekday) === d && overlapsSlot(r, s));
        if (match) map[`${d}-${s.id}`] = match;
      }
    }
    return map;
  }, [liveRules, slots]);

  // Saved classes that no cell can show, so they stay editable
  const hiddenRules = useMemo(() => {
    const shown = new Set(Object.entries(existingBySlot).filter(([k]) => days.includes(Number(k.split("-")[0]))).map(([, r]) => r));
    return liveRules.filter((r) => !shown.has(r));
  }, [liveRules, existingBySlot, days]);

  const openRule = (rule) => {
    setSelectedRule(rule);
    setRuleForm({
      subjectId: String(refOf(rule) || ""),
      classType: rule.classType || "lecture",
      room: rule.room || "",
      professor: rule.professor || "",
    });
    setConfirmDeleteId("");
    clearMessages();
  };

  const saveRuleEdit = async (e) => {
    e.preventDefault();
    if (!selectedRule || ruleBusy) return;
    setRuleBusy(true);
    clearMessages();
    try {
      const payload = {
        subjectId: ruleForm.subjectId,
        classType: ruleForm.classType,
        room: ruleForm.room.trim(),
        professor: ruleForm.professor.trim(),
      };
      const res = await rulesApi.update(setupId, idOf(selectedRule), payload);
      const updated = res?.rule || {
        ...selectedRule,
        ...payload,
        subject: byId[payload.subjectId] || selectedRule.subject,
      };
      setRulesState((prev) => prev.map((r) => (idOf(r) === idOf(selectedRule) ? updated : r)));
      setSelectedRule(null);
      setStatusMsg("Class updated.");
      onDone?.(0, "Class updated.");
    } catch (err) {
      setError(errMsg(err, "Could not update class."));
    } finally {
      setRuleBusy(false);
    }
  };

  const deleteExistingRule = async () => {
    if (!selectedRule || ruleBusy) return;
    const rid = idOf(selectedRule);
    if (confirmDeleteId !== rid) {
      setConfirmDeleteId(rid);
      return;
    }
    setRuleBusy(true);
    clearMessages();
    try {
      await rulesApi.remove(setupId, rid, true);
      setRulesState((prev) => prev.filter((r) => idOf(r) !== rid));
      setSelectedRule(null);
      setConfirmDeleteId("");
      setStatusMsg("Class deleted.");
      onDone?.(0, "Class deleted.");
    } catch (err) {
      setError(errMsg(err, "Could not delete class."));
    } finally {
      setRuleBusy(false);
    }
  };

  /* ---------- painting ---------- */
  const needSubject = () => {
    if (erasing || brush.subjectKey) return false;
    setError("Pick a subject first.");
    return true;
  };

  // What a tap on this cell should do with the current tool
  const actionFor = (key) => {
    const cur = cells[key];
    const same = cur && ["subjectKey", "classType", "room", "professor"].every((f) => cur[f] === brush[f]);
    return erasing || same ? "erase" : "paint";
  };

  const applyTo = (keys, action) => {
    setCells((prev) => {
      const next = { ...prev };
      for (const k of keys) {
        if (action === "erase") delete next[k];
        else next[k] = { ...brush };
      }
      return next;
    });
  };

  const tapCell = (d, s) => {
    if (busy) return;
    const occupied = existingBySlot[`${d}-${s.id}`];
    if (occupied) {
      openRule(occupied);
      return;
    }
    const key = `${d}-${s.id}`;
    if (!cells[key] && needSubject()) return;
    remember();
    setSelectedRule(null);
    applyTo([key], actionFor(key));
  };

  const cellHandlers = (d, s) => ({
    onPointerDown: (e) => {
      mouseHandled.current = false;
      const key = `${d}-${s.id}`;
      if (e.pointerType !== "mouse" || e.button !== 0 || busy || existingBySlot[key]) return;
      dragRef.current = actionFor(key);
      mouseHandled.current = true;
      tapCell(d, s);
    },
    onPointerEnter: (e) => {
      const key = `${d}-${s.id}`;
      if (dragRef.current && e.buttons === 1 && !busy && !existingBySlot[key]) applyTo([key], dragRef.current);
    },
    onClick: (e) => {
      // e.detail is 0 for keyboard activation
      if (mouseHandled.current && e.detail > 0) {
        mouseHandled.current = false;
        return;
      }
      tapCell(d, s);
    },
  });

  const freeKey = (d, s) => !s.isBreak && !existingBySlot[`${d}-${s.id}`];

  // Fill (or erase) one time slot across the whole week
  const fillRow = (s) => {
    if (busy || needSubject()) return;
    const keys = days.filter((d) => freeKey(d, s)).map((d) => `${d}-${s.id}`);
    if (!keys.length) return;
    const action = keys.every((k) => actionFor(k) === "erase") ? "erase" : "paint";
    remember();
    applyTo(keys, action);
  };

  const copyDay = (fromDay, targets) => {
    if (busy) return;
    const next = { ...cells };
    let copied = 0;
    for (const to of targets) {
      if (to === fromDay) continue;
      for (const s of slots) {
        if (!freeKey(to, s)) continue;
        // Source may be a painted class or an already saved one
        const saved = existingBySlot[`${fromDay}-${s.id}`];
        const src =
          cells[`${fromDay}-${s.id}`] ||
          (saved && byId[String(refOf(saved))]
            ? {
                subjectKey: String(refOf(saved)),
                classType: saved.classType || "lecture",
                room: saved.room || "",
                professor: saved.professor || "",
              }
            : null);
        if (src) {
          next[`${to}-${s.id}`] = { ...src };
          copied += 1;
        }
      }
    }
    if (!copied) {
      setError(`Nothing to copy from ${WEEKDAYS[fromDay]}, or those times are already taken.`);
      return;
    }
    remember();
    setCells(next);
  };

  const clearDay = (d) => {
    const next = Object.fromEntries(Object.entries(cells).filter(([k]) => !k.startsWith(`${d}-`)));
    if (Object.keys(next).length === Object.keys(cells).length) return;
    remember();
    setCells(next);
  };

  // Merge adjacent slots on the same day with identical details into one rule
  const pendingRules = useMemo(() => {
    const out = [];
    for (const d of days) {
      let cur = null;
      for (const s of slots) {
        const c = s.isBreak || existingBySlot[`${d}-${s.id}`] ? null : cells[`${d}-${s.id}`];
        if (!c?.subjectKey) {
          if (cur) out.push(cur);
          cur = null;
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
  const plural = (n) => `${n} class${n === 1 ? "" : "es"}`;

  const requestClose = () => {
    if (saving) return;
    if (pendingRules.length && !discard) setDiscard(true);
    else onClose();
  };

  const save = async () => {
    if (busy || !pendingRules.length) return;
    setSaving(true);
    clearMessages();
    const left = { ...cells };
    const added = [];
    const failed = [];

    for (const item of pendingRules) {
      const { _slotIds, ...payload } = item;
      if (!payload.room) delete payload.room;
      if (!payload.professor) delete payload.professor;
      try {
        const res = await rulesApi.create(setupId, payload);
        added.push(
          res?.rule || {
            ...payload,
            _id: res?._id || `tmp_${Date.now()}_${Math.random()}`,
            subject: byId[payload.subjectId],
            isActive: true,
          }
        );
        for (const sid of _slotIds) delete left[`${item.weekday}-${sid}`];
      } catch (e) {
        failed.push(`${dayName(item.weekday)} ${t12(item.startTime)}: ${errMsg(e, "could not add")}`);
      }
    }

    setCells(left);
    setPast([]);
    setFuture([]);
    if (added.length) setRulesState((prev) => [...prev, ...added]);
    setSaving(false);
    if (added.length) onDone?.(added.length);
    if (failed.length) {
      setError(`${added.length} added. ${failed.join(" | ")}. Press Save to retry.`);
    } else if (added.length) {
      setStatusMsg(`Added ${plural(added.length)}. Keep editing or tap Close.`);
    }
  };

  /* ---------- rendering ---------- */
  const hasClassSlot = slots.some((s) => !s.isBreak);
  const current = byId[String(brush.subjectKey)];
  const gridCols = { gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))` };

  const renderCell = (d, s) => {
    const occupied = existingBySlot[`${d}-${s.id}`];
    const painted = occupied ? null : cells[`${d}-${s.id}`];
    const info = occupied || painted;
    const key = occupied ? refOf(occupied) : painted?.subjectKey;
    const color = info ? colorOf(key, occupied) : null;
    const type = info?.classType || "lecture";
    const label = `${WEEKDAYS[d]} ${t12(s.start)} to ${t12(s.end)}: ${
      info
        ? `${nameOf(key, occupied) || "Saved class"}, ${type}${info.room ? `, ${info.room}` : ""}, ${occupied ? "saved" : "not saved yet"}`
        : "empty"
    }`;

    return (
      <button
        key={d}
        type="button"
        disabled={busy}
        aria-label={label}
        title={label}
        {...cellHandlers(d, s)}
        style={color ? { background: tint(color, painted ? 30 : 12), borderColor: color } : undefined}
        className={cx(
          "flex h-12 min-w-0 select-none flex-col items-center justify-center overflow-hidden rounded-md border leading-none",
          "transition-transform active:scale-95",
          !info && "border-[color:var(--line-soft)] bg-[color:var(--inset)] hover:border-[color:var(--accent)]",
          painted && "border-2",
          occupied && "border-dashed"
        )}
      >
        {info && (
          <>
            <span className="max-w-full text-center text-[10px] font-bold leading-[1.1] tracking-tight text-[color:var(--ink)] sm:text-[11.5px]">
              {codeLines(codeOf(key, occupied)).map((line, n) => (
                <span key={n} className="block truncate sm:inline">{line}</span>
              ))}
            </span>
            {type !== "lecture" && (
              <span className="mt-0.5 text-[8.5px] font-semibold uppercase text-[color:var(--muted)]">
                {type === "lab" ? "lab" : "tut"}
              </span>
            )}
          </>
        )}
      </button>
    );
  };

  const footer = discard ? (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[13px] font-semibold text-[color:var(--ink)]">Discard unsaved classes?</p>
      <div className="ml-auto flex gap-2">
        <Button variant="glass" onClick={() => setDiscard(false)}>Keep</Button>
        <Button variant="danger" onClick={onClose}>Discard</Button>
      </div>
    </div>
  ) : (
    <div className="space-y-2">
      {statusMsg && <Alert type="success">{statusMsg}</Alert>}
      {error && <Alert type="error">{error}</Alert>}
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-[12px] font-semibold leading-tight text-[color:var(--muted)]" aria-live="polite">
          {pendingRules.length ? `${plural(pendingRules.length)} · ${totalUnits} unit${totalUnits === 1 ? "" : "s"}` : "No changes yet"}
        </p>
        <div className="flex shrink-0 gap-2">
          <Button variant="glass" onClick={requestClose} disabled={busy}>Close</Button>
          <Button loading={saving} disabled={!pendingRules.length || ruleBusy} onClick={save}>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Check className="h-4 w-4" aria-hidden="true" />
              Save{pendingRules.length ? ` (${pendingRules.length})` : ""}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );

  return createPortal(
    <Modal open={open} onClose={requestClose} title="Timetable" size="2xl" footer={footer}>
      <div className="space-y-3">
        {/* Step 1: Chain-Block Time Slot Builder */}
        <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] overflow-hidden">
          <button
            type="button"
            onClick={() => setTimesOpen((v) => !v)}
            aria-expanded={timesOpen}
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-[color:var(--surface)] transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-[color:var(--accent-soft)] shrink-0" />
              <span className="text-[13px] font-semibold text-[color:var(--ink)] truncate">
                1. Time Slots ({slots.filter((s) => !s.isBreak).length} classes)
              </span>
            </span>
            <ChevronDown className={cx("w-4 h-4 text-[color:var(--muted)] shrink-0 transition-transform", timesOpen && "rotate-180")} />
          </button>

          {timesOpen && (
            <div className="p-3 pt-2 border-t border-[color:var(--line-soft)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11.5px] font-semibold text-[color:var(--muted)] mr-1">Templates:</span>
                  {PRESETS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => replaceSlots(p.build())}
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
                    onChange={(e) => {
                      setIncludeSun(e.target.checked);
                      if (!e.target.checked && day === 0) setDay(null);
                    }}
                    className="rounded accent-indigo-600"
                  />
                  Include Sun
                </label>
              </div>

              {/* Chain-block builder pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--muted)]">
                  Start
                  <span className="flex w-28">
                    <TimeInput
                      label="Start"
                      value={slots[0]?.start || startAnchor}
                      onCommit={(v) => {
                        if (slots.length) return setSlotStart(0, v);
                        setStartAnchor(v);
                        return true;
                      }}
                    />
                  </span>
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
                          onClick={() => setLength(idx, lengthOf(s) - 15)}
                          title="Shorten 15m"
                          className="p-0.5 text-[color:var(--muted)] hover:text-[color:var(--ink)]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setLength(idx, lengthOf(s) + 15)}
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
                    onClick={() => replaceSlots([])}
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

        {/* Toolbar: subject picker, eraser, undo, redo */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            aria-expanded={pickerOpen}
            aria-label="Choose subject and class type"
            className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-[color:var(--line)] bg-[color:var(--surface)] px-2.5 text-left"
          >
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: current?.color || "var(--accent-soft)" }} />
            <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-[color:var(--ink)]">
              {erasing ? (
                "Eraser"
              ) : current ? (
                <>
                  <span className="sm:hidden">{current.code || current.name}</span>
                  <span className="hidden sm:inline">{current.name}</span>
                </>
              ) : (
                "Select subject"
              )}
            </span>
            {!erasing && <span className="shrink-0 text-[11px] capitalize text-[color:var(--muted)] max-[359px]:hidden">{brush.classType}</span>}
            <ChevronDown className={cx("h-4 w-4 shrink-0 text-[color:var(--muted)] transition-transform", pickerOpen && "rotate-180")} />
          </button>
          <button
            type="button"
            className={cx(ICON_BTN, erasing && "border-[color:var(--accent)] bg-[color:var(--accent)] text-white")}
            onClick={() => setErasing((v) => !v)}
            aria-pressed={erasing}
            aria-label="Eraser"
          >
            <Eraser className="h-4 w-4" />
          </button>
          <button type="button" className={ICON_BTN} onClick={undo} disabled={!past.length || busy} aria-label="Undo">
            <Undo2 className="h-4 w-4" />
          </button>
          <button type="button" className={ICON_BTN} onClick={redo} disabled={!future.length || busy} aria-label="Redo">
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        {pickerOpen && (
          <div className={cx(PANEL, "space-y-2")}>
            <div className="grid grid-cols-3 gap-1">
              {TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={brush.classType === t}
                  onClick={() => {
                    setErasing(false);
                    setBrush((b) => ({ ...b, classType: t }));
                  }}
                  className={cx(
                    "h-8 rounded-md text-[12px] font-bold capitalize",
                    brush.classType === t ? "bg-[color:var(--accent)] text-white" : "bg-[color:var(--surface)] text-[color:var(--body)]"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <input value={brush.room} onChange={(e) => setBrush((b) => ({ ...b, room: e.target.value }))} placeholder="Room (optional)" aria-label="Room" className={INPUT} />
              <input value={brush.professor} onChange={(e) => setBrush((b) => ({ ...b, professor: e.target.value }))} placeholder="Professor (optional)" aria-label="Professor" className={INPUT} />
            </div>
            <div className="grid max-h-52 gap-1 overflow-y-auto sm:grid-cols-2">
              {activeSubjects.map((s) => {
                const on = brush.subjectKey === idOf(s);
                return (
                  <button
                    key={idOf(s)}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setBrush((b) => ({ ...b, subjectKey: idOf(s) }));
                      setErasing(false);
                      setPickerOpen(false);
                      setError("");
                    }}
                    className={cx(
                      "flex h-10 min-w-0 items-center gap-2 rounded-lg border bg-[color:var(--surface)] px-2.5 text-left",
                      on ? "border-[color:var(--accent)]" : "border-transparent"
                    )}
                  >
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: s.color || "var(--accent-soft)" }} />
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-[color:var(--ink)]">{s.name}</span>
                    {on && <Check className="h-4 w-4 shrink-0 text-[color:var(--accent-soft)]" />}
                  </button>
                );
              })}
            </div>
            {!activeSubjects.length && <p className="text-[12px] text-[color:var(--muted)]">Add subjects first in the Subjects tab.</p>}
          </div>
        )}

        {/* Week grid */}
        {!hasClassSlot ? (
          <p className="rounded-lg border border-dashed border-[color:var(--line)] p-5 text-center text-[13px] text-[color:var(--muted)]">
            No time slots. Add them under “Time Slots” above.
          </p>
        ) : (
          <div className="space-y-1">
            <div className="grid gap-[3px] sm:gap-1" style={gridCols}>
              <span className={cx(HEADING, "flex items-center justify-center")}>Time</span>
              {days.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDay(day === d ? null : d)}
                  aria-expanded={day === d}
                  aria-label={`${WEEKDAYS[d]} options`}
                  className={cx(
                    "h-8 rounded-md text-[11.5px] font-bold",
                    day === d ? "bg-[color:var(--accent)] text-white" : "text-[color:var(--ink)] hover:bg-[color:var(--inset)]"
                  )}
                >
                  {dayName(d)}
                </button>
              ))}
            </div>

            {day !== null && days.includes(day) && (
              <div className={cx(PANEL, "flex flex-wrap items-center gap-1.5")}>
                <select
                  value=""
                  onChange={(e) => e.target.value !== "" && copyDay(Number(e.target.value), [day])}
                  aria-label={`Copy into ${WEEKDAYS[day]}`}
                  className={cx(INPUT, "flex-1")}
                >
                  <option value="">Copy from…</option>
                  {days.filter((d) => d !== day).map((d) => (
                    <option key={d} value={d}>{WEEKDAYS[d]}</option>
                  ))}
                </select>
                <button type="button" className={SOFT_BTN} disabled={busy} onClick={() => copyDay(day, days)}>
                  <Copy className="h-3.5 w-3.5" />To all days
                </button>
                <button type="button" className={SOFT_BTN} disabled={busy} onClick={() => clearDay(day)}>Clear</button>
              </div>
            )}

            {slots.map((s) =>
              s.isBreak ? (
                <p key={s.id} className="py-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-[color:var(--muted)]">
                  Break {t12(s.start)}–{t12(s.end)}
                </p>
              ) : (
                <div key={s.id} className="grid gap-[3px] sm:gap-1" style={gridCols}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fillRow(s)}
                    aria-label={`Fill ${t12(s.start)} on all days`}
                    title="Fill this time on all free days"
                    className="flex h-12 min-w-0 flex-col items-stretch justify-center gap-1.5 overflow-hidden rounded-md bg-[color:var(--inset)] px-0.5"
                  >
                    <GridTime value={s.start} strong />
                    <GridTime value={s.end} />
                  </button>
                  {days.map((d) => renderCell(d, s))}
                </div>
              )
            )}
            <p className="pt-1 text-center text-[10.5px] text-[color:var(--muted)]">
              Tap a cell to add · tap a time to fill the row · tap a day to copy
            </p>
          </div>
        )}

        {hiddenRules.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[color:var(--muted)]">Outside grid:</span>
            {hiddenRules.map((r) => (
              <button key={idOf(r)} type="button" className={SOFT_BTN} onClick={() => openRule(r)}>
                {dayName(Number(r.weekday))} {t12(r.startTime)} · {codeOf(refOf(r), r)}
              </button>
            ))}
          </div>
        )}

        {/* Saved class editor, pinned to the bottom while open */}
        {selectedRule && (
          <form onSubmit={saveRuleEdit} className="sticky bottom-0 z-20 space-y-2 rounded-xl border-2 border-[color:var(--accent)] bg-[color:var(--surface)] p-2.5 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-[12.5px] font-bold text-[color:var(--ink)]">
                {dayName(Number(selectedRule.weekday))} {t12(selectedRule.startTime)}–{t12(selectedRule.endTime)} · saved
              </p>
              <button type="button" onClick={() => setSelectedRule(null)} aria-label="Close editor" className={MINI_BTN}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <select value={ruleForm.subjectId} onChange={(e) => setRuleForm((f) => ({ ...f, subjectId: e.target.value }))} aria-label="Subject" className={INPUT}>
                {activeSubjects.map((s) => (
                  <option key={idOf(s)} value={idOf(s)}>{s.name}</option>
                ))}
              </select>
              <select value={ruleForm.classType} onChange={(e) => setRuleForm((f) => ({ ...f, classType: e.target.value }))} aria-label="Class type" className={cx(INPUT, "capitalize")}>
                {TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <input value={ruleForm.room} onChange={(e) => setRuleForm((f) => ({ ...f, room: e.target.value }))} placeholder="Room" aria-label="Room" className={INPUT} />
              <input value={ruleForm.professor} onChange={(e) => setRuleForm((f) => ({ ...f, professor: e.target.value }))} placeholder="Professor" aria-label="Professor" className={INPUT} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="danger" disabled={ruleBusy} onClick={deleteExistingRule}>
                {confirmDeleteId === idOf(selectedRule) ? "Confirm delete" : "Delete"}
              </Button>
              <Button type="submit" size="sm" loading={ruleBusy}>Update</Button>
            </div>
          </form>
        )}
      </div>
    </Modal>,
    document.body
  );
}