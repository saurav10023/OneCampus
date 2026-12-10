import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  Archive,
  CalendarClock,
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
  Sparkles,
  Trash2,
  X,
} from 'lucide-react-native';
import { rulesApi, subjectsApi, extraApi, errMsg } from '@/api/endpoints';
import { WEEKDAYS } from '@/lib/dates';
import { Alert, Badge, Button, Card, EmptyState, Field, PageSpinner } from '@/components/Ui';
import {
  FormLabel,
  FormModal,
  IconBtn,
  shortOf,
  useNoteDialog,
} from '@/components/FormKit';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';
import { Tabs } from '@/components/Ux';
import BitAddClasses from '@/components/BitAddClasses';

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

const Stat = ({ icon: Icon, label, value, sub, colors }) => (
  <View style={[styles.statBox, { backgroundColor: colors.inset }]}>
    <View style={styles.statTop}>
      <Icon size={13} color={colors.muted} />
      <Text style={[styles.statLabel, { color: colors.muted }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
    <Text style={[styles.statValue, { color: colors.ink }]} numberOfLines={1}>
      {value}
    </Text>
    {sub ? (
      <Text style={[styles.statSub, { color: colors.muted }]} numberOfLines={1}>
        {sub}
      </Text>
    ) : null}
  </View>
);

const Dot = ({ color }) => (
  <View style={[styles.dot, { backgroundColor: color || '#4F46E5' }]} />
);

const Seg = ({ value, onChange, items, colors }) => (
  <View
    style={[
      styles.segWrap,
      { backgroundColor: colors.inset, borderColor: colors.line },
    ]}
  >
    {items.map((it) => {
      const on = value === it.key;
      return (
        <TouchableOpacity
          key={it.key}
          onPress={() => onChange(it.key)}
          activeOpacity={0.75}
          style={[styles.segBtn, on ? { backgroundColor: colors.accent } : null]}
        >
          <Text style={[styles.segText, { color: on ? '#FFFFFF' : colors.body }]}>
            {it.label}
          </Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const Row = ({ r, subj, lead, readOnly, isNow, onEdit, onToggle, onDelete, colors }) => {
  const off = r.isActive === false;
  const meta = [r.room, r.professor, r.attendanceUnits > 1 && `${r.attendanceUnits} units`].filter(
    Boolean
  );
  const nowTone = toneFor(colors, 'brand');

  return (
    <View
      style={[
        styles.ruleRow,
        isNow
          ? { backgroundColor: nowTone.bg, borderColor: nowTone.bd }
          : { backgroundColor: colors.inset, borderColor: 'transparent' },
        off ? { opacity: 0.6 } : null,
      ]}
    >
      <View style={styles.ruleTime}>
        <Text style={[styles.ruleStart, { color: colors.ink }]}>{r.startTime}</Text>
        <Text style={[styles.ruleEnd, { color: colors.muted }]}>{r.endTime}</Text>
      </View>
      <View style={[styles.ruleSep, { backgroundColor: colors.line }]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.ruleTitleRow}>
          {lead === 'subject' ? (
            <>
              <Dot color={subj.color} />
              <Text style={[styles.ruleTitle, { color: colors.ink }]} numberOfLines={1}>
                {subj.name}
              </Text>
            </>
          ) : (
            <Text style={[styles.ruleTitle, { color: colors.ink }]} numberOfLines={1}>
              {WEEKDAYS[r.weekday]}
            </Text>
          )}
          {r.classType ? <Badge>{r.classType}</Badge> : null}
          {isNow ? <Badge tone="green">Now</Badge> : null}
          {r.origin === 'official' ? <Badge tone="brand">Official</Badge> : null}
          {off ? <Badge tone="amber">Archived</Badge> : null}
        </View>
        <Text style={[styles.ruleMeta, { color: colors.muted }]}>
          {[fmtDur(durOf(r)), ...meta].join(' · ')}
        </Text>
      </View>
      {!readOnly ? (
        <View style={styles.rowActions}>
          {!off ? (
            <IconBtn label="Edit class" onPress={() => onEdit(r)}>
              <Pencil size={16} color={colors.muted} />
            </IconBtn>
          ) : null}
          <IconBtn label={off ? 'Restore class' : 'Archive class'} onPress={() => onToggle(r)}>
            {off ? (
              <RotateCcw size={16} color={colors.muted} />
            ) : (
              <Archive size={16} color={colors.muted} />
            )}
          </IconBtn>
          <IconBtn label="Delete class" danger onPress={() => onDelete(r)}>
            <Trash2 size={16} color={colors.badFg} />
          </IconBtn>
        </View>
      ) : null}
    </View>
  );
};

const Group = ({ title, dot, today, count, hours, badges, open, onToggle, children, colors }) => (
  <Card style={styles.groupCard}>
    <TouchableOpacity
      onPress={onToggle}
      activeOpacity={0.75}
      style={styles.groupTrigger}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.groupTitleRow}>
          {dot !== undefined ? <Dot color={dot} /> : null}
          <Text style={[styles.groupTitle, { color: colors.ink }]}>{title}</Text>
          {today ? <Badge tone="green">Today</Badge> : null}
          <Text style={[styles.groupCount, { color: colors.muted }]}>
            {count} class{count === 1 ? '' : 'es'}
            {hours > 0 ? ` · ${fmtDur(hours)}` : ''}
          </Text>
        </View>
        {badges?.length > 0 ? (
          <View style={styles.groupBadges}>
            {badges.slice(0, 6).map((x) => (
              <Badge key={x} tone="brand">
                {x}
              </Badge>
            ))}
            {badges.length > 6 ? <Badge>+{badges.length - 6}</Badge> : null}
          </View>
        ) : null}
      </View>
      {open ? (
        <ChevronUp size={18} color={colors.muted} />
      ) : (
        <ChevronDown size={18} color={colors.muted} />
      )}
    </TouchableOpacity>
    {open ? (
      <View style={[styles.groupBody, { borderTopColor: colors.lineSoft }]}>
        {children}
      </View>
    ) : null}
  </Card>
);

const ExtraCard = ({ a, subj, readOnly, onEdit, onRemove, colors }) => {
  const total = a.totalCount ?? (a.attendedCount || 0) + (a.missedCount || 0);
  const pct = total > 0 ? Math.round(((a.attendedCount || 0) / total) * 100) : null;
  return (
    <View style={[styles.extraCard, { backgroundColor: colors.inset }]}>
      <View style={styles.extraTop}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.extraTitleRow}>
            <Dot color={subj.color} />
            <Text style={[styles.extraTitle, { color: colors.ink }]}>{subj.name}</Text>
          </View>
          <Text style={[styles.extraSub, { color: colors.muted }]}>
            {a.attendedCount ?? 0} attended · {a.missedCount ?? 0} missed · {total} total
          </Text>
        </View>
        {!readOnly ? (
          <View style={styles.rowActions}>
            <IconBtn label="Edit extra classes" onPress={() => onEdit(a)}>
              <Pencil size={16} color={colors.muted} />
            </IconBtn>
            <IconBtn label="Remove extra classes" danger onPress={() => onRemove(a)}>
              <Trash2 size={16} color={colors.badFg} />
            </IconBtn>
          </View>
        ) : null}
      </View>
      {pct != null ? (
        <View style={styles.extraBarRow}>
          <View style={[styles.extraTrack, { backgroundColor: colors.line }]}>
            <View
              style={[
                styles.extraFill,
                { backgroundColor: colors.accent, width: `${pct}%` },
              ]}
            />
          </View>
          <Text style={[styles.extraPct, { color: colors.ink }]}>{pct}%</Text>
        </View>
      ) : null}
      {a.note ? (
        <Text style={[styles.extraNote, { color: colors.muted }]}>{a.note}</Text>
      ) : null}
    </View>
  );
};

const ClassesTab = ({ setupId, setup, readOnly }) => {
  const { colors } = useThemeTokens();
  const [rules, setRules] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [extras, setExtras] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [ask, noteDialog] = useNoteDialog();
  const [view, setView] = useState('day');
  const [tab, setTab] = useState('week');
  const [bitOpen, setBitOpen] = useState(false);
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

  const load = useCallback(async () => {
    try {
      const [r, s, x] = await Promise.all([
        rulesApi.list(setupId),
        subjectsApi.list(setupId, { limit: 100, sort: 'name' }),
        extraApi.list(setupId).catch(() => ({ adjustments: [] })),
      ]);
      setRules(r);
      setSubjects((s?.subjects || []).filter((item) => item.isActive !== false));
      setExtras(x?.adjustments || []);
      setError('');
    } catch (e) {
      setError(errMsg(e, 'Could not load classes'));
    } finally {
      setLoading(false);
    }
  }, [setupId]);

  useEffect(() => {
    load();
  }, [load]);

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
          dot: s.color || '#4F46E5',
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

  return (
    <View style={{ gap: 22 }}>
      {error ? <Alert type="error">{error}</Alert> : null}

      {notice ? (
        <Alert type="success">
          <View style={styles.noticeRow}>
            <Text style={{ color: colors.okFg, fontSize: 13.5, flex: 1 }}>{notice}</Text>
            {undo ? (
              <TouchableOpacity onPress={undoMatch}>
                <Text style={[styles.noticeLink, { color: colors.okFg }]}>Undo</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={() => {
                setNotice('');
                setUndo(null);
              }}
            >
              <Text style={[styles.noticeDismiss, { color: colors.okFg }]}>Dismiss</Text>
            </TouchableOpacity>
          </View>
        </Alert>
      ) : null}

      {noSubjects && !readOnly ? (
        <Alert type="warning">
          Add a subject in the Subjects tab first. Classes are attached to subjects.
        </Alert>
      ) : null}

      <View style={{ gap: 6 }}>
        <Tabs size="sm" value={tab} onChange={setTab}
          items={[{ key: 'week', label: 'Timetable' }, { key: 'extra', label: 'Extra' }]} />
        {active.length > 0 ? (
          <Text style={{ fontSize: 12.5, color: colors.muted }}>
            {active.length} a week, {fmtDur(stats.minutes)}, {stats.extraTotal} extra
            {spot ? `. ${stats.current ? 'Now' : 'Next'}: ${subjOf(spot.subjectId).name}, ${spot.startTime}` : ''}
          </Text>
        ) : null}
      </View>

      {stats.missing.length > 0 && active.length > 0 && !readOnly ? (
        <Alert type="info">
          No weekly class yet for {stats.missing.slice(0, 3).map((s) => s.name).join(', ')}
          {stats.missing.length > 3 ? ` and ${stats.missing.length - 3} more` : ''}.
        </Alert>
      ) : null}

      <View style={{ gap: 12, display: tab === 'week' ? 'flex' : 'none' }}>
        {!readOnly ? (
          <View style={styles.formatGrid}>
            <Pressable
              disabled={noSubjects}
              onPress={() => setBitOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="BIT Format (Recommended)"
              accessibilityState={{ disabled: noSubjects }}
              style={({ pressed }) => [
                styles.formatCard,
                {
                  backgroundColor: pressed ? colors.inset : colors.brandBg,
                  borderColor: colors.accent,
                  opacity: noSubjects ? 0.48 : 1,
                },
              ]}
            >
              <View style={styles.formatTop}>
                <Text style={[styles.formatTitle, { color: colors.ink }]} numberOfLines={1}>
                  BIT Format
                </Text>
                <Badge tone="green" style={{ height: 20, paddingHorizontal: 7 }}>
                  Recommended
                </Badge>
              </View>
              <Text style={[styles.formatSub, { color: colors.muted }]} numberOfLines={2}>
                Quick period grid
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
                {
                  backgroundColor: pressed ? colors.inset : colors.surface,
                  borderColor: colors.line,
                  opacity: noSubjects ? 0.48 : 1,
                },
              ]}
            >
              <View style={styles.formatTop}>
                <Clock size={14} color={colors.accent} />
                <Text style={[styles.formatTitle, { color: colors.ink }]} numberOfLines={1}>
                  Custom
                </Text>
              </View>
              <Text style={[styles.formatSub, { color: colors.muted }]} numberOfLines={2}>
                Set your own weekday & time
              </Text>
            </Pressable>
          </View>
        ) : null}

        {rules.length === 0 ? (
          <EmptyState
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
                colors={colors}
                items={[
                  { key: 'day', label: 'By day' },
                  { key: 'subject', label: 'By subject' },
                ]}
              />
              <View style={styles.ctrlLinks}>
                {archivedCount > 0 ? (
                  <TouchableOpacity
                    onPress={() => setShowArchived((v) => !v)}
                    style={styles.ctrlBtn}
                  >
                    {showArchived ? (
                      <EyeOff size={15} color={colors.muted} />
                    ) : (
                      <Eye size={15} color={colors.muted} />
                    )}
                    <Text style={[styles.ctrlBtnText, { color: colors.muted }]}>
                      {showArchived ? 'Hide' : 'Show'} archived ({archivedCount})
                    </Text>
                  </TouchableOpacity>
                ) : null}
                {groups.length > 1 ? (
                  <TouchableOpacity onPress={() => setAll(!allOpen)} style={styles.ctrlBtn}>
                    <Text style={[styles.ctrlBtnText, { color: colors.accent }]}>
                      {allOpen ? 'Collapse all' : 'Expand all'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {groups.length === 0 ? (
              <EmptyState
                icon={Archive}
                title="Nothing to show"
                text="All your classes are archived. Show archived classes to restore them."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {groups.map((g) => (
                  <Group
                    key={`${view}-${g.key}`}
                    title={g.title}
                    dot={g.dot}
                    today={g.today}
                    count={g.rows.length}
                    hours={g.hours}
                    badges={g.badges}
                    open={isOpen(g.key)}
                    onToggle={() => toggleGroup(g.key)}
                    colors={colors}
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
                        colors={colors}
                      />
                    ))}
                    {!readOnly ? (
                      <TouchableOpacity
                        onPress={() =>
                          openRule(
                            null,
                            view === 'subject' ? { subjectId: String(g.key) } : undefined
                          )
                        }
                        style={[styles.dashedAddBtn, { borderColor: colors.lineStrong }]}
                      >
                        <Plus size={15} color={colors.accent} />
                        <Text style={[styles.dashedAddText, { color: colors.accent }]}>
                          {view === 'subject' ? `Add another ${g.title} class` : 'Add class'}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </Group>
                ))}
              </View>
            )}
          </>
        )}
      </View>

      <View style={{ gap: 12, display: tab === 'extra' ? 'flex' : 'none' }}>
        <View style={styles.secHdr}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.secTitle, { color: colors.ink }]}>Extra classes</Text>
            <Text style={[styles.secSub, { color: colors.muted }]}>
              Classes that aren't in your timetable, or an earlier balance, added to your attendance totals.
            </Text>
          </View>
        </View>
        {!readOnly ? (
          <View style={styles.extraBtns}>
            <Button
              variant="glass"
              size="sm"
              onPress={openMatch}
              disabled={noSubjects}
              style={{ flex: 1 }}
            >
              <Scale size={14} color={colors.ink} />
              <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                Match college
              </Text>
            </Button>
            <Button
              size="sm"
              onPress={() => openExtra(null)}
              disabled={noSubjects}
              style={{ flex: 1 }}
            >
              <Plus size={14} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Add extra</Text>
            </Button>
          </View>
        ) : null}

        {extras.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="No extra classes"
            text="Add them when your college counted classes that aren't in this app, or use Match college to sync with your portal."
          />
        ) : (
          <View style={{ gap: 10 }}>
            {extras.map((a) => (
              <ExtraCard
                key={refId(a.subjectId)}
                a={a}
                subj={subjOf(a.subjectId)}
                readOnly={readOnly}
                onEdit={openExtra}
                onRemove={removeExtra}
                colors={colors}
              />
            ))}
          </View>
        )}
      </View>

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
          <View style={{ flex: 1 }}>
            <Field
              label="Attendance units"
              type="number"
              value={form.attendanceUnits}
              onChangeText={set('attendanceUnits')}
              error={errors.attendanceUnits}
              hint="Use 2 for a double lab."
            />
          </View>
          <View style={{ flex: 1 }}>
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
                <TouchableOpacity onPress={addSlot} style={styles.addSlotBtn}>
                  <Plus size={14} color={colors.accent} />
                  <Text style={[styles.addSlotText, { color: colors.accent }]}>
                    Add another slot
                  </Text>
                </TouchableOpacity>
              ) : null
            }
          >
            {creating ? `Time slots (${slots.length})` : 'Time slot'}
          </FormLabel>

          <View style={{ gap: 10 }}>
            {slots.map((s, i) => (
              <View key={i} style={[styles.slotBox, { backgroundColor: colors.inset }]}>
                <View style={styles.slotHdr}>
                  <Text style={[styles.slotTitle, { color: colors.ink }]}>
                    {creating && slots.length > 1 ? `Slot ${i + 1}` : 'Weekly class'}
                  </Text>
                  {creating && slots.length > 1 ? (
                    <TouchableOpacity onPress={() => removeSlot(i)} style={styles.removeSlotBtn}>
                      <X size={16} color={colors.badFg} />
                    </TouchableOpacity>
                  ) : null}
                </View>

                <View style={{ gap: 10 }}>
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
                    <View style={{ flex: 1 }}>
                      <Field
                        label="Start"
                        type="time"
                        value={s.startTime}
                        onChangeText={setSlot(i, 'startTime')}
                        error={errors[`${i}.startTime`]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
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
                    <View style={{ flex: 1 }}>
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
                    <View style={{ flex: 1 }}>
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
          <View style={{ flex: 1 }}>
            <Field
              label="Attended"
              type="number"
              value={xf.attendedCount}
              onChangeText={setX('attendedCount')}
              error={xErrors.attendedCount}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Missed"
              type="number"
              value={xf.missedCount}
              onChangeText={setX('missedCount')}
              error={xErrors.missedCount}
            />
          </View>
        </View>
        <Text style={{ fontSize: 12.5, color: colors.muted }}>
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
          <View style={{ flex: 1 }}>
            <Field
              label="Classes attended"
              type="number"
              value={mf.collegeAttended}
              onChangeText={setM('collegeAttended')}
              error={mErrors.collegeAttended}
            />
          </View>
          <View style={{ flex: 1 }}>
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
        onDone={(n) => {
          setNotice(`${n} class${n === 1 ? '' : 'es'} added.`);
          load();
        }}
      />

      {noteDialog}
    </View>
  );
};

const styles = StyleSheet.create({
  noticeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  noticeLink: {
    fontSize: 13.5,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  noticeDismiss: {
    fontSize: 12.5,
    textDecorationLine: 'underline',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statBox: {
    width: '48.6%',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statLabel: {
    fontSize: 12,
    flexShrink: 1,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 4,
  },
  statSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  secHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  secTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  secSub: {
    fontSize: 13,
    marginTop: 2,
  },
  controlsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  segWrap: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  segBtn: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: {
    fontSize: 13,
    fontWeight: '600',
  },
  ctrlLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ctrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
  },
  ctrlBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  groupCard: {
    padding: 0,
    overflow: 'hidden',
  },
  groupTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  groupTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  groupTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  groupCount: {
    fontSize: 12.5,
  },
  groupBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 6,
  },
  groupBody: {
    borderTopWidth: 1,
    padding: 12,
    gap: 8,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 999,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  ruleTime: {
    width: 48,
    alignItems: 'center',
  },
  ruleStart: {
    fontSize: 13,
    fontWeight: '700',
  },
  ruleEnd: {
    fontSize: 11.5,
  },
  ruleSep: {
    width: 1,
    alignSelf: 'stretch',
  },
  ruleTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
  },
  ruleTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  ruleMeta: {
    fontSize: 12,
    marginTop: 3,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dashedAddBtn: {
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dashedAddText: {
    fontSize: 13,
    fontWeight: '600',
  },
  extraBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  formatGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  formatCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 4,
    justifyContent: 'center',
  },
  formatTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  formatTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  formatSub: {
    fontSize: 11.5,
    lineHeight: 15,
  },
  extraCard: {
    borderRadius: 12,
    padding: 14,
  },
  extraTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  extraTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  extraTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  extraSub: {
    fontSize: 12.5,
    marginTop: 4,
  },
  extraBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  extraTrack: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  extraFill: {
    height: '100%',
    borderRadius: 999,
  },
  extraPct: {
    fontSize: 12,
    fontWeight: '600',
    width: 34,
    textAlign: 'right',
  },
  extraNote: {
    fontSize: 12.5,
    marginTop: 8,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  addSlotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addSlotText: {
    fontSize: 13,
    fontWeight: '600',
  },
  slotBox: {
    borderRadius: 12,
    padding: 12,
  },
  slotHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  slotTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  removeSlotBtn: {
    padding: 4,
  },
});

export default ClassesTab;
