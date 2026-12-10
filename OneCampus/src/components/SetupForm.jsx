import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CalendarDays, ChevronDown, ChevronUp, GraduationCap, Hash, Globe, RotateCcw, Tag, Target } from 'lucide-react-native';
import { Alert, Button, Checkbox, Field } from './Ui';
import { AuthInput } from './AuthKit';
import { Chip, GroupLabel } from './FormKit';
import { toDateInput } from '@/api/endpoints';
import { BRANCHES, SECTIONS, SEMESTERS, academicYearOptions, pickOption, withCurrent } from '@/lib/academic';
import { useThemeTokens } from '@/styles/darkTheme';

const TARGETS = [70, 75, 80, 85];

const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const parseYmd = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const fmtDate = (s, opts) => {
  const dt = parseYmd(s);
  if (!dt) return '';
  try {
    return dt.toLocaleDateString('en-IN', opts);
  } catch {
    return s;
  }
};
const LONG = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
const SHORT = { day: 'numeric', month: 'short' };

const currentAcademicYear = (now = new Date()) => {
  const y = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return `${y}-${pad((y + 1) % 100)}`;
};

const typicalDates = (academicYear, semesterLabel) => {
  const y = parseInt(academicYear, 10);
  const n = parseInt(String(semesterLabel || '').match(/\d+/)?.[0], 10);
  if (!y || !n) return null;
  return n % 2 === 1
    ? { startDate: ymd(y, 8, 1), endDate: ymd(y, 12, 15) }
    : { startDate: ymd(y + 1, 1, 5), endDate: ymd(y + 1, 5, 15) };
};

const presetsFor = (academicYear) => {
  const y = parseInt(academicYear, 10);
  if (!y) return [];
  return [
    { key: 'odd', label: 'Autumn term', sub: 'Aug to Dec', startDate: ymd(y, 8, 1), endDate: ymd(y, 12, 15) },
    { key: 'even', label: 'Spring term', sub: 'Jan to May', startDate: ymd(y + 1, 1, 5), endDate: ymd(y + 1, 5, 15) },
  ];
};

const suggestName = ({ branch, section, semesterLabel, academicYear }, owner) => {
  const core = [[branch, section].filter(Boolean).join(' '), semesterLabel].filter(Boolean).join(' ');
  if (!core) return '';
  const withYear = academicYear ? `${core} (${academicYear})` : core;
  return owner ? `${owner}'s ${withYear}` : withYear;
};

const build = (initial) => ({
  name: initial?.name || '',
  academicYear: String(initial?.academicYear || '').trim() || (initial?.startDate ? '' : currentAcademicYear()),
  semesterLabel: pickOption(SEMESTERS, initial?.semesterLabel),
  branch: pickOption(BRANCHES, initial?.branch),
  section: pickOption(SECTIONS, initial?.section),
  startDate: toDateInput(initial?.startDate),
  endDate: toDateInput(initial?.endDate),
  timezone: initial?.timezone || 'Asia/Kolkata',
  targetPercentage: String(initial?.targetPercentage ?? 75),
});

