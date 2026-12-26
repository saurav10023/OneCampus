import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Archive,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react-native';
import { officialSchedulesApi, errMsg, toDateInput } from '@/api/endpoints';
import { getCached, hydratePersistedValue, isSameSnapshot, setCached } from '@/lib/appCache';
import { WEEKDAYS } from '@/lib/dates';
import { isWithdrawn } from '@/lib/prompt';
import { Alert, Field, PageSpinner, fmtDate } from '@/components/Ui';
import { FormLabel, FormModal, shortOf, useNoteDialog } from '@/components/FormKit';
import { useThemeTokens } from '@/styles/darkTheme';
import { FadeIn, Tabs } from '@/components/Ux';
import BitAddOfficialClasses from '@/components/BitAddOfficialClasses';

const CLASS_TYPES = ['lecture', 'lab', 'tutorial'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

const idOf = (x) => x?._id || x?.id;
const keyOf = (s) => s.key || idOf(s);
const refOf = (r) => r.subjectKey?._id || r.subjectKey;

const blankShared = {
  subjectKey: '',
  entryType: 'weekly',
  group: '',
  professor: '',
  attendanceUnits: '1',
  note: '',
};
const blankSlot = {
  weekday: '1',
  date: '',
  startTime: '09:00',
  endTime: '10:00',
  classType: 'lecture',
  room: '',
};

const plusHour = (t) => {
  const [h, m] = (t || '09:00').split(':').map(Number);
  return h >= 23
    ? '23:59'
    : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const toMin = (t) => {
  const [h, m] = String(t || '0:0').split(':').map(Number);
  return h * 60 + (m || 0);
};
const durOf = (r) => Math.max(0, toMin(r.endTime) - toMin(r.startTime));
const fmtDur = (m) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);
const day3 = (d) => WEEKDAYS[d]?.slice(0, 3) || '';
const dateKey = (r) => String(r.effectiveStartDate || '').slice(0, 10);
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* ---------- glass helpers (same as Classes / Subjects) ---------- */

const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.10)';
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';

const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: dark ? (pressed ? colors.hover || '#141A28' : colors.cardSurface || '#0D1017') : pressed ? colors.inset : colors.surface,
  borderColor: dark ? LINE : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});

const alpha = (c, a, fallback) => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fallback;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

const tinted = (color, dark) => ({
  borderWidth: 1,
  backgroundColor: alpha(color, dark ? 0.14 : 0.08, '#F1F5F9'),
  borderColor: alpha(color, dark ? 0.36 : 0.24, 'rgba(15,23,42,0.08)'),
});

/* ---------- small building blocks ---------- */

const Pill = ({ tone = 'neutral', children }) => {
  const { colors, dark } = useThemeTokens();
  const status = { green: colors.okSolid, amber: colors.warnSolid, red: colors.badSolid, brand: colors.accent }[tone];
  const text = status && !(tone === 'brand' && dark) ? status : dark ? colors.ink : colors.body;
  const look = status ? tinted(status, dark) : dark ? surface(colors, true) : { backgroundColor: colors.inset };
  return (
    <View style={[styles.pill, look]}>
      <Text style={[styles.pillText, { color: text }]}>{children}</Text>
    </View>
  );
};

const IconBtn = ({ label, onPress, children }) => (
  <Pressable
    onPress={onPress}
    hitSlop={4}
    accessibilityRole="button"
    accessibilityLabel={label}
    style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.55 }]}
  >
    {children}
  </Pressable>
);

const Btn = ({ icon: Icon, label, onPress, disabled, primary, style }) => {
  const { colors, dark } = useThemeTokens();
  const fg = !primary ? colors.ink : dark ? ON_SOLID : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        primary
          ? { backgroundColor: dark ? SOLID : colors.accent, opacity: pressed ? 0.88 : 1 }
          : surface(colors, dark, pressed),
        disabled && { opacity: 0.5 },
        style,
      ]}
    >
      {Icon ? <Icon size={14} color={fg} /> : null}
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

const Notice = ({ icon: Icon, title, text }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <FadeIn>
      <View style={[styles.emptyBox, surface(colors, dark)]}>
        <View style={[styles.iconTile, { backgroundColor: dark ? 'rgba(255,255,255,0.08)' : alpha(colors.accent, 0.12, colors.brandBg) }]}>
          <Icon size={15} color={dark ? colors.ink : colors.accent} />
        </View>
        <Text style={[styles.itemName, { color: colors.ink }]}>{title}</Text>
        <Text style={[styles.meta, styles.center, { color: colors.muted }]}>{text}</Text>
      </View>
    </FadeIn>
  );
};

const Dot = ({ color }) => <View style={[styles.dot, { backgroundColor: color || '#6366F1' }]} />;

