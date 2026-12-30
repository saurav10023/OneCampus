import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Archive,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Scale,
  Trash2,
  X,
} from 'lucide-react-native';
import { rulesApi, subjectsApi, extraApi, errMsg } from '@/api/endpoints';
import { getCached, hydratePersistedValue, isSameSnapshot, setCached } from '@/lib/appCache';
import { isNetworkOfflineError, useNetworkOffline, useOnReconnect } from '@/lib/offlineQueue';
import { AuthContext } from '@/context/AuthContext';
import { useSearchParams } from '@/lib/router';
import { WEEKDAYS } from '@/lib/dates';
import { Alert, Field, PageSpinner } from '@/components/Ui';
import OfflineEmptyCard from '@/components/OfflineEmptyCard';
import { FormLabel, FormModal, shortOf, useNoteDialog } from '@/components/FormKit';
import { useThemeTokens } from '@/styles/darkTheme';
import { FadeIn, Tabs } from '@/components/Ux';
import BitAddClasses from '@/components/BitAddClasses';
import GeneralAddClasses from '@/components/GeneralAddClasses';

const CLASS_TYPES = ['lecture', 'lab', 'tutorial'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

const idOf = (x) => x?._id || x?.id;
const refId = (x) => (x && typeof x === 'object' ? idOf(x) : x);

const blankShared = { subjectId: '', professor: '', attendanceUnits: '1' };
const blankSlot = {
  weekday: '1',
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

const toInt = (v) => (v === '' || v == null ? NaN : Number(v));
const validCount = (v) => Number.isInteger(toInt(v)) && toInt(v) >= 0;

const toMin = (t) => {
  const [h, m] = String(t || '0:0').split(':').map(Number);
  return h * 60 + (m || 0);
};
const durOf = (r) => Math.max(0, toMin(r.endTime) - toMin(r.startTime));
const fmtDur = (m) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);
const day3 = (d) => WEEKDAYS[d]?.slice(0, 3) || '';

/* ---------- glass helpers (same as Subjects) ---------- */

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

const Row = ({ r, subj, lead, readOnly, isNow, onEdit, onToggle, onDelete }) => {
  const { colors, dark } = useThemeTokens();
  const off = r.isActive === false;
  const meta = [fmtDur(durOf(r)), r.room, r.professor, r.attendanceUnits > 1 && `${r.attendanceUnits} units`]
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
          {isNow ? <Pill tone="green">Now</Pill> : null}
          {r.origin === 'official' ? <Pill tone="brand">Official</Pill> : null}
          {off ? <Pill tone="amber">Archived</Pill> : null}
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
          <IconBtn label={off ? 'Restore class' : 'Archive class'} onPress={() => onToggle(r)}>
            {off ? <RotateCcw size={15} color={colors.muted} /> : <Archive size={15} color={colors.muted} />}
          </IconBtn>
          <IconBtn label="Delete class" onPress={() => onDelete(r)}>
            <Trash2 size={15} color={colors.badFg} />
          </IconBtn>
        </View>
      ) : null}
    </View>
  );
};

/* ---------- group (day / subject) ---------- */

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

/* ---------- extra classes card ---------- */

const ExtraCard = ({ a, subj, readOnly, onEdit, onRemove }) => {
  const { colors, dark } = useThemeTokens();
  const total = a.totalCount ?? (a.attendedCount || 0) + (a.missedCount || 0);
  const pct = total > 0 ? Math.round(((a.attendedCount || 0) / total) * 100) : null;
  return (
    <View style={[styles.extraCard, surface(colors, dark)]}>
      <View style={[styles.edge, { backgroundColor: subj.color || colors.accent }]} />
      <View style={styles.extraTop}>
        <View style={styles.flex1}>
          <Text style={[styles.itemName, { color: colors.ink }]} numberOfLines={1}>
            {subj.name}
          </Text>
          <Text style={[styles.meta, { color: colors.muted }]}>
            {a.attendedCount ?? 0} attended · {a.missedCount ?? 0} missed · {total} total
          </Text>
        </View>
        {pct != null ? <Text style={[styles.extraPct, { color: colors.ink }]}>{pct}%</Text> : null}
        {!readOnly ? (
          <View style={styles.rowActions}>
            <IconBtn label="Edit extra classes" onPress={() => onEdit(a)}>
              <Pencil size={15} color={colors.muted} />
            </IconBtn>
            <IconBtn label="Remove extra classes" onPress={() => onRemove(a)}>
              <Trash2 size={15} color={colors.badFg} />
            </IconBtn>
          </View>
        ) : null}
      </View>
      {pct != null ? (
        <View style={[styles.extraTrack, { backgroundColor: dark ? 'rgba(255,255,255,0.1)' : colors.line }]}>
          <View
            style={[
              styles.extraFill,
              { backgroundColor: subj.color || (dark ? SOLID : colors.accent), width: `${pct}%` },
            ]}
          />
        </View>
      ) : null}
      {a.note ? (
        <Text style={[styles.meta, { color: colors.muted, marginTop: 6 }]} numberOfLines={2}>
          {a.note}
        </Text>
      ) : null}
    </View>
  );
};