// Defined outside SetupForm so inputs inside a row keep focus while typing.
const Row = ({ icon: Icon, label, value, empty, bad, open, onPress, first, colors, children }) => (
  <View style={!first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft }}>
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value || empty}`}
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.inset }]}
    >
      <Icon size={17} color={bad ? colors.badFg : open ? colors.accent : colors.faint} />
      <Text style={[styles.rowLabel, { color: colors.body }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: bad ? colors.badFg : value ? colors.ink : colors.accent }]} numberOfLines={1}>
        {value || empty}
      </Text>
      {open ? <ChevronUp size={16} color={colors.faint} /> : <ChevronDown size={16} color={colors.faint} />}
    </Pressable>
    {open && <View style={styles.body}>{children}</View>}
  </View>
);

const SetupForm = ({ initial, ownerName, onSubmit, submitLabel = 'Save', loading, disabled, allowArchivePrevious }) => {
  const { colors } = useThemeTokens();
  const [form, setForm] = useState(() => {
    const f = build(initial);
    if (!initial?.name) f.name = suggestName(f, ownerName);
    return f;
  });
  const [archivePrevious, setArchivePrevious] = useState(false);
  const [error, setError] = useState('');
  const [nameTouched, setNameTouched] = useState(() => Boolean(initial?.name));
  const [datesTouched, setDatesTouched] = useState(() => Boolean(initial?.startDate || initial?.endDate));
  // Open the first thing that still needs an answer.
  const [open, setOpen] = useState(() => {
    const f = build(initial);
    if (!f.branch || !f.section) return 'class';
    if (!f.semesterLabel || !f.academicYear) return 'term';
    if (!f.startDate || !f.endDate) return 'dates';
    return null;
  });

  const years = useMemo(() => withCurrent(academicYearOptions(), form.academicYear), [form.academicYear]);
  const semesters = useMemo(() => withCurrent(SEMESTERS, form.semesterLabel), [form.semesterLabel]);
  const branches = useMemo(() => withCurrent(BRANCHES, form.branch), [form.branch]);
  const sections = useMemo(() => withCurrent(SECTIONS, form.section), [form.section]);
  const suggested = suggestName(form, ownerName);
  const presets = useMemo(() => presetsFor(form.academicYear), [form.academicYear]);

  const update = (patch) =>
    setForm((f) => {
      const next = { ...f, ...patch };
      if (!nameTouched) next.name = suggestName(next, ownerName);
      if (!datesTouched && ('academicYear' in patch || 'semesterLabel' in patch)) {
        const t = typicalDates(next.academicYear, next.semesterLabel);
        if (t) Object.assign(next, t);
      }
      return next;
    });

  const setDate = (k) => (e) => {
    setDatesTouched(true);
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  const applyPreset = (p) => {
    setDatesTouched(true);
    setForm((f) => ({ ...f, startDate: p.startDate, endDate: p.endDate }));
  };

  const onName = (val) => {
    setNameTouched(true);
    setForm((f) => ({ ...f, name: val }));
  };

  const useSuggestedName = () => {
    setNameTouched(false);
    setForm((f) => ({ ...f, name: suggested }));
  };

  const start = parseYmd(form.startDate);
  const end = parseYmd(form.endDate);
  const dateOrderBad = Boolean(start && end && end < start);
  const days = start && end && !dateOrderBad ? Math.round((end - start) / 86400000) + 1 : 0;
  const weeks = days ? Math.max(1, Math.round(days / 7)) : 0;

  const fail = (message, key) => {
    setError(message);
    setOpen(key);
  };

  const submit = () => {
    setError('');
    if (!form.academicYear || !form.semesterLabel || !form.branch || !form.section) {
      fail('Choose the academic year, semester, branch and section.', !form.branch || !form.section ? 'class' : 'term');
      return;
    }
    if (!form.startDate || !form.endDate || form.endDate < form.startDate) {
      fail('End date must be on or after the start date.', 'dates');
      return;
    }
    const target = Number(form.targetPercentage);
    if (form.targetPercentage === '' || !(target >= 0 && target <= 100)) {
      fail('Target attendance must be between 0 and 100.', 'target');
      return;
    }
    const name = form.name.trim() || suggested;
    if (!name) {
      fail('Give your setup a name.', 'name');
      return;
    }
    onSubmit({
      name,
      academicYear: form.academicYear.trim(),
      semesterLabel: form.semesterLabel.trim(),
      branch: form.branch.trim(),
      section: form.section.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      timezone: form.timezone.trim(),
      targetPercentage: target,
      ...(allowArchivePrevious ? { archivePrevious } : {}),
    });
  };

  const rowProps = (key) => ({
    colors,
    open: open === key,
    onPress: () => setOpen((o) => (o === key ? null : key)),
  });

  const chips = (list, key, extra) =>
    list.map((v) => (
      <Chip key={v} label={v} selected={form[key] === v} disabled={disabled} onPress={() => update({ [key]: v })} {...extra} />
    ));

  return (
    <View style={styles.root}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <Row
          {...rowProps('class')}
          first
          icon={GraduationCap}
          label="Class"
          value={form.branch && form.section ? `${form.branch}, Section ${form.section}` : ''}
          empty="Choose"
        >
          <GroupLabel>Branch</GroupLabel>
          <View style={styles.wrap}>{chips(branches, 'branch')}</View>
          <GroupLabel>Section</GroupLabel>
          <View style={styles.wrap}>{chips(sections, 'section')}</View>
        </Row>

        <Row
          {...rowProps('term')}
          icon={Hash}
          label="Term"
          value={form.semesterLabel && form.academicYear ? `${form.semesterLabel}, ${form.academicYear}` : ''}
          empty="Choose"
        >
          <Text style={[styles.hint, { color: colors.muted }]}>Match your CR to join the official schedule.</Text>
          <GroupLabel>Semester</GroupLabel>
          <View style={styles.wrap}>{chips(semesters, 'semesterLabel')}</View>
          <GroupLabel>Academic year</GroupLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollRow}>
            {chips(years, 'academicYear', { minWidth: 92 })}
          </ScrollView>
        </Row>

        <Row
          {...rowProps('dates')}
          icon={CalendarDays}
          label="Dates"
          bad={dateOrderBad}
          value={start && end ? `${fmtDate(form.startDate, SHORT)} to ${fmtDate(form.endDate, SHORT)}` : ''}
          empty="Pick dates"
        >
          {presets.length > 0 && (
            <View style={styles.wrap}>
              {presets.map((p) => (
                <Chip
                  key={p.key}
                  label={p.label}
                  sub={p.sub}
                  minWidth={0}
                  selected={form.startDate === p.startDate && form.endDate === p.endDate}
                  disabled={disabled}
                  onPress={() => applyPreset(p)}
                />
              ))}
            </View>
          )}
          <View style={styles.dateRow}>
            <Field containerStyle={{ flex: 1 }} label="Starts" type="date" value={form.startDate}
              onChange={setDate('startDate')} max={form.endDate || undefined} disabled={disabled} />
            <Field containerStyle={{ flex: 1 }} label="Ends" type="date" value={form.endDate}
              onChange={setDate('endDate')} min={form.startDate || undefined} disabled={disabled} />
          </View>
          <Text style={[styles.hint, { color: dateOrderBad ? colors.badFg : colors.muted }]}>
            {dateOrderBad
              ? 'The end date is before the start date. Swap them or pick a later end date.'
              : days
                ? `${fmtDate(form.startDate, LONG)} to ${fmtDate(form.endDate, LONG)}, about ${weeks} weeks. Classes are counted only between these days.`
                : 'Pick the first and last day of your semester.'}
          </Text>
          {!datesTouched && form.startDate ? (
            <Text style={[styles.hint, { color: colors.muted }]}>
              These are typical dates. Change them to match your college calendar.
            </Text>
          ) : null}
        </Row>

        <Row
          {...rowProps('target')}
          icon={Target}
          label="Target"
          value={form.targetPercentage !== '' ? `${form.targetPercentage}%` : ''}
          empty="Set target"
        >
          <View style={styles.wrap}>
            {TARGETS.map((t) => (
              <Chip
                key={t}
                label={`${t}%`}
                selected={form.targetPercentage !== '' && Number(form.targetPercentage) === t}
                disabled={disabled}
                onPress={() => update({ targetPercentage: String(t) })}
              />
            ))}
          </View>
          <AuthInput label="Custom target %" icon={Target} keyboardType="numeric" value={form.targetPercentage}
            onChangeText={(v) => update({ targetPercentage: v })} editable={!disabled}
            hint="Most colleges ask for 75%." />
        </Row>

        <Row {...rowProps('name')} icon={Tag} label="Name" value={form.name.trim() || suggested} empty="Add name">
          <AuthInput
            label="Setup name"
            icon={Tag}
            value={form.name}
            onChangeText={onName}
            placeholder={suggested || 'e.g. Sem 5 Autumn'}
            editable={!disabled}
            hint={
              nameTouched
                ? undefined
                : suggested
                  ? 'Made from your details. You can rename it.'
                  : 'Choose your class and semester and we will suggest a name.'
            }
          />
          {nameTouched && suggested && form.name.trim() !== suggested && (
            <Pressable onPress={useSuggestedName} disabled={disabled} accessibilityRole="button" style={styles.suggestBtn}>
              <RotateCcw size={14} color={colors.brandFg} />
              <Text style={[styles.suggestText, { color: colors.brandFg }]} numberOfLines={1}>Use "{suggested}"</Text>
            </Pressable>
          )}
        </Row>

        <Row {...rowProps('zone')} icon={Globe} label="Timezone" value={form.timezone} empty="Set timezone">
          <AuthInput label="Timezone" icon={Globe} value={form.timezone}
            onChangeText={(v) => update({ timezone: v })} hint="e.g. Asia/Kolkata"
            autoCapitalize="none" autoCorrect={false} editable={!disabled} />
        </Row>
      </View>

      {allowArchivePrevious && (
        <Checkbox
          checked={archivePrevious}
          onChange={setArchivePrevious}
          label="Archive my previous active setup for this class if one exists."
        />
      )}

      <Alert type="error">{error}</Alert>

      <Button loading={loading} disabled={disabled} onPress={submit} style={styles.submit}>
        {submitLabel}
      </Button>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 12 },
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { minHeight: 52, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowLabel: { fontSize: 13.5, fontWeight: '600' },
  rowValue: { flex: 1, textAlign: 'right', fontSize: 13.5, fontWeight: '700' },
  body: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 14, gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scrollRow: { gap: 8, paddingRight: 4 },
  dateRow: { flexDirection: 'row', gap: 10 },
  hint: { fontSize: 12.5, lineHeight: 18 },
  suggestBtn: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8 },
  suggestText: { fontSize: 12.5, fontWeight: '700', flexShrink: 1 },
  submit: { height: 48, borderRadius: 14 },
});

export default SetupForm;