const Seg = ({ value, onChange, items }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[styles.segWrap, surface(colors, dark)]}>
      {items.map((it) => {
        const on = value === it.key;
        return (
          <Pressable
            key={it.key}
            onPress={() => onChange(it.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.segBtn, on && { backgroundColor: dark ? SOLID : colors.accent }]}
          >
            <Text style={[styles.btnText, { color: on ? (dark ? ON_SOLID : '#FFFFFF') : colors.body }]}>
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

/* ---------- class row ---------- */

const Row = ({ r, subj, lead, readOnly, isNow, onEdit, onToggle }) => {
  const { colors, dark } = useThemeTokens();
  const off = isWithdrawn(r);
  const meta = [
    fmtDur(durOf(r)),
    r.room,
    r.professor,
    r.attendanceUnits > 1 && `${r.attendanceUnits} units`,
  ]
    .filter(Boolean)
    .join(' · ');

  const look = isNow
    ? tinted(colors.accent, dark)
    : {
        borderWidth: HAIR,
        backgroundColor: dark ? 'rgba(255,255,255,0.045)' : colors.inset,
        borderColor: dark ? 'rgba(255,255,255,0.08)' : 'transparent',
      };

  return (
    <View style={[styles.ruleRow, look, off ? { opacity: 0.6 } : null]}>
      <View style={styles.ruleTime}>
        <Text style={[styles.ruleStart, { color: colors.ink }]}>{r.startTime}</Text>
        <Text style={[styles.ruleEnd, { color: colors.muted }]}>{r.endTime}</Text>
      </View>
      <View style={[styles.ruleSep, { backgroundColor: dark ? LINE : colors.line }]} />
      <View style={styles.flex1}>
        <View style={styles.ruleTitleRow}>
          {lead === 'subject' ? <Dot color={subj.color} /> : null}
          <Text style={[styles.ruleTitle, { color: colors.ink }]} numberOfLines={1}>
            {lead === 'subject' ? subj.name : WEEKDAYS[r.weekday]}
          </Text>
          {r.classType ? <Pill>{r.classType}</Pill> : null}
          {r.group ? <Pill tone="brand">{r.group}</Pill> : null}
          {isNow ? <Pill tone="green">Now</Pill> : null}
          {off ? <Pill tone="amber">Withdrawn</Pill> : null}
        </View>
        {meta ? (
          <Text style={[styles.meta, { color: colors.muted, marginTop: 1 }]} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      {!readOnly ? (
        <View style={styles.rowActions}>
          {!off ? (
            <IconBtn label="Edit class" onPress={() => onEdit(r)}>
              <Pencil size={15} color={colors.muted} />
            </IconBtn>
          ) : null}
          <IconBtn label={off ? 'Restore class' : 'Withdraw class'} onPress={() => onToggle(r)}>
            {off ? <RotateCcw size={15} color={colors.muted} /> : <Archive size={15} color={colors.badFg} />}
          </IconBtn>
        </View>
      ) : null}
    </View>
  );
};

/* ---------- group (day / subject / date) ---------- */

const Group = ({ title, dot, today, count, hours, badges, open, onToggle, children }) => {
  const { colors, dark } = useThemeTokens();
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View style={[styles.groupCard, surface(colors, dark)]}>
      {dot !== undefined ? <View style={[styles.edge, { backgroundColor: dot }]} /> : null}
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.groupTrigger, pressed && { opacity: 0.7 }]}
      >
        <View style={styles.flex1}>
          <View style={styles.groupTitleRow}>
            <Text style={[styles.groupTitle, { color: colors.ink }]} numberOfLines={1}>
              {title}
            </Text>
            {today ? <Pill tone="green">Today</Pill> : null}
            <Text style={[styles.meta, { color: colors.muted }]}>
              {count} · {hours > 0 ? fmtDur(hours) : '0m'}
            </Text>
          </View>
          {!open && badges?.length > 0 ? (
            <View style={styles.groupBadges}>
              {badges.slice(0, 6).map((x) => (
                <Pill key={x} tone="brand">
                  {x}
                </Pill>
              ))}
              {badges.length > 6 ? <Pill>+{badges.length - 6}</Pill> : null}
            </View>
          ) : null}
        </View>
        <Chevron size={16} color={colors.muted} />
      </Pressable>
      {open ? (
        <View style={[styles.groupBody, { borderTopColor: dark ? LINE : colors.line }]}>{children}</View>
      ) : null}
    </View>
  );
};

/* ---------- main ---------- */

const OfficialRules = ({ schedule, scheduleId: scheduleIdProp, readOnly, onChanged }) => {
  const { colors, dark } = useThemeTokens();
  const scheduleId = scheduleIdProp || idOf(schedule);
  const api = officialSchedulesApi.rules;
  const rulesKey = `crSchedule:${scheduleId}:rules`;
  const initSnap = (scheduleId ? getCached(rulesKey)?.value : null) || null;

  const [rules, setRules] = useState(() => initSnap?.rules || []);
  const [subjects, setSubjects] = useState(() => initSnap?.subjects || []);
  const hasSnapRef = useRef(Boolean(initSnap));
  hasSnapRef.current = Boolean(initSnap || rules.length || subjects.length);
  const [loading, setLoading] = useState(!initSnap);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [ask, noteDialog] = useNoteDialog();
  const [tab, setTab] = useState('week');
  const [view, setView] = useState('day');
  const [bitOpen, setBitOpen] = useState(false);
  const [showWithdrawn, setShowWithdrawn] = useState(false);
  const [openMap, setOpenMap] = useState({});

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blankShared);
  const [slots, setSlots] = useState([blankSlot]);
  const [initial, setInitial] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    if (!scheduleId) return;
    const canPersist = !readOnly;
    let cached = getCached(rulesKey)?.value;
    if (!cached && canPersist) cached = await hydratePersistedValue(rulesKey);
    if (cached) {
      if (cached.rules) setRules((prev) => (isSameSnapshot(prev, cached.rules) ? prev : cached.rules));
      if (cached.subjects) setSubjects((prev) => (isSameSnapshot(prev, cached.subjects) ? prev : cached.subjects));
      setLoading(false);
    }
    try {
      const [r, s] = await Promise.all([
        api.list(scheduleId),
        officialSchedulesApi.subjects.list(scheduleId),
      ]);
      const activeSubjects = s.filter((x) => !isWithdrawn(x));
      setRules((prev) => (isSameSnapshot(prev, r) ? prev : r));
      setSubjects((prev) => (isSameSnapshot(prev, activeSubjects) ? prev : activeSubjects));
      setCached(rulesKey, { rules: r, subjects: activeSubjects }, { persist: canPersist });
      setError('');
    } catch (e) {
      if (!cached && !hasSnapRef.current) setError(errMsg(e, 'Could not load classes'));
    } finally {
      setLoading(false);
    }
  }, [scheduleId, api, rulesKey, readOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const subjOf = useMemo(() => {
    const m = {};
    subjects.forEach((s) => {
      [keyOf(s), idOf(s)].forEach((k) => {
        m[k] = s;
      });
    });
    return (r) => {
      const base = m[refOf(r)] || {};
      const name = r.subjectName || r.subject?.name || base.name || 'Subject';
      const code = base.code || r.subject?.code || r.subjectCode;
      return {
        id: refOf(r),
        name,
        code,
        color: base.color || r.subject?.color,
        short: shortOf(name, code),
      };
    };
  }, [subjects]);

  const creating = editing === 'new';
  const isMakeup = form.entryType === 'makeup';
  const dirty = Boolean(editing) && JSON.stringify({ form, slots }) !== initial;

  const set = (k) => (v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined, form: undefined }));
  };

  const setSlot = (i, k) => (v) => {
    setSlots((a) =>
      a.map((x, j) => {
        if (j !== i) return x;
        const next = { ...x, [k]: v };
        if (k === 'startTime' && v && next.endTime <= v) next.endTime = plusHour(v);
        return next;
      })
    );
    setErrors((x) => ({
      ...x,
      [`${i}.${k}`]: undefined,
      [`${i}.endTime`]: k === 'startTime' ? undefined : x[`${i}.endTime`],
      form: undefined,
    }));
  };

  const open = (r, preset, slotPreset) => {
    let f = { ...blankShared, ...(preset || {}) };
    let s = [{ ...blankSlot, ...(slotPreset || {}) }];
    if (r) {
      f = {
        subjectKey: refOf(r) || '',
        entryType: r.entryType || 'weekly',
        group: r.group || '',
        professor: r.professor || '',
        attendanceUnits: String(r.attendanceUnits ?? 1),
        note: '',
      };
      s = [
        {
          weekday: String(r.weekday ?? 1),
          date: toDateInput(r.effectiveStartDate),
          startTime: r.startTime || '09:00',
          endTime: r.endTime || '10:00',
          classType: r.classType || 'lecture',
          room: r.room || '',
        },
      ];
    }
    setEditing(r || 'new');
    setForm(f);
    setSlots(s);
    setInitial(JSON.stringify({ form: f, slots: s }));
    setErrors({});
    setFormError('');
  };

  const addSlot = () =>
    setSlots((a) => {
      const last = a[a.length - 1] || blankSlot;
      const next = ORDER[(ORDER.indexOf(Number(last.weekday)) + 1) % ORDER.length];
      return [...a, { ...last, weekday: String(next), date: '' }];
    });

  const removeSlot = (i) => {
    setSlots((a) => a.filter((_, j) => j !== i));
    setErrors({});
  };

  const slotLabel = (s) => (isMakeup ? s.date || 'no date' : WEEKDAYS[Number(s.weekday)]);

  const validate = () => {
    const errs = {};
    if (!form.subjectKey) errs.subjectKey = 'Choose a subject.';
    const units = Number(form.attendanceUnits);
    if (!Number.isInteger(units) || units < 1 || units > 6) {
      errs.attendanceUnits = 'Use a whole number from 1 to 6.';
    }
    slots.forEach((s, i) => {
      if (!s.startTime) errs[`${i}.startTime`] = 'Required';
      if (!s.endTime) errs[`${i}.endTime`] = 'Required';
      else if (s.startTime && s.endTime <= s.startTime) {
        errs[`${i}.endTime`] = 'Must be after start';
      }
      if (isMakeup && !s.date) errs[`${i}.date`] = 'Pick a date';
    });
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i];
        const b = slots[j];
        const sameDay = isMakeup ? a.date && a.date === b.date : a.weekday === b.weekday;
        if (sameDay && a.startTime < b.endTime && b.startTime < a.endTime) {
          errs[`${j}.startTime`] = `Overlaps slot ${i + 1}`;
          errs.form = `Slots ${i + 1} and ${j + 1} overlap on ${slotLabel(a)}.`;
        }
      }
    }
    return errs;
  };

  const buildBody = (slot, { isEdit = false } = {}) => {
    const body = {
      subjectKey: form.subjectKey,
      startTime: slot.startTime,
      endTime: slot.endTime,
      classType: slot.classType,
      group: form.group || null,
      room: slot.room.trim(),
      professor: form.professor.trim(),
      attendanceUnits: Number(form.attendanceUnits) || 1,
    };
    if (!isEdit) body.entryType = form.entryType;
    if (form.note.trim()) body.note = form.note.trim();
    if (isMakeup) {
      body.effectiveStartDate = slot.date;
      body.effectiveEndDate = slot.date;
      body.weekday = new Date(`${slot.date}T00:00:00Z`).getUTCDay();
    } else {
      body.weekday = Number(slot.weekday);
    }
    return body;
  };

  const save = async () => {
    if (saving) return;
    const errs = validate();
    setErrors(errs);
    setFormError(errs.form || '');
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      if (!creating) {
        try {
          await api.update(scheduleId, idOf(editing), buildBody(slots[0], { isEdit: true }));
          setEditing(null);
          setNotice('Class updated.');
          await load();
          onChanged?.();
        } catch (err) {
          setFormError(errMsg(err, 'Could not save changes'));
        }
        return;
      }

      const failed = [];
      let created = 0;
      for (const slot of slots) {
        try {
          await api.create(scheduleId, buildBody(slot));
          created++;
        } catch (err) {
          failed.push({ slot, message: errMsg(err, 'failed') });
        }
      }
      if (created > 0) {
        await load();
        onChanged?.();
      }
      if (failed.length === 0) {
        setEditing(null);
        setNotice(created === 1 ? 'Class added.' : `${created} classes added.`);
      } else {
        setSlots(failed.map((f) => f.slot));
        setInitial('');
        setFormError(
          `${created} added, ${failed.length} failed. ` +
            failed
              .map((f) => `${slotLabel(f.slot)} ${f.slot.startTime}–${f.slot.endTime}: ${f.message}`)
              .join(' | ')
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const toggle = (r) => {
    const w = isWithdrawn(r);
    ask({
      title: w ? 'Restore class' : 'Withdraw class',
      message: w
        ? 'This class will appear again for joined students.'
        : 'Joined students will lose this class. You can restore it later.',
      confirmLabel: w ? 'Restore' : 'Withdraw',
      tone: w ? 'primary' : 'danger',
      run: async (note) => {
        if (w) await api.restore(scheduleId, idOf(r), note);
        else await api.withdraw(scheduleId, idOf(r), note);
        setNotice(w ? 'Class restored.' : 'Class withdrawn.');
        await load();
        onChanged?.();
      },
    });
  };

  /* ---------- derived data ---------- */

  const weeklyAll = useMemo(() => rules.filter((r) => r.entryType !== 'makeup'), [rules]);
  const makeupAll = useMemo(() => rules.filter((r) => r.entryType === 'makeup'), [rules]);
  const activeWeekly = useMemo(() => weeklyAll.filter((r) => !isWithdrawn(r)), [weeklyAll]);
  const activeMakeup = useMemo(() => makeupAll.filter((r) => !isWithdrawn(r)), [makeupAll]);

  const pool = tab === 'week' ? weeklyAll : makeupAll;
  const activePool = tab === 'week' ? activeWeekly : activeMakeup;
  const withdrawnCount = pool.length - activePool.length;
  const shown = showWithdrawn ? pool : activePool;
  const today = todayStr();

  const stats = useMemo(() => {
    const minutes = activeWeekly.reduce((n, r) => n + durOf(r), 0);
    const used = new Set(activeWeekly.map(refOf));
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const todays = activeWeekly
      .filter((r) => r.weekday === now.getDay())
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const current = todays.find((r) => toMin(r.startTime) <= nowMin && nowMin < toMin(r.endTime));
    const next = todays.find((r) => toMin(r.startTime) > nowMin);
    const upcoming = activeMakeup.filter((r) => dateKey(r) >= todayStr()).length;
    const missing = subjects.filter((s) => !used.has(keyOf(s)) && !used.has(idOf(s)));
    return { minutes, current, spot: current || next, upcoming, missing };
  }, [activeWeekly, activeMakeup, subjects]);

  const groups = useMemo(() => {
    const live = (r) => !isWithdrawn(r);
    if (tab === 'makeup') {
      const dates = [...new Set(shown.map(dateKey))].sort();
      return dates.map((d) => {
        const rows = shown
          .filter((r) => dateKey(r) === d)
          .sort((a, b) => a.startTime.localeCompare(b.startTime));
        return {
          key: d,
          title: fmtDate(d),
          today: d === today,
          rows,
          hours: rows.filter(live).reduce((n, r) => n + durOf(r), 0),
          badges: [...new Set(rows.filter(live).map((r) => subjOf(r).short))],
        };
      });
    }
    if (view === 'day') {
      return ORDER.filter((d) => shown.some((r) => r.weekday === d)).map((d) => {
        const rows = shown
          .filter((r) => r.weekday === d)
          .sort((a, b) => a.startTime.localeCompare(b.startTime));
        return {
          key: d,
          title: WEEKDAYS[d],
          today: d === new Date().getDay(),
          rows,
          hours: rows.filter(live).reduce((n, r) => n + durOf(r), 0),
          badges: [...new Set(rows.filter(live).map((r) => subjOf(r).short))],
        };
      });
    }
    const ids = [...new Set(shown.map(refOf))];
    return ids
      .map((id) => {
        const rows = shown
          .filter((r) => refOf(r) === id)
          .sort(
            (a, b) =>
              ORDER.indexOf(a.weekday) - ORDER.indexOf(b.weekday) ||
              a.startTime.localeCompare(b.startTime)
          );
        const s = subjOf(rows[0]);
        const days = [...new Set(rows.filter(live).map((r) => r.weekday))].sort(
          (a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)
        );
        return {
          key: id,
          title: s.name,
          dot: s.color || '#6366F1',
          rows,
          hours: rows.filter(live).reduce((n, r) => n + durOf(r), 0),
          badges: days.map(day3),
        };
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [shown, tab, view, subjOf, today]);

  const mode = tab === 'makeup' ? 'makeup' : view;
  const defaultKey =
    tab === 'makeup'
      ? (groups.find((g) => g.key >= today) || groups[0])?.key
      : view === 'day'
      ? (groups.find((g) => g.today) || groups[0])?.key
      : groups[0]?.key;
  const isOpen = (k) => {
    const v = openMap[`${mode}:${k}`];
    return v === undefined ? k === defaultKey : v;
  };
  const toggleGroup = (k) => setOpenMap((m) => ({ ...m, [`${mode}:${k}`]: !isOpen(k) }));
  const allOpen = groups.length > 0 && groups.every((g) => isOpen(g.key));
  const setAll = (v) =>
    setOpenMap((m) => ({
      ...m,
      ...Object.fromEntries(groups.map((g) => [`${mode}:${g.key}`, v])),
    }));

  if (loading) return <PageSpinner />;

  const noSubjects = subjects.length === 0;
  const spot = stats.spot;
  const accentInk = dark ? colors.ink : colors.accent;

  const addGroupPreset = (g) => {
    if (tab === 'makeup') return [{ entryType: 'makeup' }, { date: g.key }];
    if (view === 'subject') return [{ subjectKey: String(g.key) }];
    return [undefined, { weekday: String(g.key) }];
  };

  return (
    <View style={styles.page}>
      {error ? <Alert type="error">{error}</Alert> : null}

      {notice ? (
        <Alert type="success">
          <View style={styles.noticeRow}>
            <Text style={{ color: colors.okFg, fontSize: 12.5, flex: 1 }}>{notice}</Text>
            <Pressable hitSlop={8} onPress={() => setNotice('')}>
              <Text style={[styles.noticeDismiss, { color: colors.okFg }]}>Dismiss</Text>
            </Pressable>
          </View>
        </Alert>
      ) : null}

      {noSubjects && !readOnly ? (
        <Alert type="warning">Add a subject first. Classes are attached to subjects.</Alert>
      ) : null}

      <View style={styles.stackTight}>
        <Tabs
          size="sm"
          value={tab}
          onChange={setTab}
          items={[
            { key: 'week', label: 'Weekly' },
            { key: 'makeup', label: 'Makeup' },
          ]}
        />
        {rules.length > 0 ? (
          <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={2}>
            {activeWeekly.length} a week · {fmtDur(stats.minutes)} · {stats.upcoming} upcoming makeup
            {spot ? ` · ${stats.current ? 'Now' : 'Next'}: ${subjOf(spot).name}, ${spot.startTime}` : ''}
          </Text>
        ) : null}
      </View>

      {stats.missing.length > 0 && activeWeekly.length > 0 && !readOnly ? (
        <Alert type="info">
          No weekly class yet for {stats.missing.slice(0, 3).map((s) => s.name).join(', ')}
          {stats.missing.length > 3 ? ` and ${stats.missing.length - 3} more` : ''}.
        </Alert>
      ) : null}

      {!readOnly && tab === 'week' ? (
        <View style={styles.formatGrid}>
          <Pressable
            disabled={noSubjects}
            onPress={() => setBitOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="BIT Format (Recommended)"
            accessibilityState={{ disabled: noSubjects }}
            style={({ pressed }) => [
              styles.formatCard,
              tinted(colors.accent, dark),
              pressed && { opacity: 0.8 },
              noSubjects && { opacity: 0.48 },
            ]}
          >
            <View style={styles.formatTop}>
              <Text style={[styles.itemName, { color: colors.ink }]} numberOfLines={1}>
                BIT Format
              </Text>
              <Pill tone="green">Best</Pill>
            </View>
            <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={1}>
              Quick period grid
            </Text>
          </Pressable>

          <Pressable
            disabled={noSubjects}
            onPress={() => open(null)}
            accessibilityRole="button"
            accessibilityLabel="Custom"
            accessibilityState={{ disabled: noSubjects }}
            style={({ pressed }) => [
              styles.formatCard,
              surface(colors, dark, pressed),
              noSubjects && { opacity: 0.48 },
            ]}
          >
            <View style={styles.formatTop}>
              <Clock size={13} color={accentInk} />
              <Text style={[styles.itemName, { color: colors.ink }]} numberOfLines={1}>
                Custom
              </Text>
            </View>
            <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={1}>
              Pick day & time
            </Text>
          </Pressable>
        </View>
      ) : null}

      {!readOnly && tab === 'makeup' ? (
        <View style={styles.extraBtns}>
          <Btn
            primary
            icon={CalendarPlus}
            label="Add makeup class"
            onPress={() => open(null, { entryType: 'makeup' })}
            disabled={noSubjects}
            style={styles.flex1}
          />
        </View>
      ) : null}

      {rules.length === 0 ? (
        <Notice
          icon={CalendarPlus}
          title="No classes yet"
          text="Add the weekly timetable and any one-day makeup classes. You can add several days for one subject in one go."
        />
      ) : (
        <>
          <View style={styles.controlsRow}>
            {tab === 'week' ? (
              <Seg
                value={view}
                onChange={setView}
                items={[
                  { key: 'day', label: 'By day' },
                  { key: 'subject', label: 'By subject' },
                ]}
              />
            ) : (
              <View />
            )}
            <View style={styles.ctrlLinks}>
              {withdrawnCount > 0 ? (
                <Pressable onPress={() => setShowWithdrawn((v) => !v)} style={styles.ctrlBtn} hitSlop={6}>
                  {showWithdrawn ? (
                    <EyeOff size={14} color={colors.muted} />
                  ) : (
                    <Eye size={14} color={colors.muted} />
                  )}
                  <Text style={[styles.ctrlBtnText, { color: colors.muted }]}>
                    Withdrawn ({withdrawnCount})
                  </Text>
                </Pressable>
              ) : null}
              {groups.length > 1 ? (
                <Pressable onPress={() => setAll(!allOpen)} style={styles.ctrlBtn} hitSlop={6}>
                  <Text style={[styles.ctrlBtnText, { color: accentInk }]}>
                    {allOpen ? 'Collapse' : 'Expand'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          {groups.length === 0 ? (
            <Notice
              icon={pool.length === 0 ? CalendarPlus : Archive}
              title={pool.length === 0 ? (tab === 'week' ? 'No weekly classes' : 'No makeup classes') : 'Nothing to show'}
              text={
                pool.length === 0
                  ? tab === 'week'
                    ? 'Add a weekly class to build the timetable.'
                    : 'Add a one-day makeup class for a specific date.'
                  : 'All classes here are withdrawn. Show withdrawn classes to restore them.'
              }
            />
          ) : (
            <View style={styles.stack}>
              {groups.map((g, i) => {
                const [fp, sp] = addGroupPreset(g);
                return (
                  <FadeIn key={`${mode}-${g.key}`} delay={Math.min(i, 6) * 40}>
                    <Group
                      title={g.title}
                      dot={g.dot}
                      today={g.today}
                      count={g.rows.length}
                      hours={g.hours}
                      badges={g.badges}
                      open={isOpen(g.key)}
                      onToggle={() => toggleGroup(g.key)}
                    >
                      {g.rows.map((r) => (
                        <Row
                          key={idOf(r)}
                          r={r}
                          subj={subjOf(r)}
                          lead={mode === 'subject' ? 'day' : 'subject'}
                          readOnly={readOnly}
                          isNow={Boolean(stats.current) && idOf(stats.current) === idOf(r)}
                          onEdit={open}
                          onToggle={toggle}
                        />
                      ))}
                      {!readOnly ? (
                        <Pressable
                          onPress={() => open(null, fp, sp)}
                          disabled={noSubjects}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            styles.dashedAddBtn,
                            {
                              borderColor: dark ? 'rgba(255,255,255,0.18)' : colors.lineStrong,
                              opacity: pressed ? 0.7 : 1,
                            },
                          ]}
                        >
                          <Plus size={14} color={accentInk} />
                          <Text style={[styles.btnText, { color: accentInk }]}>
                            {tab === 'makeup' ? 'Add makeup class' : 'Add class'}
                          </Text>
                        </Pressable>
                      ) : null}
                    </Group>
                  </FadeIn>
                );
              })}
            </View>
          )}
        </>
      )}

      {/* ---------- add / edit class ---------- */}
      <FormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={creating ? 'Add class' : 'Edit class'}
        onSubmit={save}
        submitLabel={
          creating ? (slots.length > 1 ? `Add ${slots.length} classes` : 'Add class') : 'Save changes'
        }
        saving={saving}
        dirty={dirty}
        error={formError}
      >
        <Field
          as="select"
          label="Subject"
          value={form.subjectKey}
          onChangeText={set('subjectKey')}
          error={errors.subjectKey}
        >
          <option value="">Choose a subject…</option>
          {subjects.map((s) => (
            <option key={idOf(s)} value={keyOf(s)}>
              {s.name}
              {s.code ? ` (${s.code})` : ''}
            </option>
          ))}
        </Field>

        <View style={styles.row2}>
          <View style={styles.flex1}>
            <Field
              as="select"
              label="Kind"
              value={form.entryType}
              onChangeText={set('entryType')}
              disabled={!creating}
              hint={!creating ? 'To change this, withdraw the class and add a new one.' : undefined}
            >
              <option value="weekly">Weekly class</option>
              <option value="makeup">Makeup class (one day)</option>
            </Field>
          </View>
          <View style={styles.flex1}>
            <Field
              label="Attendance units"
              type="number"
              value={form.attendanceUnits}
              onChangeText={set('attendanceUnits')}
              error={errors.attendanceUnits}
              hint="Use 2 for a double lab."
            />
          </View>
        </View>

        <View style={styles.row2}>
          <View style={styles.flex1}>
            <Field
              as="select"
              label="Group (optional)"
              value={form.group}
              onChangeText={set('group')}
              hint="Leave on “Whole section” for everyone."
            >
              <option value="">Whole section</option>
              {(schedule?.groups || []).map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label || g.key}
                </option>
              ))}
            </Field>
          </View>
          <View style={styles.flex1}>
            <Field
              label="Professor (optional)"
              value={form.professor}
              onChangeText={set('professor')}
              placeholder="Dr. Sharma"
            />
          </View>
        </View>

        <View>
          <FormLabel
            right={
              creating ? (
                <Pressable onPress={addSlot} style={styles.addSlotBtn} hitSlop={6}>
                  <Plus size={14} color={accentInk} />
                  <Text style={[styles.btnText, { color: accentInk }]}>Add another slot</Text>
                </Pressable>
              ) : null
            }
          >
            {creating ? `Time slots (${slots.length})` : 'Time slot'}
          </FormLabel>

          <View style={styles.slotStack}>
            {slots.map((s, i) => (
              <View key={i} style={[styles.slotBox, surface(colors, dark)]}>
                <View style={styles.slotHdr}>
                  <Text style={[styles.itemName, { color: colors.ink }]}>
                    {creating && slots.length > 1
                      ? `Slot ${i + 1}`
                      : isMakeup
                      ? 'Makeup class'
                      : 'Weekly class'}
                  </Text>
                  {creating && slots.length > 1 ? (
                    <Pressable
                      onPress={() => removeSlot(i)}
                      style={styles.removeSlotBtn}
                      hitSlop={6}
                      accessibilityLabel="Remove slot"
                    >
                      <X size={15} color={colors.badFg} />
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.slotStack}>
                  {isMakeup ? (
                    <Field
                      label="Date"
                      type="date"
                      value={s.date}
                      onChangeText={setSlot(i, 'date')}
                      error={errors[`${i}.date`]}
                    />
                  ) : (
                    <Field
                      as="select"
                      label="Day"
                      value={s.weekday}
                      onChangeText={setSlot(i, 'weekday')}
                    >
                      {ORDER.map((d) => (
                        <option key={d} value={String(d)}>
                          {WEEKDAYS[d]}
                        </option>
                      ))}
                    </Field>
                  )}

                  <View style={styles.row2}>
                    <View style={styles.flex1}>
                      <Field
                        label="Start"
                        type="time"
                        value={s.startTime}
                        onChangeText={setSlot(i, 'startTime')}
                        error={errors[`${i}.startTime`]}
                      />
                    </View>
                    <View style={styles.flex1}>
                      <Field
                        label="End"
                        type="time"
                        value={s.endTime}
                        onChangeText={setSlot(i, 'endTime')}
                        error={errors[`${i}.endTime`]}
                      />
                    </View>
                  </View>

                  <View style={styles.row2}>
                    <View style={styles.flex1}>
                      <Field
                        as="select"
                        label="Type"
                        value={s.classType}
                        onChangeText={setSlot(i, 'classType')}
                      >
                        {CLASS_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </Field>
                    </View>
                    <View style={styles.flex1}>
                      <Field
                        label="Room (optional)"
                        value={s.room}
                        onChangeText={setSlot(i, 'room')}
                        placeholder="LH-201"
                      />
                    </View>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </View>

        <Field label="Note for the history (optional)" value={form.note} onChangeText={set('note')} />
      </FormModal>

      <BitAddOfficialClasses
        open={bitOpen}
        onClose={() => setBitOpen(false)}
        scheduleId={scheduleId}
        schedule={schedule}
        subjects={subjects}
        rules={activeWeekly}
        onDone={(n) => {
          setNotice(`${n} class${n === 1 ? '' : 'es'} added.`);
          load();
          onChanged?.();
        }}
      />

      {noteDialog}
    </View>
  );
};

const styles = StyleSheet.create({
  page: { gap: 10 },
  stack: { gap: 6 },
  stackTight: { gap: 5 },
  slotStack: { gap: 8 },
  flex1: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },

  noticeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  noticeDismiss: { fontSize: 12, textDecorationLine: 'underline' },

  itemName: { fontSize: 13, lineHeight: 17, fontWeight: '700' },
  meta: { fontSize: 11, lineHeight: 15 },

  pill: { flexDirection: 'row', alignItems: 'center', minHeight: 18, paddingHorizontal: 7, borderRadius: 999 },
  pillText: { fontSize: 10.5, fontWeight: '700' },

  btn: { minHeight: 34, borderRadius: 12, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  btnText: { fontSize: 12, fontWeight: '700' },
  iconBtn: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },

  iconTile: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  emptyBox: { borderRadius: 22, padding: 16, alignItems: 'center', gap: 4 },

  dot: { width: 8, height: 8, borderRadius: 999 },
  edge: { position: 'absolute', left: 0, top: 9, bottom: 9, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },

  segWrap: { flexDirection: 'row', borderRadius: 13, padding: 3, gap: 3 },
  segBtn: { height: 28, paddingHorizontal: 11, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  controlsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  ctrlLinks: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ctrlBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  ctrlBtnText: { fontSize: 12, fontWeight: '700' },

  extraBtns: { flexDirection: 'row', gap: 6 },
  formatGrid: { flexDirection: 'row', gap: 6 },
  formatCard: { flex: 1, minWidth: 0, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 8, gap: 1, justifyContent: 'center' },
  formatTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  groupCard: { borderRadius: 20, overflow: 'hidden' },
  groupTrigger: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 13, paddingRight: 10, paddingVertical: 9 },
  groupTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  groupTitle: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  groupBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 5 },
  groupBody: { borderTopWidth: HAIR, padding: 7, gap: 5 },

  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingLeft: 8, paddingRight: 4, paddingVertical: 7 },
  ruleTime: { width: 40, alignItems: 'center' },
  ruleStart: { fontSize: 12.5, fontWeight: '800' },
  ruleEnd: { fontSize: 10.5 },
  ruleSep: { width: HAIR, alignSelf: 'stretch' },
  ruleTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  ruleTitle: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
  rowActions: { flexDirection: 'row', alignItems: 'center' },

  dashedAddBtn: { height: 32, borderRadius: 11, borderWidth: 1, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },

  row2: { flexDirection: 'row', gap: 8 },
  addSlotBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  slotBox: { borderRadius: 12, padding: 10 },
  slotHdr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  removeSlotBtn: { padding: 4 },
});

export default OfficialRules;