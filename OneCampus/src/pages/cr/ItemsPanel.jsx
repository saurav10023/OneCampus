import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  Archive, ArchiveRestore, Ban, CalendarRange, ChevronDown, ChevronUp, ClipboardCheck, Copy, Eye,
  GraduationCap, Pencil, Plus, Search, Sparkles, Sun, UserX, X,
} from 'lucide-react-native';
import { officialSchedulesApi, errMsg, toDateInput } from '@/api/endpoints';
import { getCached, hydratePersistedValue, isSameSnapshot, setCached } from '@/lib/appCache';
import { isWithdrawn } from '@/lib/prompt';
import { Alert, Button, Field, Summary, fmtDate } from '@/components/Ui';
import { FadeIn, Flash, SkeletonList, useFlash } from '@/components/Ux';
import { FormLabel, FormModal, shortOf, useNoteDialog } from '@/components/FormKit';
import { surface, Pill, Btn, Chip } from '@/pages/setup/CalendarTab'; // adjust path if needed
import { dayNum, monthKey, monthLabel, monthShort, todayISO } from '@/lib/dateui';
import { getTonePalette } from '@/lib/attendance';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

const CLASS_TYPES = ['lecture', 'lab', 'tutorial'];
const api = officialSchedulesApi.items;
const idOf = (x) => x?._id || x?.id;
const keyOf = (s) => s.key || idOf(s);

const KINDS = {
  quiz: { label: 'Quiz', toneKey: 'violet', icon: ClipboardCheck, help: 'A quiz for one subject, on one date and time.', slots: ['quiz_1', 'quiz_2'], subject: true, times: true, single: true },
  exam: { label: 'Exam', toneKey: 'brand', icon: GraduationCap, help: 'Mid-sem or end-sem exam period. Times are not used.', slots: ['midsem', 'endsem'], subject: 'optional' },
  holiday: { label: 'Holiday', toneKey: 'bad', icon: Sun, help: 'No classes on these dates.' },
  event: { label: 'Event', toneKey: 'ok', icon: Sparkles, help: 'Add times only if it happens on a single day.', times: 'optional' },
  mass_bunk: { label: 'Mass bunk', toneKey: 'warn', icon: UserX, help: 'The section skips classes. Narrow it down by subject, time, type or group.', subject: 'optional', times: 'optional', classType: 'optional', group: true },
  class_cancel: { label: 'Class cancel', toneKey: 'bad', icon: Ban, help: 'One subject’s class is cancelled on one date.', subject: true, times: true, single: true, classType: 'optional', group: true },
};

const blank = { kind: 'holiday', title: '', startDate: '', endDate: '', startTime: '', endTime: '', subjectKey: '', slotKey: '', classType: '', group: '', note: '' };

const startOf = (it) => toDateInput(it.startDate);
const endOf = (it) => toDateInput(it.endDate || it.startDate);
const byStart = (a, b) => startOf(a).localeCompare(startOf(b)) || (a.startTime || '').localeCompare(b.startTime || '');

const whenText = (it, today) => {
  const days = Math.round((Date.parse(startOf(it)) - Date.parse(today)) / 864e5);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return days <= 14 ? `In ${days} days` : '';
};