/* ---------- tab ---------- */

const ClassesTab = ({ setupId, setup, readOnly }) => {
  const user = useContext(AuthContext)?.user;
  const isGeneral = user?.campusMode === 'general';
  const [searchParams, setSearchParams] = useSearchParams();
  const { colors, dark } = useThemeTokens();
  const clsKey = `setup:${setupId}:classes`;
  const initCls = (setupId ? getCached(clsKey)?.value : null) || null;
  const [rules, setRules] = useState(() => initCls?.rules || []);
  const [subjects, setSubjects] = useState(() => initCls?.subjects || []);
  const [extras, setExtras] = useState(() => initCls?.extras || []);
  const hasDataRef = useRef(Boolean(initCls));
  hasDataRef.current = Boolean(rules.length || subjects.length || extras.length || initCls);
  const [loading, setLoading] = useState(!initCls);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [ask, noteDialog] = useNoteDialog();
  const [view, setView] = useState('day');
  const [tab, setTab] = useState('week');
  const [bitOpen, setBitOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [openMap, setOpenMap] = useState({});

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blankShared);
  const [slots, setSlots] = useState([blankSlot]);
  const [initial, setInitial] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [overlapOk, setOverlapOk] = useState(false);

  const [extraEdit, setExtraEdit] = useState(null);
  const [xf, setXf] = useState({ subjectId: '', attendedCount: '0', missedCount: '0', note: '' });
  const [xInitial, setXInitial] = useState('');
  const [xErrors, setXErrors] = useState({});
  const [xSaving, setXSaving] = useState(false);
  const [xError, setXError] = useState('');

  const [matchOpen, setMatchOpen] = useState(false);
  const [mf, setMf] = useState({ subjectId: '', collegeAttended: '', collegeHeld: '', note: '' });
  const [mErrors, setMErrors] = useState({});
  const [mSaving, setMSaving] = useState(false);
  const [mError, setMError] = useState('');
  const [undo, setUndo] = useState(null);
  const netOffline = useNetworkOffline();
  const [offlineUncached, setOfflineUncached] = useState(false);

  const load = useCallback(async () => {
    const canPersist = !readOnly;
    let cached = getCached(clsKey)?.value;
    if (!cached && canPersist) cached = await hydratePersistedValue(clsKey);
    if (cached) {
      if (cached.rules) setRules((prev) => (isSameSnapshot(prev, cached.rules) ? prev : cached.rules));
      if (cached.subjects) setSubjects((prev) => (isSameSnapshot(prev, cached.subjects) ? prev : cached.subjects));
      if (cached.extras) setExtras((prev) => (isSameSnapshot(prev, cached.extras) ? prev : cached.extras));
      setLoading(false);
    }
    try {
      const [r, s, x] = await Promise.all([
        rulesApi.list(setupId),
        subjectsApi.list(setupId, { limit: 100, sort: 'name' }),
        extraApi.list(setupId).catch(() => ({ adjustments: [] })),
      ]);
      const activeSubjects = (s?.subjects || []).filter((item) => item.isActive !== false);
      const nextExtras = x?.adjustments || [];
      const isUncached = Boolean((r?._offlineUncached || s?.uncached) && !r.length && !activeSubjects.length && !cached && !hasDataRef.current);
      setOfflineUncached(isUncached);
      setRules((prev) => (isSameSnapshot(prev, r) ? prev : r));
      setSubjects((prev) => (isSameSnapshot(prev, activeSubjects) ? prev : activeSubjects));
      setExtras((prev) => (isSameSnapshot(prev, nextExtras) ? prev : nextExtras));
      if (!r?._offlineUncached && !s?.uncached) {
        setCached(clsKey, { rules: r, subjects: activeSubjects, extras: nextExtras }, { persist: canPersist });
      }
      setError('');
    } catch (e) {
      if (!cached && !hasDataRef.current) {
        if (isNetworkOfflineError(e)) setOfflineUncached(true);
        else setError(errMsg(e, 'Could not load classes'));
      }
    } finally {
      setLoading(false);
    }
  }, [setupId, clsKey, readOnly]);

  useEffect(() => {
    load();
  }, [load]);

  useOnReconnect(load);

  useEffect(() => {
    if (searchParams.get('showArchived') === '1') setShowArchived(true);
  }, [searchParams]);

  useEffect(() => {
    if (loading || readOnly || !subjects.length) return;
    const action = searchParams.get('action');
    if (action === 'add') {
      setEditing('new');
      setForm({ ...blankShared });
      setSlots([blankSlot]);
      setInitial(JSON.stringify({ form: { ...blankShared }, slots: [blankSlot] }));
      setErrors({});
      setFormError('');
      setOverlapOk(false);
    } else if (action === 'grid') {
      if (isGeneral) setCustomOpen(true);
      else setBitOpen(true);
    } else if (action === 'match') {
      setMf({ subjectId: '', collegeAttended: '', collegeHeld: '', note: '' });
      setMErrors({});
      setMError('');
      setMatchOpen(true);
    } else if (action === 'extra') {
      const f = { subjectId: '', attendedCount: '0', missedCount: '0', note: '' };
      setExtraEdit('new');
      setXf(f);
      setXInitial(JSON.stringify(f));
      setXErrors({});
      setXError('');
    } else {
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.delete('action');
    setSearchParams(next, { replace: true });
  }, [loading, readOnly, isGeneral, subjects.length, searchParams, setSearchParams]);

  const subjOf = useMemo(() => {
    const m = {};
    subjects.forEach((s) => {
      m[idOf(s)] = s;
    });
    return (ref) => {
      const base = m[refId(ref)] || {};
      const pop = ref && typeof ref === 'object' ? ref : {};
      return {
        id: refId(ref),
        name: base.name || pop.name || 'Subject',
        code: base.code || pop.code,
        color: base.color || pop.color,
      };
    };
  }, [subjects]);

  const creating = editing === 'new';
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
    setOverlapOk(false);
    setErrors((x) => ({
      ...x,
      [`${i}.${k}`]: undefined,
      [`${i}.endTime`]: k === 'startTime' ? undefined : x[`${i}.endTime`],
      form: undefined,
    }));
  };

  const openRule = (r, preset) => {
    let f = { ...blankShared, ...(preset || {}) };
    let s = [blankSlot];
    if (r) {
      f = {
        subjectId: refId(r.subjectId) || '',
        professor: r.professor || '',
        attendanceUnits: String(r.attendanceUnits ?? 1),
      };
      s = [
        {
          weekday: String(r.weekday ?? 1),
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
    setOverlapOk(false);
  };

  const addSlot = () =>
    setSlots((a) => {
      const last = a[a.length - 1] || blankSlot;
      const next = ORDER[(ORDER.indexOf(Number(last.weekday)) + 1) % ORDER.length];
      return [...a, { ...last, weekday: String(next) }];
    });

  const removeSlot = (i) => {
    setSlots((a) => a.filter((_, j) => j !== i));
    setErrors({});
  };

  const validate = () => {
    const errs = {};
    if (!form.subjectId) errs.subjectId = 'Choose a subject.';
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
    });
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i];
        const b = slots[j];
        if (a.weekday === b.weekday && a.startTime < b.endTime && b.startTime < a.endTime) {
          errs[`${j}.startTime`] = `Overlaps slot ${i + 1}`;
          errs.form = `Slots ${i + 1} and ${j + 1} overlap on ${WEEKDAYS[Number(a.weekday)]}.`;
        }
      }
    }
    return errs;
  };

  const buildBody = (slot, isEdit) => {
    const body = {
      subjectId: form.subjectId,
      weekday: Number(slot.weekday),
      startTime: slot.startTime,
      endTime: slot.endTime,
      classType: slot.classType,
      group: null,
      room: slot.room.trim(),
      professor: form.professor.trim(),
      attendanceUnits: Number(form.attendanceUnits) || 1,
    };
    if (!isEdit && setup?.startDate && setup?.endDate) {
      body.effectiveStartDate = String(setup.startDate).slice(0, 10);
      body.effectiveEndDate = String(setup.endDate).slice(0, 10);
    }
    if (overlapOk) body.confirmOverlap = true;
    return body;
  };

  const slotLabel = (s) => `${WEEKDAYS[Number(s.weekday)]} ${s.startTime}–${s.endTime}`;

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
          await rulesApi.update(setupId, idOf(editing), buildBody(slots[0], true));
          setEditing(null);
          setNotice('Class updated.');
          await load();
        } catch (err) {
          if (err?.response?.status === 409) {
            setOverlapOk(true);
            setFormError(
              `${errMsg(err, 'This class overlaps another one.')} Press save again to keep it anyway.`
            );
          } else {
            setFormError(errMsg(err, 'Could not save changes'));
          }
        }
        return;
      }

      const failed = [];
      let created = 0;
      let sawOverlap = false;
      for (const slot of slots) {
        try {
          await rulesApi.create(setupId, buildBody(slot, false));
          created++;
        } catch (err) {
          if (err?.response?.status === 409) sawOverlap = true;
          failed.push({ slot, message: errMsg(err, 'failed') });
        }
      }
      if (created > 0) await load();
      if (failed.length === 0) {
        setEditing(null);
        setNotice(created === 1 ? 'Class added.' : `${created} classes added.`);
      } else {
        setSlots(failed.map((f) => f.slot));
        setInitial('');
        if (sawOverlap) setOverlapOk(true);
        setFormError(
          `${created} added, ${failed.length} failed. ` +
            failed.map((f) => `${slotLabel(f.slot)}: ${f.message}`).join(' | ') +
            (sawOverlap ? ' Press save again to keep overlapping classes anyway.' : '')
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = (r) => {
    const off = r.isActive === false;
    ask({
      title: off ? 'Restore class' : 'Archive class',
      message: off
        ? 'This class will be counted in your timetable again.'
        : 'Future occurrences of this class will stop showing. Past attendance is kept.',
      confirmLabel: off ? 'Restore' : 'Archive',
      tone: off ? 'primary' : 'danger',
      run: async () => {
        await rulesApi.update(setupId, idOf(r), { isActive: off });
        await load();
      },
    });
  };

  const deleteRule = async (r) => {
    let impact = null;
    try {
      impact = await rulesApi.deleteImpact(setupId, idOf(r));
    } catch {
      /* fallback message */
    }
    const recorded = impact?.recordedClasses || 0;
    ask({
      title: 'Delete class',
      message: impact
        ? `This removes ${impact.classes ?? 0} scheduled class${impact.classes === 1 ? '' : 'es'}${
            recorded ? `, including ${recorded} with attendance already marked. Archive instead to keep that history.` : '.'
          }`
        : 'This permanently removes the class and its scheduled occurrences.',
      confirmLabel: 'Delete',
      tone: 'danger',
      run: async () => {
        await rulesApi.remove(setupId, idOf(r), recorded > 0);
        await load();
      },
    });
  };

  const openExtra = (a) => {
    const f = a
      ? {
          subjectId: refId(a.subjectId) || '',
          attendedCount: String(a.attendedCount ?? 0),
          missedCount: String(a.missedCount ?? 0),
          note: a.note || '',
        }
      : { subjectId: '', attendedCount: '0', missedCount: '0', note: '' };
    setExtraEdit(a || 'new');
    setXf(f);
    setXInitial(JSON.stringify(f));
    setXErrors({});
    setXError('');
  };

  const setX = (k) => (v) => {
    setXf((f) => ({ ...f, [k]: v }));
    setXErrors((x) => ({ ...x, [k]: undefined }));
  };

  const saveExtra = async () => {
    if (xSaving) return;
    const errs = {};
    if (!xf.subjectId) errs.subjectId = 'Choose a subject.';
    if (!validCount(xf.attendedCount)) errs.attendedCount = 'Use a whole number, 0 or more.';
    if (!validCount(xf.missedCount)) errs.missedCount = 'Use a whole number, 0 or more.';
    setXErrors(errs);
    if (Object.keys(errs).length) return;

    const attended = toInt(xf.attendedCount);
    const missed = toInt(xf.missedCount);
    setXSaving(true);
    setXError('');
    try {
      await extraApi.set(setupId, xf.subjectId, {
        totalCount: attended + missed,
        attendedCount: attended,
        missedCount: missed,
        note: xf.note.trim(),
      });
      setExtraEdit(null);
      setNotice('Extra classes saved.');
      await load();
    } catch (err) {
      setXError(errMsg(err, 'Could not save extra classes'));
    } finally {
      setXSaving(false);
    }
  };

  const removeExtra = (a) =>
    ask({
      title: 'Remove extra classes',
      message: `This clears the extra classes added for ${subjOf(a.subjectId).name}.`,
      confirmLabel: 'Remove',
      tone: 'danger',
      run: async () => {
        await extraApi.remove(setupId, refId(a.subjectId));
        await load();
      },
    });

  const openMatch = () => {
    setMf({ subjectId: '', collegeAttended: '', collegeHeld: '', note: '' });
    setMErrors({});
    setMError('');
    setMatchOpen(true);
  };

  const setM = (k) => (v) => {
    setMf((f) => ({ ...f, [k]: v }));
    setMErrors((x) => ({ ...x, [k]: undefined }));
  };

  const saveMatch = async () => {
    if (mSaving) return;
    const errs = {};
    if (!mf.subjectId) errs.subjectId = 'Choose a subject.';
    if (!validCount(mf.collegeAttended)) errs.collegeAttended = 'Whole number, 0 or more.';
    if (!validCount(mf.collegeHeld)) errs.collegeHeld = 'Whole number, 0 or more.';
    else if (validCount(mf.collegeAttended) && toInt(mf.collegeAttended) > toInt(mf.collegeHeld)) {
      errs.collegeAttended = "Can't be more than classes held.";
    }
    setMErrors(errs);
    if (Object.keys(errs).length) return;

    setMSaving(true);
    setMError('');
    try {
      const res = await extraApi.matchCollege(setupId, mf.subjectId, {
        collegeAttended: toInt(mf.collegeAttended),
        collegeHeld: toInt(mf.collegeHeld),
        ...(mf.note.trim() ? { note: mf.note.trim() } : {}),
      });
      setUndo(res?.previous ? { subjectId: mf.subjectId, previous: res.previous } : null);
      setNotice(
        res?.changed === false
          ? 'Already matches your college record.'
          : 'Matched to your college record.'
      );
      setMatchOpen(false);
      await load();
    } catch (err) {
      setMError(errMsg(err, 'Could not match the college record'));
    } finally {
      setMSaving(false);
    }
  };

  const undoMatch = async () => {
    if (!undo) return;
    try {
      await extraApi.set(setupId, undo.subjectId, undo.previous);
      setUndo(null);
      setNotice('Match undone.');
      await load();
    } catch (err) {
      setError(errMsg(err, 'Could not undo'));
    }
  };

  const active = useMemo(() => rules.filter((r) => r.isActive !== false), [rules]);
  const archivedCount = rules.length - active.length;
  const shown = showArchived ? rules : active;

  const stats = useMemo(() => {
    const minutes = active.reduce((n, r) => n + durOf(r), 0);
    const used = new Set(active.map((r) => refId(r.subjectId)));
    const extraTotal = extras.reduce(
      (n, a) => n + (a.totalCount ?? (a.attendedCount || 0) + (a.missedCount || 0)),
      0
    );
    const todayWd = new Date().getDay();
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const todays = active
      .filter((r) => r.weekday === todayWd)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const current = todays.find((r) => toMin(r.startTime) <= nowMin && nowMin < toMin(r.endTime));
    const next = todays.find((r) => toMin(r.startTime) > nowMin);
    const spot = current || next;
    const missing = subjects.filter((s) => !used.has(idOf(s)));
    return { minutes, used: used.size, extraTotal, todays, current, spot, missing };
  }, [active, extras, subjects]);

  const groups = useMemo(() => {
    if (view === 'day') {
      return ORDER.filter((d) => shown.some((r) => r.weekday === d)).map((d) => {
        const rows = shown
          .filter((r) => r.weekday === d)
          .sort((a, b) => a.startTime.localeCompare(b.startTime));
        const uniq = [...new Set(rows.filter((r) => r.isActive !== false).map((r) => refId(r.subjectId)))];
        return {
          key: d,
          title: WEEKDAYS[d],
          today: d === new Date().getDay(),
          rows,
          hours: rows.filter((r) => r.isActive !== false).reduce((n, r) => n + durOf(r), 0),
          badges: uniq.map((id) => {
            const s = subjOf(id);
            return shortOf(s.name, s.code);
          }),
        };
      });
    }
    const ids = [...new Set(shown.map((r) => refId(r.subjectId)))];
    return ids
      .map((id) => {
        const s = subjOf(id);
        const rows = shown
          .filter((r) => refId(r.subjectId) === id)
          .sort(
            (a, b) =>
              ORDER.indexOf(a.weekday) - ORDER.indexOf(b.weekday) ||
              a.startTime.localeCompare(b.startTime)
          );
        const days = [
          ...new Set(rows.filter((r) => r.isActive !== false).map((r) => r.weekday)),
        ].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
        return {
          key: id,
          title: s.name,
          dot: s.color || '#6366F1',
          rows,
          hours: rows.filter((r) => r.isActive !== false).reduce((n, r) => n + durOf(r), 0),
          badges: days.map(day3),
        };
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [shown, view, subjOf]);

  const defaultKey =
    view === 'day' ? (groups.find((g) => g.today) || groups[0])?.key : groups[0]?.key;
  const isOpen = (k) => {
    const v = openMap[`${view}:${k}`];
    return v === undefined ? k === defaultKey : v;
  };
  const toggleGroup = (k) => setOpenMap((m) => ({ ...m, [`${view}:${k}`]: !isOpen(k) }));
  const allOpen = groups.length > 0 && groups.every((g) => isOpen(g.key));
  const setAll = (v) =>
    setOpenMap((m) => ({
      ...m,
      ...Object.fromEntries(groups.map((g) => [`${view}:${g.key}`, v])),
    }));

  if (loading) return <PageSpinner />;

  const noSubjects = subjects.length === 0;
  const spot = stats.spot;
  const accentInk = dark ? colors.ink : colors.accent;

  return (
    <View style={styles.page}>
      {error ? <Alert type="error">{error}</Alert> : null}

      {notice ? (
        <Alert type="success">
          <View style={styles.noticeRow}>
            <Text style={{ color: colors.okFg, fontSize: 12.5, flex: 1 }}>{notice}</Text>
            {undo ? (
              <Pressable onPress={undoMatch} hitSlop={8}>
                <Text style={[styles.noticeLink, { color: colors.okFg }]}>Undo</Text>
              </Pressable>
            ) : null}
            <Pressable
              hitSlop={8}
              onPress={() => {
                setNotice('');
                setUndo(null);
              }}
            >
              <Text style={[styles.noticeDismiss, { color: colors.okFg }]}>Dismiss</Text>
            </Pressable>
          </View>
        </Alert>
      ) : null}

      {noSubjects && !readOnly && !offlineUncached && !(netOffline && subjects.length === 0) ? (
        <Alert type="warning">
          Add a subject in the Subjects tab first. Classes are attached to subjects.
        </Alert>
      ) : null}

      <View style={styles.stackTight}>
        <Tabs
          size="sm"
          value={tab}
          onChange={setTab}
          items={[{ key: 'week', label: 'Timetable' }, { key: 'extra', label: 'Extra' }]}
        />
        {active.length > 0 ? (
          <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={2}>
            {active.length} a week · {fmtDur(stats.minutes)} · {stats.extraTotal} extra
            {spot ? ` · ${stats.current ? 'Now' : 'Next'}: ${subjOf(spot.subjectId).name}, ${spot.startTime}` : ''}
          </Text>
        ) : null}
      </View>

      {stats.missing.length > 0 && active.length > 0 && !readOnly ? (
        <Alert type="info">
          No weekly class yet for {stats.missing.slice(0, 3).map((s) => s.name).join(', ')}
          {stats.missing.length > 3 ? ` and ${stats.missing.length - 3} more` : ''}.
        </Alert>
      ) : null}

      {/* ---------- timetable ---------- */}
      <View style={[styles.stack, { display: tab === 'week' ? 'flex' : 'none' }]}>
        {!readOnly && !(offlineUncached || (netOffline && rules.length === 0 && subjects.length === 0)) ? (
          <View style={styles.formatGrid}>
            <Pressable
              disabled={noSubjects}
              onPress={() => (isGeneral ? setCustomOpen(true) : setBitOpen(true))}
              accessibilityRole="button"
              accessibilityLabel="Add or edit classes using grid (Recommended)"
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
                  Add or edit
                </Text>
                <Pill tone="green">Recommended</Pill>
              </View>
              <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={1}>
                {isGeneral ? 'Custom timetable grid' : 'BIT period grid'}
              </Text>
            </Pressable>

            <Pressable
              disabled={noSubjects}
              onPress={() => openRule(null)}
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

        {rules.length === 0 && (offlineUncached || (netOffline && subjects.length === 0)) ? (
          <OfflineEmptyCard
            title="Classes aren't saved offline yet"
            text="Connect to the internet once to load your weekly classes."
            onRetry={load}
          />
        ) : rules.length === 0 ? (
          <Notice
            icon={CalendarPlus}
            title="No classes yet"
            text="Add your weekly timetable. You can add several days for one subject in one go."
          />
        ) : (
          <>
            <View style={styles.controlsRow}>
              <Seg
                value={view}
                onChange={setView}
                items={[
                  { key: 'day', label: 'By day' },
                  { key: 'subject', label: 'By subject' },
                ]}
              />
              <View style={styles.ctrlLinks}>
                {archivedCount > 0 ? (
                  <Pressable onPress={() => setShowArchived((v) => !v)} style={styles.ctrlBtn} hitSlop={6}>
                    {showArchived ? (
                      <EyeOff size={14} color={colors.muted} />
                    ) : (
                      <Eye size={14} color={colors.muted} />
                    )}
                    <Text style={[styles.ctrlBtnText, { color: colors.muted }]}>
                      Archived ({archivedCount})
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
                icon={Archive}
                title="Nothing to show"
                text="All your classes are archived. Show archived classes to restore them."
              />
            ) : (
              <View style={styles.stack}>
                {groups.map((g, i) => (
                  <FadeIn key={`${view}-${g.key}`} delay={Math.min(i, 6) * 40}>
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
                          subj={subjOf(r.subjectId)}
                          lead={view === 'day' ? 'subject' : 'day'}
                          readOnly={readOnly}
                          isNow={stats.current && idOf(stats.current) === idOf(r)}
                          onEdit={openRule}
                          onToggle={toggleActive}
                          onDelete={deleteRule}
                        />
                      ))}
                      {!readOnly ? (
                        <Pressable
                          onPress={() =>
                            openRule(null, view === 'subject' ? { subjectId: String(g.key) } : undefined)
                          }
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
                            {view === 'subject' ? 'Add class' : 'Add class'}
                          </Text>
                        </Pressable>
                      ) : null}
                    </Group>
                  </FadeIn>
                ))}
              </View>
            )}
          </>
        )}
      </View>

      {/* ---------- extra ---------- */}
      <View style={[styles.stack, { display: tab === 'extra' ? 'flex' : 'none' }]}>
        <View>
          <Text style={[styles.secTitle, { color: colors.ink }]}>Extra classes</Text>
          <Text style={[styles.meta, { color: colors.muted }]}>
            Classes outside your timetable, or an earlier balance, added to your totals.
          </Text>
        </View>
        {!readOnly ? (
          <View style={styles.extraBtns}>
            <Btn icon={Scale} label="Correct attendance" onPress={openMatch} disabled={noSubjects} style={styles.flex1} />
            <Btn primary icon={Plus} label="Add extra" onPress={() => openExtra(null)} disabled={noSubjects} style={styles.flex1} />
          </View>
        ) : null}

        {extras.length === 0 ? (
          <Notice
            icon={Layers}
            title="No extra classes"
            text="Add them when your college counted classes that aren't in this app, or use Match college to sync with your portal."
          />
        ) : (
          <View style={styles.stack}>
            {extras.map((a, i) => (
              <FadeIn key={refId(a.subjectId)} delay={Math.min(i, 6) * 40}>
                <ExtraCard
                  a={a}
                  subj={subjOf(a.subjectId)}
                  readOnly={readOnly}
                  onEdit={openExtra}
                  onRemove={removeExtra}
                />
              </FadeIn>
            ))}
          </View>
        )}
      </View>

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
          value={form.subjectId}
          onChangeText={set('subjectId')}
          error={errors.subjectId}
        >
          <option value="">Choose a subject…</option>
          {subjects.map((s) => (
            <option key={idOf(s)} value={idOf(s)}>
              {s.name}
              {s.code ? ` (${s.code})` : ''}
            </option>
          ))}
        </Field>

        <View style={styles.row2}>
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
                    {creating && slots.length > 1 ? `Slot ${i + 1}` : 'Weekly class'}
                  </Text>
                  {creating && slots.length > 1 ? (
                    <Pressable onPress={() => removeSlot(i)} style={styles.removeSlotBtn} hitSlop={6} accessibilityLabel="Remove slot">
                      <X size={15} color={colors.badFg} />
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.slotStack}>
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
      </FormModal>

      {/* ---------- add / edit extra ---------- */}
      <FormModal
        open={Boolean(extraEdit)}
        onClose={() => setExtraEdit(null)}
        title={extraEdit === 'new' ? 'Add extra classes' : 'Edit extra classes'}
        onSubmit={saveExtra}
        submitLabel="Save"
        saving={xSaving}
        dirty={Boolean(extraEdit) && JSON.stringify(xf) !== xInitial}
        error={xError}
      >
        <Field
          as="select"
          label="Subject"
          value={xf.subjectId}
          onChangeText={setX('subjectId')}
          error={xErrors.subjectId}
          disabled={extraEdit !== 'new'}
          hint={extraEdit !== 'new' ? 'Each subject has one set of extra classes.' : undefined}
        >
          <option value="">Choose a subject…</option>
          {subjects.map((s) => (
            <option key={idOf(s)} value={idOf(s)}>
              {s.name}
              {s.code ? ` (${s.code})` : ''}
            </option>
          ))}
        </Field>
        <View style={styles.row2}>
          <View style={styles.flex1}>
            <Field
              label="Attended"
              type="number"
              value={xf.attendedCount}
              onChangeText={setX('attendedCount')}
              error={xErrors.attendedCount}
            />
          </View>
          <View style={styles.flex1}>
            <Field
              label="Missed"
              type="number"
              value={xf.missedCount}
              onChangeText={setX('missedCount')}
              error={xErrors.missedCount}
            />
          </View>
        </View>
        <Text style={[styles.meta, { color: colors.muted }]}>
          Total extra classes:{' '}
          {(validCount(xf.attendedCount) ? toInt(xf.attendedCount) : 0) +
            (validCount(xf.missedCount) ? toInt(xf.missedCount) : 0)}
        </Text>
        <Field
          label="Note (optional)"
          value={xf.note}
          onChangeText={setX('note')}
          placeholder="Makeup labs"
        />
      </FormModal>

      {/* ---------- match college ---------- */}
      <FormModal
        open={matchOpen}
        onClose={() => setMatchOpen(false)}
        title="Match college record"
        onSubmit={saveMatch}
        submitLabel="Match"
        saving={mSaving}
        dirty={Boolean(mf.subjectId || mf.collegeAttended || mf.collegeHeld)}
        error={mError}
      >
        <Alert type="info">
          Enter what your college portal shows for one subject. We'll add the difference as extra classes so your totals match.
        </Alert>
        <Field
          as="select"
          label="Subject"
          value={mf.subjectId}
          onChangeText={setM('subjectId')}
          error={mErrors.subjectId}
        >
          <option value="">Choose a subject…</option>
          {subjects.map((s) => (
            <option key={idOf(s)} value={idOf(s)}>
              {s.name}
              {s.code ? ` (${s.code})` : ''}
            </option>
          ))}
        </Field>
        <View style={styles.row2}>
          <View style={styles.flex1}>
            <Field
              label="Classes attended"
              type="number"
              value={mf.collegeAttended}
              onChangeText={setM('collegeAttended')}
              error={mErrors.collegeAttended}
            />
          </View>
          <View style={styles.flex1}>
            <Field
              label="Classes held"
              type="number"
              value={mf.collegeHeld}
              onChangeText={setM('collegeHeld')}
              error={mErrors.collegeHeld}
            />
          </View>
        </View>
        <Field
          label="Note (optional)"
          value={mf.note}
          onChangeText={setM('note')}
          placeholder="Synced with ERP"
        />
      </FormModal>

      <BitAddClasses
        open={bitOpen}
        onClose={() => setBitOpen(false)}
        setupId={setupId}
        setup={setup}
        subjects={subjects}
        rules={active}
        onSwitchToCustom={() => {
          setBitOpen(false);
          setCustomOpen(true);
        }}
        onDone={(n) => {
          if (n > 0) setNotice(`${n} class${n === 1 ? '' : 'es'} added.`);
          load();
        }}
      />

      <GeneralAddClasses
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        setupId={setupId}
        setup={setup}
        subjects={subjects}
        rules={active}
        onDone={(n) => {
          if (n > 0) setNotice(`${n} class${n === 1 ? '' : 'es'} added.`);
          load();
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
  noticeLink: { fontSize: 12.5, fontWeight: '700', textDecorationLine: 'underline' },
  noticeDismiss: { fontSize: 12, textDecorationLine: 'underline' },

  itemName: { fontSize: 13, lineHeight: 17, fontWeight: '700' },
  meta: { fontSize: 11, lineHeight: 15 },
  secTitle: { fontSize: 14, fontWeight: '700' },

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

  extraBtns: { flexDirection: 'row', gap: 6 },
  extraCard: { borderRadius: 20, overflow: 'hidden', paddingLeft: 14, paddingRight: 6, paddingVertical: 9, paddingBottom: 10 },
  extraTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  extraTrack: { height: 4, borderRadius: 999, overflow: 'hidden', marginTop: 7, marginRight: 8 },
  extraFill: { height: '100%', borderRadius: 999 },
  extraPct: { fontSize: 12, fontWeight: '800' },

  row2: { flexDirection: 'row', gap: 8 },
  addSlotBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  slotBox: { borderRadius: 12, padding: 10 },
  slotHdr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  removeSlotBtn: { padding: 4 },
});

export default ClassesTab;