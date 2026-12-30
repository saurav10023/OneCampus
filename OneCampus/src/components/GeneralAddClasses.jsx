import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Check,
  ChevronDown,
  Clock,
  Coffee,
  Copy,
  Eraser,
  Lock,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react-native';
import { Alert } from './Ui';
import { rulesApi, errMsg } from '@/api/endpoints';
import { useThemeTokens } from '@/styles/darkTheme';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const BASE_DAYS = [1, 2, 3, 4, 5, 6];
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
const TYPES = ['lecture', 'lab', 'tutorial'];
const BLANK_BRUSH = { subjectKey: '', classType: 'lecture', room: '', professor: '' };
const EMPTY = [];
const DAY_END = 23 * 60 + 55;
const DURATION_CHIPS = [
  { label: '+45m', mins: 45 },
  { label: '+50m', mins: 50 },
  { label: '+1h', mins: 60 },
  { label: '+1.5h', mins: 90 },
  { label: '+2h', mins: 120 },
  { label: '+3h', mins: 180 },
];

/* ---------- helpers (same logic as web) ---------- */
const toMins = (hhmm) => {
  const [h, m] = String(hhmm || '09:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
};
const fromMins = (total) => {
  const c = Math.max(0, Math.min(DAY_END, total));
  return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`;
};
const t12 = (t) => {
  const mins = toMins(t);
  const h = Math.floor(mins / 60);
  return `${h % 12 || 12}:${String(mins % 60).padStart(2, '0')}${h >= 12 ? ' PM' : ' AM'}`;
};
// Accepts "9", "930", "09:30", "2pm", "14:00"
const parseTime = (text) => {
  const match = String(text).trim().match(/^(\d{1,2})(?:[:.]?(\d{2}))?\s*(?:([ap])\.?m?\.?)?$/i);
  if (!match) return null;
  let h = Number(match[1]);
  const m = Number(match[2] || 0);
  const ap = match[3]?.toLowerCase();
  if (m > 59 || (ap ? h < 1 || h > 12 : h > 23)) return null;
  if (ap) h = (h % 12) + (ap === 'p' ? 12 : 0);
  return fromMins(h * 60 + m);
};
const lengthOf = (s) => toMins(s.end) - toMins(s.start);
const fmtDur = (m) => (m < 60 ? `${m}m` : m % 60 === 0 ? `${m / 60}h` : `${Math.floor(m / 60)}h ${m % 60}m`);
const idOf = (x) => x?._id || x?.id;
const refOf = (r) => {
  const s = r?.subjectId ?? r?.subject;
  return s && typeof s === 'object' ? idOf(s) : s;
};
const dayName = (d) => WEEKDAYS[d].slice(0, 3);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const shortName = (name = '') => {
  const words = String(name).trim().split(/\s+/).filter((w) => w && !/^(and|of|the|&)$/i.test(w));
  if (words.length <= 1) return words[0]?.slice(0, 6).toUpperCase() || 'SUB';
  return words.map((w) => w[0]).join('').slice(0, 5).toUpperCase();
};
const codeLines = (code) => {
  if (code.length <= 4) return [code];
  const dot = code.search(/[.\-\s]/);
  const at = dot > 0 && dot < code.length - 1 ? dot + 1 : Math.ceil(code.length / 2);
  return [code.slice(0, at).trim(), code.slice(at).trim()];
};
// React Native has no color-mix(), so tint with an alpha channel
const tint = (color, pct) => {
  let hex = String(color || '');
  if (/^#[0-9a-f]{3}$/i.test(hex)) hex = `#${[...hex.slice(1)].map((c) => c + c).join('')}`;
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return 'transparent';
  return hex + Math.round((pct / 100) * 255).toString(16).padStart(2, '0');
};

const makeBlock = (start, mins, isBreak = false) => ({
  id: `b_${Math.random().toString(36).slice(2, 9)}`,
  start,
  end: fromMins(toMins(start) + mins),
  isBreak,
});
const chain = (start, parts) => {
  let cur = start;
  return parts.map(([mins, isBreak]) => {
    const block = makeBlock(cur, mins, isBreak);
    cur = block.end;
    return block;
  });
};
const PRESETS = [
  { key: 'hourly', label: 'Hourly (9–4)', build: () => chain('09:00', [[60], [60], [60], [60], [60, true], [60], [60]]) },
  { key: 'mixed', label: 'Mixed (2×1h + 2×2h)', build: () => chain('09:00', [[60], [60], [120], [60, true], [120]]) },
  {
    key: 'fifty',
    label: '50-min (8–4)',
    build: () => [
      ...['08:00', '09:00', '10:00', '11:00', '12:00'].map((t) => makeBlock(t, 50)),
      makeBlock('12:50', 40, true),
      ...['13:30', '14:30', '15:30'].map((t) => makeBlock(t, 50)),
    ],
  },
];

const storageKeyOf = (setupId) => `bitattend:custom-grid-slots:${setupId}`;
const readStored = async (setupId) => {
  try {
    const parsed = JSON.parse(await AsyncStorage.getItem(storageKeyOf(setupId)));
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    /* ignore */
  }
  return null;
};
const overlapsSlot = (rule, slot) =>
  String(rule.startTime || '') < slot.end && String(rule.endTime || '') > slot.start;

/* ---------- theme ---------- */
const usePalette = () => {
  const { colors, dark } = useThemeTokens();
  return {
    bg: dark ? '#05070C' : colors.surface,
    surface: dark ? '#0C1018' : colors.surface,
    inset: dark ? '#141A28' : colors.inset,
    line: dark ? 'rgba(255,255,255,0.10)' : colors.line,
    ink: colors.ink,
    body: colors.body,
    muted: colors.muted,
    accent: colors.accent,
    danger: '#EF4444',
  };
};

/* ---------- small components ---------- */
const T = ({ style, ...props }) => <Text maxFontSizeMultiplier={1.2} style={style} {...props} />;

const Btn = ({ label, icon: Icon, onPress, disabled, variant = 'soft', loading, style, a11y, selected }) => {
  const c = usePalette();
  const solid = variant === 'primary' || variant === 'danger';
  const fg = solid ? '#FFFFFF' : c.body;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={a11y || label}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      hitSlop={3}
      style={({ pressed }) => [
        st.btn,
        {
          backgroundColor: variant === 'primary' ? c.accent : variant === 'danger' ? c.danger : c.surface,
          borderColor: variant === 'primary' ? c.accent : variant === 'danger' ? c.danger : c.line,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={fg} /> : Icon ? <Icon size={15} color={fg} /> : null}
      {label ? <T numberOfLines={1} style={[st.btnText, { color: fg }]}>{label}</T> : null}
    </Pressable>
  );
};

const Input = ({ style, ...props }) => {
  const c = usePalette();
  return (
    <TextInput
      placeholderTextColor={c.muted}
      maxFontSizeMultiplier={1.2}
      style={[st.input, { color: c.ink, borderColor: c.line, backgroundColor: c.surface }, style]}
      {...props}
    />
  );
};

// Commits on blur / submit so half-typed times are never applied
const TimeInput = ({ value, onCommit }) => {
  const [text, setText] = useState(t12(value));
  useEffect(() => setText(t12(value)), [value]);
  const commit = () => {
    const next = parseTime(text);
    if (!next || next === value || !onCommit(next)) setText(t12(value));
    else setText(t12(next));
  };
  return (
    <Input
      value={text}
      onChangeText={setText}
      onEndEditing={commit}
      accessibilityLabel="Start time"
      selectTextOnFocus
      returnKeyType="done"
      style={{ width: 92 }}
    />
  );
};

const TypePicker = ({ value, onChange }) => {
  const c = usePalette();
  return (
    <View style={st.row}>
      {TYPES.map((t) => (
        <Btn
          key={t}
          label={cap(t)}
          selected={value === t}
          variant={value === t ? 'primary' : 'soft'}
          onPress={() => onChange(t)}
          style={{ flex: 1, backgroundColor: value === t ? c.accent : c.surface }}
        />
      ))}
    </View>
  );
};

const SubjectList = ({ subjects, value, onPick, wide }) => {
  const c = usePalette();
  return (
    <ScrollView style={{ maxHeight: 208 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
      <View style={st.wrap}>
        {subjects.map((s) => {
          const on = String(value) === String(idOf(s));
          return (
            <Pressable
              key={idOf(s)}
              onPress={() => onPick(idOf(s))}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[
                st.subjectRow,
                { width: wide ? '49%' : '100%', backgroundColor: c.surface, borderColor: on ? c.accent : c.line },
              ]}
            >
              <View style={[st.dot, { backgroundColor: s.color || c.accent }]} />
              <T numberOfLines={1} style={[st.subjectText, { color: c.ink }]}>{s.name || s.code}</T>
              {on ? <Check size={16} color={c.accent} /> : null}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
};

/* ---------- main ---------- */
export default function GeneralAddClasses({
  open,
  onClose,
  setupId,
  setup,
  subjects = EMPTY,
  rules = EMPTY,
  onDone,
}) {
  const c = usePalette();
  const { width, height } = useWindowDimensions();
  const wide = width >= 600;

  const activeSubjects = subjects.filter((s) => !s.archivedAt && !s.isArchived);
  const byId = Object.fromEntries(activeSubjects.map((s) => [String(idOf(s)), s]));

  const subjOfRule = (r) => {
    if (!r) return null;
    const rid = refOf(r);
    const pop =
      (r.subjectId && typeof r.subjectId === 'object' ? r.subjectId : null) ||
      (r.subject && typeof r.subject === 'object' ? r.subject : null);
    return (rid ? byId[String(rid)] : null) || pop;
  };
  const nameOf = (k, r) => byId[String(k)]?.name || subjOfRule(r)?.name || r?.subjectName || '';
  const codeOf = (k, r) => {
    const s = byId[String(k)] || subjOfRule(r);
    return s?.code || shortName(s?.name || r?.subjectName || '');
  };
  const colorOf = (k, r) => byId[String(k)]?.color || subjOfRule(r)?.color || c.accent;

  const [pickerOpen, setPickerOpen] = useState(false);
  const [timesOpen, setTimesOpen] = useState(false);
  const [slots, setSlots] = useState(() => PRESETS[0].build());
  const [startAnchor, setStartAnchor] = useState('09:00');
  const [includeSun, setIncludeSun] = useState(false);
  const [customDur, setCustomDur] = useState('75');
  const [brush, setBrush] = useState(BLANK_BRUSH);
  const [erasing, setErasing] = useState(false);
  const [day, setDay] = useState(null);
  const [cells, setCells] = useState({});
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [rulesState, setRulesState] = useState(rules);
  const [selectedRule, setSelectedRule] = useState(null);
  const [ruleForm, setRuleForm] = useState({ subjectId: '', classType: 'lecture', room: '', professor: '' });
  const [ruleBusy, setRuleBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [discard, setDiscard] = useState(false);
  const loadedFor = useRef(null); // stops the default template overwriting saved slots

  const days = includeSun ? ALL_DAYS : BASE_DAYS;
  const busy = saving || ruleBusy;

  const clearMessages = () => {
    setError('');
    setStatusMsg('');
  };

  const rulesRef = useRef(rules);
  rulesRef.current = rules;

  useEffect(() => {
    setRulesState(rules);
    if (rules.some((r) => r.isActive !== false && Number(r.weekday) === 0)) setIncludeSun(true);
  }, [rules]);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    loadedFor.current = null;
    readStored(setupId).then((stored) => {
      if (!alive) return;
      const loaded = stored || PRESETS[0].build();
      loadedFor.current = setupId;
      setSlots(loaded);
      setStartAnchor(loaded[0]?.start || '09:00');
    });
    setTimesOpen(false);
    setPickerOpen(false);
    setCells({});
    setPast([]);
    setFuture([]);
    setRulesState(rulesRef.current);
    setSelectedRule(null);
    setConfirmDeleteId('');
    setErasing(false);
    clearMessages();
    setDiscard(false);
    setDay(null);
    return () => {
      alive = false;
    };
  }, [open, setupId]);

  useEffect(() => {
    if (!open) return;
    setBrush((b) => (b.subjectKey && byId[b.subjectKey] ? b : { ...BLANK_BRUSH, subjectKey: idOf(activeSubjects[0]) || '' }));
  }, [open, activeSubjects, byId]);

  useEffect(() => {
    if (!setupId || loadedFor.current !== setupId || !slots.length) return;
    AsyncStorage.setItem(storageKeyOf(setupId), JSON.stringify(slots)).catch(() => {});
  }, [setupId, slots]);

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

  /* ---------- time slots ---------- */
  const nextStart = slots.length ? slots[slots.length - 1].end : startAnchor;

  const shift = (list, from, delta) => {
    if (list.slice(from).some((b) => toMins(b.end) + delta > DAY_END)) return null;
    return list.map((b, i) =>
      i < from ? b : { ...b, start: fromMins(toMins(b.start) + delta), end: fromMins(toMins(b.end) + delta) }
    );
  };
  const applySlots = (next) => {
    if (!next) {
      setError('That would run past midnight. Use shorter or fewer slots.');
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
      setError('A slot must be between 15 minutes and 6 hours.');
      return false;
    }
    const s = slots[idx];
    if (toMins(s.start) + len > DAY_END) return applySlots(null);
    const moved = shift(slots, idx + 1, len - lengthOf(s));
    if (moved) moved[idx] = { ...s, end: fromMins(toMins(s.start) + len) };
    return applySlots(moved);
  };
  const setFirstStart = (value) => {
    if (slots.length) return applySlots(shift(slots, 0, toMins(value) - toMins(slots[0].start)));
    setStartAnchor(value);
    return true;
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

  const hiddenRules = useMemo(() => {
    const shown = new Set(
      Object.entries(existingBySlot)
        .filter(([k]) => days.includes(Number(k.split('-')[0])))
        .map(([, r]) => r)
    );
    return liveRules.filter((r) => !shown.has(r));
  }, [liveRules, existingBySlot, days]);

  const openRule = (rule) => {
    clearMessages();
    if (rule.origin === 'official') {
      setSelectedRule(null);
      setError('This is an official class and is locked.');
      return;
    }
    setSelectedRule(rule);
    setRuleForm({
      subjectId: String(refOf(rule) || ''),
      classType: rule.classType || 'lecture',
      room: rule.room || '',
      professor: rule.professor || '',
    });
    setConfirmDeleteId('');
  };

  const saveRuleEdit = async () => {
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
      const updated = res?.rule || { ...selectedRule, ...payload, subject: byId[payload.subjectId] || selectedRule.subject };
      setRulesState((prev) => prev.map((r) => (idOf(r) === idOf(selectedRule) ? updated : r)));
      setSelectedRule(null);
      setStatusMsg('Class updated.');
      onDone?.(0, 'Class updated.');
    } catch (err) {
      setError(errMsg(err, 'Could not update class.'));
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
      setConfirmDeleteId('');
      setStatusMsg('Class deleted.');
      onDone?.(0, 'Class deleted.');
    } catch (err) {
      setError(errMsg(err, 'Could not delete class.'));
    } finally {
      setRuleBusy(false);
    }
  };

  /* ---------- painting ---------- */
  const needSubject = () => {
    if (erasing || brush.subjectKey) return false;
    setError('Pick a subject first.');
    return true;
  };
  const actionFor = (key) => {
    const cur = cells[key];
    const same = cur && ['subjectKey', 'classType', 'room', 'professor'].every((f) => cur[f] === brush[f]);
    return erasing || same ? 'erase' : 'paint';
  };
  const applyTo = (keys, action) => {
    setCells((prev) => {
      const next = { ...prev };
      for (const k of keys) {
        if (action === 'erase') delete next[k];
        else next[k] = { ...brush };
      }
      return next;
    });
  };
  const tapCell = (d, s) => {
    if (busy) return;
    const key = `${d}-${s.id}`;
    const occupied = existingBySlot[key];
    if (occupied) {
      openRule(occupied);
      return;
    }
    if (!cells[key] && needSubject()) return;
    remember();
    setSelectedRule(null);
    applyTo([key], actionFor(key));
  };

  const freeKey = (d, s) => !s.isBreak && !existingBySlot[`${d}-${s.id}`];

  const fillRow = (s) => {
    if (busy || needSubject()) return;
    const keys = days.filter((d) => freeKey(d, s)).map((d) => `${d}-${s.id}`);
    if (!keys.length) return;
    const action = keys.every((k) => actionFor(k) === 'erase') ? 'erase' : 'paint';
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
        const saved = existingBySlot[`${fromDay}-${s.id}`];
        const src =
          cells[`${fromDay}-${s.id}`] ||
          (saved && byId[String(refOf(saved))]
            ? {
                subjectKey: String(refOf(saved)),
                classType: saved.classType || 'lecture',
                room: saved.room || '',
                professor: saved.professor || '',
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
        const cell = s.isBreak || existingBySlot[`${d}-${s.id}`] ? null : cells[`${d}-${s.id}`];
        if (!cell?.subjectKey) {
          if (cur) out.push(cur);
          cur = null;
          continue;
        }
        const same =
          cur &&
          cur.subjectId === cell.subjectKey &&
          cur.classType === cell.classType &&
          cur.room === cell.room.trim() &&
          cur.professor === cell.professor.trim() &&
          cur.endTime === s.start;
        if (same) {
          cur.endTime = s.end;
          cur._slotIds.push(s.id);
          cur.attendanceUnits = cur.classType === 'lab' ? 1 : cur._slotIds.length;
        } else {
          if (cur) out.push(cur);
          cur = {
            subjectId: cell.subjectKey,
            weekday: d,
            startTime: s.start,
            endTime: s.end,
            classType: cell.classType,
            attendanceUnits: 1,
            room: cell.room.trim(),
            professor: cell.professor.trim(),
            _slotIds: [s.id],
          };
        }
      }
      if (cur) out.push(cur);
    }
    return out;
  }, [days, slots, cells, existingBySlot]);

  const totalUnits = pendingRules.reduce((sum, r) => sum + r.attendanceUnits, 0);
  const plural = (n) => `${n} class${n === 1 ? '' : 'es'}`;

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
    const dates =
      setup?.startDate && setup?.endDate
        ? { effectiveStartDate: String(setup.startDate).slice(0, 10), effectiveEndDate: String(setup.endDate).slice(0, 10) }
        : {};

    for (const item of pendingRules) {
      const { _slotIds, ...rest } = item;
      const payload = { ...rest, ...dates, group: null };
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
        failed.push(`${dayName(item.weekday)} ${t12(item.startTime)}: ${errMsg(e, 'could not add')}`);
      }
    }

    setCells(left);
    setPast([]);
    setFuture([]);
    if (added.length) setRulesState((prev) => [...prev, ...added]);
    setSaving(false);
    if (added.length) onDone?.(added.length);
    if (failed.length) setError(`${added.length} added. ${failed.join(' | ')}. Press Save to retry.`);
    else if (added.length) setStatusMsg(`Added ${plural(added.length)}. Keep editing or tap Close.`);
  };

  /* ---------- rendering ---------- */
  const hasClassSlot = slots.some((s) => !s.isBreak);
  const current = byId[String(brush.subjectKey)];
  const cellHeight = wide ? 56 : 48;

  const renderCell = (d, s) => {
    const occupied = existingBySlot[`${d}-${s.id}`];
    const painted = occupied ? null : cells[`${d}-${s.id}`];
    const info = occupied || painted;
    const key = occupied ? refOf(occupied) : painted?.subjectKey;
    const color = info ? colorOf(key, occupied) : null;
    const type = info?.classType || 'lecture';
    const label = `${WEEKDAYS[d]} ${t12(s.start)} to ${t12(s.end)}: ${
      info
        ? `${nameOf(key, occupied) || 'Saved class'}, ${type}${info.room ? `, ${info.room}` : ''}, ${occupied ? 'saved' : 'not saved yet'}`
        : 'empty'
    }`;
    return (
      <Pressable
        key={d}
        testID={`cell-${d}-${s.start}`}
        onPress={() => tapCell(d, s)}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [
          st.cell,
          {
            height: cellHeight,
            backgroundColor: info ? tint(color, painted ? 30 : 12) : c.inset,
            borderColor: color || c.line,
            borderWidth: painted ? 2 : 1,
            borderStyle: occupied ? 'dashed' : 'solid',
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        {info ? (
          <>
            {(wide ? [codeOf(key, occupied)] : codeLines(codeOf(key, occupied))).map((line, n) => (
              <T key={n} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[st.code, { color: c.ink, fontSize: wide ? 12 : 10 }]}>
                {line}
              </T>
            ))}
            {type !== 'lecture' ? <T style={[st.type, { color: c.muted }]}>{type === 'lab' ? 'LAB' : 'TUT'}</T> : null}
            {occupied?.origin === 'official' ? <Lock size={9} color={c.muted} /> : null}
          </>
        ) : null}
      </Pressable>
    );
  };

  const footer = discard ? (
    <View style={st.footerRow}>
      <T style={[st.strong, { color: c.ink, flex: 1 }]}>Discard unsaved classes?</T>
      <Btn label="Keep" onPress={() => setDiscard(false)} />
      <Btn label="Discard" variant="danger" onPress={onClose} />
    </View>
  ) : (
    <View style={{ gap: 8 }}>
      {statusMsg ? <Alert type="success">{statusMsg}</Alert> : null}
      {error ? <Alert type="error">{error}</Alert> : null}
      <View style={st.footerRow}>
        <T style={[st.small, { color: c.muted, flex: 1 }]} accessibilityLiveRegion="polite">
          {pendingRules.length ? `${plural(pendingRules.length)} · ${totalUnits} unit${totalUnits === 1 ? '' : 's'}` : 'No changes yet'}
        </T>
        <Btn label="Close" onPress={requestClose} disabled={busy} />
        <Btn
          label={`Save${pendingRules.length ? ` (${pendingRules.length})` : ''}`}
          icon={Check}
          variant="primary"
          loading={saving}
          disabled={!pendingRules.length || ruleBusy}
          onPress={save}
        />
      </View>
    </View>
  );

  return (
    <Modal visible={!!open} animationType="slide" onRequestClose={requestClose}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={st.page}>
              <View style={[st.header, { borderBottomColor: c.line }]}>
                <T style={[st.title, { color: c.ink }]}>Timetable</T>
                <Btn icon={X} a11y="Close timetable" onPress={requestClose} disabled={saving} />
              </View>

              <ScrollView style={{ flex: 1 }} contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
                {/* Time slots */}
                <View style={[st.panel, { borderColor: c.line, backgroundColor: c.inset }]}>
                  <Pressable
                    onPress={() => setTimesOpen((v) => !v)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: timesOpen }}
                    style={st.panelHead}
                  >
                    <Clock size={16} color={c.accent} />
                    <T style={[st.strong, { color: c.ink, flex: 1 }]} numberOfLines={1}>
                      1. Time Slots ({slots.filter((s) => !s.isBreak).length} classes)
                    </T>
                    <ChevronDown size={16} color={c.muted} style={{ transform: [{ rotate: timesOpen ? '180deg' : '0deg' }] }} />
                  </Pressable>

                  {timesOpen ? (
                    <View style={st.panelBody}>
                      <View style={st.wrap}>
                        {PRESETS.map((p) => (
                          <Btn key={p.key} label={p.label} icon={Sparkles} onPress={() => replaceSlots(p.build())} />
                        ))}
                        <Btn
                          label="Include Sun"
                          icon={includeSun ? Check : undefined}
                          variant={includeSun ? 'primary' : 'soft'}
                          selected={includeSun}
                          onPress={() => {
                            setIncludeSun(!includeSun);
                            if (includeSun && day === 0) setDay(null);
                          }}
                        />
                      </View>
                      <View style={st.wrap}>
                        <T style={[st.small, { color: c.muted }]}>Start</T>
                        <TimeInput value={slots[0]?.start || startAnchor} onCommit={setFirstStart} />
                        {DURATION_CHIPS.map((d) => (
                          <Btn key={d.label} label={d.label} onPress={() => appendBlock(d.mins)} />
                        ))}
                        <Btn label="+Break (1h)" icon={Coffee} onPress={() => appendBlock(60, true)} />
                        <Input
                          value={customDur}
                          onChangeText={setCustomDur}
                          keyboardType="number-pad"
                          accessibilityLabel="Custom minutes"
                          style={{ width: 60 }}
                        />
                        <Btn label="+m" variant="primary" onPress={() => appendBlock(customDur)} />
                      </View>

                      {slots.length ? (
                        <View style={st.wrap}>
                          {slots.map((s, idx) => (
                            <View
                              key={s.id}
                              style={[st.slotPill, { borderColor: c.line, backgroundColor: c.surface, borderStyle: s.isBreak ? 'dashed' : 'solid' }]}
                            >
                              <T style={[st.small, { color: s.isBreak ? c.muted : c.ink }]}>
                                {t12(s.start)}–{t12(s.end)} ({s.isBreak ? 'Break' : fmtDur(lengthOf(s))})
                              </T>
                              {[
                                [Minus, 'Shorten 15 minutes', () => setLength(idx, lengthOf(s) - 15)],
                                [Plus, 'Extend 15 minutes', () => setLength(idx, lengthOf(s) + 15)],
                                [Trash2, 'Remove slot', () => removeBlock(idx)],
                              ].map(([Icon, name, fn]) => (
                                <Pressable key={name} onPress={fn} accessibilityRole="button" accessibilityLabel={name} hitSlop={4} style={st.iconHit}>
                                  <Icon size={14} color={c.muted} />
                                </Pressable>
                              ))}
                            </View>
                          ))}
                          <Btn label="Clear" icon={RotateCcw} onPress={() => replaceSlots([])} />
                        </View>
                      ) : null}
                      <T style={[st.small, { color: c.muted }]}>Next slot will start at {t12(nextStart)}.</T>
                    </View>
                  ) : null}
                </View>

                {/* Toolbar */}
                <View style={st.row}>
                  <Pressable
                    onPress={() => setPickerOpen((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel="Choose subject and class type"
                    style={[st.picker, { borderColor: c.line, backgroundColor: c.surface }]}
                  >
                    <View style={[st.dot, { backgroundColor: current?.color || c.accent }]} />
                    <T numberOfLines={1} style={[st.strong, { color: c.ink, flex: 1 }]}>
                      {erasing ? 'Eraser' : current ? (wide ? current.name : current.code || current.name) : 'Select subject'}
                    </T>
                    {!erasing && width >= 360 ? <T style={[st.small, { color: c.muted }]}>{cap(brush.classType)}</T> : null}
                    <ChevronDown size={16} color={c.muted} />
                  </Pressable>
                  <Btn icon={Eraser} a11y="Eraser" selected={erasing} variant={erasing ? 'primary' : 'soft'} onPress={() => setErasing((v) => !v)} />
                  <Btn icon={Undo2} a11y="Undo" onPress={undo} disabled={!past.length || busy} />
                  <Btn icon={Redo2} a11y="Redo" onPress={redo} disabled={!future.length || busy} />
                </View>

                {pickerOpen ? (
                  <View style={[st.panel, st.panelPad, { borderColor: c.line, backgroundColor: c.inset }]}>
                    <TypePicker
                      value={brush.classType}
                      onChange={(t) => {
                        setErasing(false);
                        setBrush((b) => ({ ...b, classType: t }));
                      }}
                    />
                    <View style={st.row}>
                      <Input value={brush.room} onChangeText={(v) => setBrush((b) => ({ ...b, room: v }))} placeholder="Room (optional)" style={{ flex: 1 }} />
                      <Input value={brush.professor} onChangeText={(v) => setBrush((b) => ({ ...b, professor: v }))} placeholder="Professor (optional)" style={{ flex: 1 }} />
                    </View>
                    <SubjectList
                      subjects={activeSubjects}
                      value={brush.subjectKey}
                      wide={wide}
                      onPick={(id) => {
                        setBrush((b) => ({ ...b, subjectKey: id }));
                        setErasing(false);
                        setPickerOpen(false);
                        setError('');
                      }}
                    />
                    {!activeSubjects.length ? <T style={[st.small, { color: c.muted }]}>Add subjects first in the Subjects tab.</T> : null}
                  </View>
                ) : null}

                {/* Week grid */}
                {!hasClassSlot ? (
                  <T style={[st.empty, { color: c.muted, borderColor: c.line }]}>No time slots. Add them under “Time Slots” above.</T>
                ) : (
                  <View style={{ gap: 4 }}>
                    <View style={st.gridRow}>
                      <View style={[st.timeCol, wide && st.timeColWide, { alignItems: 'center', justifyContent: 'center' }]}>
                        <T style={[st.type, { color: c.muted }]}>TIME</T>
                      </View>
                      {days.map((d) => (
                        <Pressable
                          key={d}
                          onPress={() => setDay(day === d ? null : d)}
                          accessibilityRole="button"
                          accessibilityLabel={`${WEEKDAYS[d]} options`}
                          style={[st.dayHead, day === d && { backgroundColor: c.accent }]}
                        >
                          <T numberOfLines={1} style={[st.dayText, { color: day === d ? '#FFFFFF' : c.ink }]}>{dayName(d)}</T>
                        </Pressable>
                      ))}
                    </View>

                    {day !== null && days.includes(day) ? (
                      <View style={[st.panel, st.panelPad, { borderColor: c.line, backgroundColor: c.inset }]}>
                        <T style={[st.small, { color: c.muted }]}>Copy into {WEEKDAYS[day]} from…</T>
                        <View style={st.wrap}>
                          {days.filter((d) => d !== day).map((d) => (
                            <Btn key={d} label={dayName(d)} a11y={`Copy from ${WEEKDAYS[d]}`} disabled={busy} onPress={() => copyDay(d, [day])} />
                          ))}
                        </View>
                        <View style={st.row}>
                          <Btn label="To all days" icon={Copy} disabled={busy} onPress={() => copyDay(day, days)} style={{ flex: 1 }} />
                          <Btn label="Clear" disabled={busy} onPress={() => clearDay(day)} style={{ flex: 1 }} />
                        </View>
                      </View>
                    ) : null}

                    {slots.map((s) =>
                      s.isBreak ? (
                        <T key={s.id} style={[st.breakText, { color: c.muted }]}>
                          BREAK {t12(s.start)}–{t12(s.end)}
                        </T>
                      ) : (
                        <View key={s.id} style={st.gridRow}>
                          <Pressable
                            onPress={() => fillRow(s)}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel={`Fill ${t12(s.start)} on all days`}
                            style={[st.timeCol, wide && st.timeColWide, st.timeBtn, { height: cellHeight, backgroundColor: c.inset }]}
                          >
                            <T numberOfLines={1} adjustsFontSizeToFit style={[st.timeStart, { color: c.ink }]}>{t12(s.start)}</T>
                            <T numberOfLines={1} adjustsFontSizeToFit style={[st.timeEnd, { color: c.muted }]}>{t12(s.end)}</T>
                          </Pressable>
                          {days.map((d) => renderCell(d, s))}
                        </View>
                      )
                    )}
                    <T style={[st.hint, { color: c.muted }]}>Tap a cell to add · tap a time to fill the row · tap a day to copy</T>
                  </View>
                )}

                {hiddenRules.length ? (
                  <View style={st.wrap}>
                    <T style={[st.small, { color: c.muted }]}>Outside grid:</T>
                    {hiddenRules.map((r) => (
                      <Btn key={idOf(r)} label={`${dayName(Number(r.weekday))} ${t12(r.startTime)} · ${codeOf(refOf(r), r)}`} onPress={() => openRule(r)} />
                    ))}
                  </View>
                ) : null}
              </ScrollView>

              {/* Saved class editor, pinned above the footer */}
              {selectedRule ? (
                <ScrollView
                  style={[st.editor, { borderColor: c.accent, backgroundColor: c.surface, maxHeight: height * 0.45 }]}
                  contentContainerStyle={st.panelPad}
                  keyboardShouldPersistTaps="handled"
                >
                  <View style={st.row}>
                    <T numberOfLines={1} style={[st.strong, { color: c.ink, flex: 1 }]}>
                      {dayName(Number(selectedRule.weekday))} {t12(selectedRule.startTime)}–{t12(selectedRule.endTime)} · saved
                    </T>
                    <Btn icon={X} a11y="Close editor" onPress={() => setSelectedRule(null)} />
                  </View>
                  <SubjectList
                    subjects={activeSubjects}
                    value={ruleForm.subjectId}
                    wide={wide}
                    onPick={(id) => setRuleForm((f) => ({ ...f, subjectId: String(id) }))}
                  />
                  <TypePicker value={ruleForm.classType} onChange={(t) => setRuleForm((f) => ({ ...f, classType: t }))} />
                  <View style={st.row}>
                    <Input value={ruleForm.room} onChangeText={(v) => setRuleForm((f) => ({ ...f, room: v }))} placeholder="Room" style={{ flex: 1 }} />
                    <Input value={ruleForm.professor} onChangeText={(v) => setRuleForm((f) => ({ ...f, professor: v }))} placeholder="Professor" style={{ flex: 1 }} />
                  </View>
                  <View style={[st.row, { justifyContent: 'flex-end' }]}>
                    <Btn
                      label={confirmDeleteId === idOf(selectedRule) ? 'Confirm delete' : 'Delete'}
                      variant="danger"
                      disabled={ruleBusy}
                      onPress={deleteExistingRule}
                    />
                    <Btn label="Update" variant="primary" loading={ruleBusy} onPress={saveRuleEdit} />
                  </View>
                </ScrollView>
              ) : null}

              <View style={[st.footer, { borderTopColor: c.line }]}>{footer}</View>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1 },
  title: { fontSize: 17, fontWeight: '800' },
  body: { padding: 12, gap: 12 },
  footer: { padding: 12, borderTopWidth: 1 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  panel: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  panelBody: { paddingHorizontal: 12, paddingBottom: 12, gap: 10 },
  panelPad: { padding: 10, gap: 8 },
  btn: { minHeight: 40, minWidth: 40, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  btnText: { fontSize: 12.5, fontWeight: '700' },
  input: { height: 40, minWidth: 0, borderWidth: 1, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 0, fontSize: 12.5 },
  picker: { flex: 1, height: 40, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  subjectRow: { minHeight: 40, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  subjectText: { flex: 1, fontSize: 12.5, fontWeight: '600' },
  dot: { width: 12, height: 12, borderRadius: 6 },
  strong: { fontSize: 13, fontWeight: '700' },
  small: { fontSize: 12, fontWeight: '600' },
  slotPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 10, paddingLeft: 9, paddingRight: 3 },
  iconHit: { width: 28, height: 34, alignItems: 'center', justifyContent: 'center' },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 10, padding: 20, textAlign: 'center', fontSize: 13 },
  gridRow: { flexDirection: 'row', gap: 3 },
  timeCol: { width: 48 },
  timeColWide: { width: 68 },
  timeBtn: { borderRadius: 7, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: 3, gap: 4 },
  timeStart: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  timeEnd: { fontSize: 10, fontWeight: '500', fontVariant: ['tabular-nums'] },
  dayHead: { flex: 1, height: 36, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 11.5, fontWeight: '700' },
  cell: { flex: 1, minWidth: 0, borderRadius: 7, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', paddingHorizontal: 1 },
  code: { fontWeight: '800', textAlign: 'center' },
  type: { fontSize: 9, fontWeight: '700' },
  breakText: { textAlign: 'center', fontSize: 10, fontWeight: '700', paddingVertical: 6 },
  hint: { textAlign: 'center', fontSize: 10.5, paddingTop: 4 },
});