const ItemsPanel = ({ schedule, scheduleId: scheduleIdProp, readOnly, onChanged }) => {
  const { colors, dark } = useThemeTokens();
  const palette = useMemo(() => getTonePalette(colors), [colors]);
  const scheduleId = scheduleIdProp || idOf(schedule);

  const itemKey = `crSchedule:${scheduleId}:items`;
  const initSnap = (scheduleId ? getCached(itemKey)?.value : null) || null;
  const [items, setItems] = useState(() => initSnap?.items || []);
  const [subjects, setSubjects] = useState(() => initSnap?.subjects || []);
  const hasSnapRef = useRef(Boolean(initSnap));
  hasSnapRef.current = Boolean(initSnap || items.length || subjects.length);
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);
  const [showPast, setShowPast] = useState(false);
  const [showWithdrawn, setShowWithdrawn] = useState(false);
  const [loading, setLoading] = useState(!initSnap);
  const [error, setError] = useState('');
  const [flashMsg, flash] = useFlash();

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [initial, setInitial] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState(null);
  const [ask, noteDialog] = useNoteDialog();

  const load = useCallback(async () => {
    if (!scheduleId) return;
    const canPersist = !readOnly;
    let cached = getCached(itemKey)?.value;
    if (!cached && canPersist) cached = await hydratePersistedValue(itemKey);
    if (cached) {
      if (cached.items) setItems((prev) => (isSameSnapshot(prev, cached.items) ? prev : cached.items));
      if (cached.subjects) setSubjects((prev) => (isSameSnapshot(prev, cached.subjects) ? prev : cached.subjects));
      setLoading(false);
    }
    try {
      const [i, s] = await Promise.all([api.list(scheduleId), officialSchedulesApi.subjects.list(scheduleId)]);
      const activeSubjects = s.filter((x) => !isWithdrawn(x));
      setItems((prev) => (isSameSnapshot(prev, i) ? prev : i));
      setSubjects((prev) => (isSameSnapshot(prev, activeSubjects) ? prev : activeSubjects));
      setCached(itemKey, { items: i, subjects: activeSubjects }, { persist: canPersist });
      setError('');
    } catch (e) {
      if (!cached && !hasSnapRef.current) setError(errMsg(e, 'Could not load items'));
    } finally {
      setLoading(false);
    }
  }, [scheduleId, itemKey, readOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const subjectOf = (it) => {
    const ref = it.subjectKey?._id || it.subjectKey;
    const s = ref ? subjects.find((x) => keyOf(x) === ref || idOf(x) === ref) : null;
    const name = it.subjectName || it.subject?.name || s?.name;
    return name ? shortOf(name, s?.code || it.subject?.code) : '';
  };

  const cfg = KINDS[form.kind] || {};
  const timedEvent = form.kind === 'event' && Boolean(form.startTime || form.endTime);
  const singleDate = Boolean(cfg.single) || timedEvent;
  const creating = editing === 'new';
  const dirty = Boolean(editing) && JSON.stringify(form) !== initial;

  const set = (k) => (v) => {
    setPreview(null);
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const setStartDate = (v) => {
    setPreview(null);
    setForm((f) => ({ ...f, startDate: v, endDate: !f.endDate || f.endDate < v ? v : f.endDate }));
    setErrors((x) => ({ ...x, startDate: undefined, endDate: undefined }));
  };

  const setKind = (kind) => {
    setPreview(null);
    setErrors({});
    setForm((f) => ({ ...blank, kind, title: f.title, startDate: f.startDate, endDate: f.endDate, note: f.note }));
  };

  // copy = true opens a new item prefilled from an existing one, with the dates cleared.
  const openForm = (it, copy) => {
    const f = it
      ? {
          kind: it.kind,
          title: it.title || '',
          startDate: copy ? '' : startOf(it),
          endDate: copy ? '' : endOf(it),
          startTime: it.startTime || '',
          endTime: it.endTime || '',
          subjectKey: it.subjectKey?._id || it.subjectKey || '',
          slotKey: it.slotKey || '',
          classType: it.classType || '',
          group: it.group || '',
          note: '',
        }
      : blank;
    setEditing(it && !copy ? it : 'new');
    setForm(f);
    setInitial(JSON.stringify(copy ? blank : f));
    setErrors({});
    setFormError('');
    setPreview(null);
  };

  const check = () => {
    const errs = {};
    const endDate = singleDate ? form.startDate : form.endDate;
    if (!form.title.trim()) errs.title = 'Give it a title.';
    if (!form.startDate) errs.startDate = 'Pick a date.';
    if (!endDate) errs.endDate = 'Pick an end date.';
    else if (endDate < form.startDate) errs.endDate = 'Must be on or after the start date.';
    if (cfg.slots && !form.slotKey) errs.slotKey = 'Choose one.';
    if (cfg.subject === true && !form.subjectKey) errs.subjectKey = 'Choose a subject.';
    if (cfg.times === true && !form.startTime) errs.startTime = 'Required.';
    if (cfg.times === true && !form.endTime) errs.endTime = 'Required.';
    if (cfg.times && Boolean(form.startTime) !== Boolean(form.endTime)) {
      errs[form.startTime ? 'endTime' : 'startTime'] = 'Add both times, or leave both empty.';
    }
    if (form.startTime && form.endTime && form.endTime <= form.startTime) errs.endTime = 'Must be after the start time.';
    setErrors(errs);
    const ok = !Object.keys(errs).length;
    setFormError(ok ? '' : 'Check the highlighted fields.');
    return ok;
  };

  const buildBody = () => {
    const body = { kind: form.kind, title: form.title.trim(), startDate: form.startDate, endDate: singleDate ? form.startDate : form.endDate };
    if (cfg.slots) body.slotKey = form.slotKey;
    if (cfg.subject && form.subjectKey) body.subjectKey = form.subjectKey;
    if (cfg.times && form.startTime && form.endTime) Object.assign(body, { startTime: form.startTime, endTime: form.endTime });
    if (cfg.classType) body.classType = form.classType || null;
    if (cfg.group) body.group = form.group || null;
    if (form.note.trim()) body.note = form.note.trim();
    return body;
  };

  const runPreview = async () => {
    if (previewing || saving || !check()) return;
    setPreviewing(true);
    try {
      setPreview(await officialSchedulesApi.actions.impactPreview(scheduleId, buildBody()));
    } catch (e) {
      setFormError(errMsg(e, 'Could not preview the impact'));
    } finally {
      setPreviewing(false);
    }
  };

  const save = async () => {
    if (saving || !check()) return;
    setSaving(true);
    try {
      if (creating) await api.create(scheduleId, buildBody());
      else await api.update(scheduleId, idOf(editing), buildBody());
      setEditing(null);
      flash(creating ? 'Item added' : 'Item updated');
      await load();
      onChanged?.();
    } catch (err) {
      setFormError(errMsg(err, 'Could not save the item'));
    } finally {
      setSaving(false);
    }
  };

  const toggle = (it) => {
    const w = isWithdrawn(it);
    ask({
      title: w ? 'Restore item' : 'Withdraw item',
      message: w
        ? `"${it.title}" will apply to students again.`
        : `"${it.title}" will be removed and students get their classes back. You can restore it later.`,
      confirmLabel: w ? 'Restore' : 'Withdraw',
      tone: w ? 'primary' : 'danger',
      run: async (note) => {
        if (w) await api.restore(scheduleId, idOf(it), note);
        else await api.withdraw(scheduleId, idOf(it), note);
        flash(`"${it.title}" ${w ? 'restored' : 'withdrawn'}`);
        await load();
        onChanged?.();
      },
    });
  };

  const today = todayISO();
  const q = query.trim().toLowerCase();
  const matches = items.filter(
    (i) => (!filter || i.kind === filter) && (!q || `${i.title} ${subjectOf(i)}`.toLowerCase().includes(q))
  );
  const live = matches.filter((i) => !isWithdrawn(i));
  const upcoming = live.filter((i) => endOf(i) >= today).sort(byStart);
  const past = live.filter((i) => endOf(i) < today).sort((a, b) => byStart(b, a));
  const withdrawn = matches.filter(isWithdrawn).sort(byStart);
  const months = upcoming.reduce((out, it) => {
    const key = monthKey(it.startDate);
    if (out[out.length - 1]?.key !== key) out.push({ key, label: monthLabel(it.startDate), items: [] });
    out[out.length - 1].items.push(it);
    return out;
  }, []);

  const card = (it, i) => {
    const k = KINDS[it.kind] || KINDS.event;
    const tone = toneFor(colors, k.toneKey);
    const w = isWithdrawn(it);
    const open = openId === idOf(it);
    const Chevron = open ? ChevronUp : ChevronDown;
    const meta = [
      k.label,
      subjectOf(it),
      endOf(it) !== startOf(it) && `to ${fmtDate(endOf(it))}`,
      it.startTime && `${it.startTime}–${it.endTime}`,
      it.slotKey,
      it.classType,
      it.group,
    ].filter(Boolean).join(' · ');
    const when = !w && endOf(it) >= today ? whenText(it, today) : '';

    return (
      <FadeIn key={idOf(it)} delay={Math.min(i, 6) * 45}>
        <View style={[styles.card, surface(colors, dark), (w || endOf(it) < today) && { opacity: 0.65 }]}>
          <View style={[styles.edge, { backgroundColor: w ? colors.muted : tone.tx }]} />
          <Pressable
            onPress={() => setOpenId(open ? null : idOf(it))}
            disabled={readOnly}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            style={({ pressed }) => [styles.trigger, pressed && { opacity: 0.7 }]}
          >
            <View style={[styles.date, { backgroundColor: tone.bg }]}>
              <Text style={[styles.day, { color: tone.tx }]}>{dayNum(it.startDate)}</Text>
              <Text style={[styles.month, { color: tone.tx }]}>{monthShort(it.startDate)}</Text>
            </View>
            <View style={styles.flex}>
              <Text numberOfLines={open ? undefined : 1} style={[styles.title, { color: colors.ink }]}>{it.title}</Text>
              <Text numberOfLines={open ? undefined : 1} style={[styles.meta, { color: colors.muted }]}>{meta}</Text>
            </View>
            {w ? <Pill tone="amber" palette={palette}>Withdrawn</Pill> : when ? <Pill tone="green" palette={palette}>{when}</Pill> : null}
            {!readOnly ? <Chevron size={16} color={colors.muted} /> : null}
          </Pressable>
          {open && !readOnly ? (
            <View style={styles.actions}>
              {!w ? <Btn icon={Pencil} label="Edit" onPress={() => openForm(it)} /> : null}
              <Btn icon={Copy} label="Duplicate" onPress={() => openForm(it, true)} />
              <View style={styles.flex} />
              <Btn icon={w ? ArchiveRestore : Archive} label={w ? 'Restore' : 'Withdraw'} color={w ? undefined : colors.badFg} onPress={() => toggle(it)} />
            </View>
          ) : null}
        </View>
      </FadeIn>
    );
  };

  const section = (label, rows, show, setShow) => {
    if (!rows.length) return null;
    const Chevron = show ? ChevronUp : ChevronDown;
    return (
      <View style={styles.stack}>
        <Pressable onPress={() => setShow(!show)} style={[styles.toggle, surface(colors, dark)]}>
          <Text style={[styles.meta, styles.flex, { color: colors.body }]}>{label} · {rows.length}</Text>
          <Chevron size={15} color={colors.muted} />
        </Pressable>
        {show ? rows.map(card) : null}
      </View>
    );
  };

  const select = (label, key, options, extra = {}) => (
    <Field as="select" label={label} value={form[key]} onChangeText={set(key)} error={errors[key]} {...extra}>
      {options.map(([v, t]) => (
        <option key={v} value={v}>{t}</option>
      ))}
    </Field>
  );

  const input = (label, key, extra = {}) => (
    <View style={styles.flex}>
      <Field label={label} value={form[key]} onChangeText={set(key)} error={errors[key]} {...extra} />
    </View>
  );

  return (
    <View style={styles.stack}>
      <View style={styles.row}>
        <View style={[styles.search, surface(colors, dark)]}>
          <Search size={15} color={colors.muted} />
          <TextInput value={query} onChangeText={setQuery} placeholder="Search title or subject" placeholderTextColor={colors.faint} style={[styles.searchInput, { color: colors.ink }]} />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
              <X size={14} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        {!readOnly ? <Btn primary icon={Plus} label="Add" onPress={() => openForm(null)} /> : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label="All" count={items.length} on={!filter} onPress={() => setFilter('')} />
        {Object.entries(KINDS).map(([key, k]) => (
          <Chip key={key} label={k.label} icon={k.icon} count={items.filter((i) => i.kind === key).length || undefined} on={filter === key} onPress={() => setFilter(key)} />
        ))}
      </ScrollView>

      {error ? <Alert type="error">{error}</Alert> : null}
      <Flash message={flashMsg} />

      {loading ? (
        <SkeletonList count={4} />
      ) : !matches.length ? (
        <View style={[styles.empty, surface(colors, dark)]}>
          <CalendarRange size={18} color={colors.muted} />
          <Text style={[styles.title, { color: colors.ink }]}>{items.length ? 'Nothing matches' : 'Nothing here yet'}</Text>
          <Text style={[styles.meta, { color: colors.muted, textAlign: 'center' }]}>
            {items.length ? 'Try another search or kind.' : 'Add quizzes, exams, holidays, mass bunks and class cancellations for your section.'}
          </Text>
        </View>
      ) : (
        <>
          {months.map((m) => (
            <View key={m.key} style={styles.stack}>
              <Text style={[styles.section, { color: colors.muted }]}>{m.label}</Text>
              {m.items.map(card)}
            </View>
          ))}
          {section('Past', past, showPast, setShowPast)}
          {section('Withdrawn', withdrawn, showWithdrawn, setShowWithdrawn)}
        </>
      )}

      <FormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={creating ? 'Add item' : 'Edit item'}
        onSubmit={save}
        submitLabel={creating ? 'Save and sync' : 'Save changes'}
        saving={saving}
        dirty={dirty}
        error={formError}
        extra={
          <Button variant="glass" loading={previewing} disabled={saving} onPress={runPreview} style={{ flex: 1 }}>
            <Eye size={14} color={colors.ink} />
            <Text style={[styles.title, { color: colors.ink }]}>Preview impact</Text>
          </Button>
        }
      >
        {select('Kind', 'kind', Object.entries(KINDS).map(([k, v]) => [k, v.label]), { onChangeText: setKind, disabled: !creating, hint: cfg.help })}
        {input('Title', 'title', { placeholder: 'OS lecture cancelled' })}
        {cfg.slots ? select('Which one', 'slotKey', [['', 'Choose…'], ...cfg.slots.map((s) => [s, s])]) : null}
        <View style={styles.row}>
          {input(singleDate ? 'Date' : 'Start date', 'startDate', { type: 'date', onChangeText: setStartDate })}
          {!singleDate ? input('End date', 'endDate', { type: 'date' }) : null}
        </View>
        {cfg.subject
          ? select(cfg.subject === true ? 'Subject' : 'Subject (optional)', 'subjectKey', [
              ['', cfg.subject === true ? 'Choose a subject…' : 'All subjects'],
              ...subjects.map((s) => [keyOf(s), s.name]),
            ])
          : null}
        {cfg.times ? (
          <View style={styles.row}>
            {input(cfg.times === true ? 'Start time' : 'Start (optional)', 'startTime', { type: 'time' })}
            {input(cfg.times === true ? 'End time' : 'End (optional)', 'endTime', { type: 'time' })}
          </View>
        ) : null}
        {cfg.classType ? select('Class type', 'classType', [['', 'Any'], ...CLASS_TYPES.map((t) => [t, t])]) : null}
        {cfg.group ? select('Group (optional)', 'group', [['', 'Whole section'], ...(schedule?.groups || []).map((g) => [g.key, g.label || g.key])]) : null}
        {input('Note (optional)', 'note', { placeholder: 'Professor is out of station' })}
        {preview ? (
          <View style={{ gap: 6 }}>
            <FormLabel>Impact on joined students</FormLabel>
            <Summary data={preview} />
          </View>
        ) : null}
      </FormModal>

      {noteDialog}
    </View>
  );
};

const styles = StyleSheet.create({
  stack: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  search: { flex: 1, height: 38, borderRadius: 12, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7 },
  searchInput: { flex: 1, fontSize: 13.5, paddingVertical: 0 },
  card: { borderRadius: 20, overflow: 'hidden' },
  edge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3 },
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 13, paddingRight: 10, paddingVertical: 10 },
  date: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  day: { fontSize: 15, fontWeight: '800', lineHeight: 17 },
  month: { fontSize: 10, fontWeight: '600' },
  title: { fontSize: 13.5, lineHeight: 18, fontWeight: '700' },
  meta: { fontSize: 11.5, lineHeight: 16 },
  section: { fontSize: 12, fontWeight: '800', paddingHorizontal: 2 },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: 13, paddingBottom: 11 },
  toggle: { minHeight: 40, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' },
  empty: { borderRadius: 22, padding: 18, alignItems: 'center', gap: 6 },
});

export default ItemsPanel;