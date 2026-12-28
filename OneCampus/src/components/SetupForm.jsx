import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CalendarDays, ChevronDown, ChevronUp, GraduationCap, Hash, Globe, RotateCcw, Tag, Target } from 'lucide-react-native';
import { Alert, Checkbox, Field } from './Ui';
import { AuthInput } from './AuthKit';
import { GroupLabel } from './FormKit';
import { Btn, rgba, surface, tint } from './LiquidKit';
import { toDateInput } from '@/api/endpoints';
import { BRANCHES, SECTIONS, SECTION_HINT, SEMESTERS, academicYearOptions, pickOption, withCurrent } from '@/lib/academic';
import { useThemeTokens } from '@/styles/darkTheme';

const TARGETS = [70, 75, 80, 85];

// Dark mode is smoked obsidian glass: neutral monochrome tiles & surfaces.
const DARK = {
  fill: '#0C1018',
  press: '#141A28',
  sel: '#1B2336',
  line: 'rgba(255,255,255,0.10)',
  rim: 'rgba(255,255,255,0.22)',
  solid: '#F4F4F5',
  onSolid: '#111113',
};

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
  section: pickOption(SECTIONS, initial?.section) || 'A',
  startDate: toDateInput(initial?.startDate),
  endDate: toDateInput(initial?.endDate),
  timezone: initial?.timezone || 'Asia/Kolkata',
  targetPercentage: String(initial?.targetPercentage ?? 75),
});

const Chip = ({ label, sub, selected, disabled, onPress, minWidth = 0 }) => {
  const { colors, dark } = useThemeTokens();
  const fg = !selected ? colors.body : dark ? DARK.onSolid : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.chip,
        { minWidth, opacity: disabled ? 0.45 : 1 },
        selected
          ? { backgroundColor: dark ? DARK.solid : colors.accent, borderColor: dark ? DARK.solid : colors.accent }
          : dark
            ? { backgroundColor: pressed ? DARK.press : DARK.fill, borderColor: DARK.line }
            : { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
      ]}
    >
      <Text style={[styles.title, { color: fg }]}>{label}</Text>
      {sub ? <Text style={[styles.meta, { color: fg, opacity: 0.7 }]}>{sub}</Text> : null}
    </Pressable>
  );
};

// Defined outside SetupForm so inputs inside a row keep focus while typing.
const Row = ({ icon: Icon, label, value, empty, bad, open, onPress, children }) => {
  const { colors, dark } = useThemeTokens();
  const color = bad ? colors.badSolid : dark ? colors.ink : colors.accent;
  const shell = bad
    ? tint(colors.badSolid, dark)
    : !open
      ? surface(colors, dark)
      : dark
        ? [surface(colors, dark), { borderColor: DARK.line, borderTopColor: DARK.rim }]
        : tint(colors.accent, dark);
  return (
    <View style={[styles.card, shell]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value || empty}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.head, pressed && { opacity: 0.7 }]}
      >
        <View style={[styles.icon, { backgroundColor: dark && !bad ? DARK.fill : rgba(color, 0.18, colors.inset) }]}>
          <Icon size={16} color={color} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.meta, { color: colors.muted }]}>{label}</Text>
          <Text style={[styles.title, { color: bad ? colors.badFg : value ? colors.ink : dark ? colors.body : colors.accent }]} numberOfLines={1}>
            {value || empty}
          </Text>
        </View>
        {open ? <ChevronUp size={15} color={colors.muted} /> : <ChevronDown size={15} color={colors.muted} />}
      </Pressable>
      {open && (
        <View style={[styles.details, { borderTopColor: dark ? DARK.line : colors.line }]}>{children}</View>
      )}
    </View>
  );
};

const SetupForm = ({ initial, ownerName, onSubmit, submitLabel = 'Save', loading, disabled, allowArchivePrevious }) => {
  const { colors, dark } = useThemeTokens();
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

  const resetName = () => {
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
    open: open === key,
    onPress: () => setOpen((o) => (o === key ? null : key)),
  });

  const chips = (list, key, extra) =>
    list.map((v) => (
      <Chip key={v} label={v} minWidth={0} selected={form[key] === v} disabled={disabled}
        onPress={() => update({ [key]: v })} {...extra} />
    ));

  const muted = { color: colors.muted };

  return (
    <View style={styles.root}>
      <Row {...rowProps('class')} icon={GraduationCap} label="Class" empty="Choose"
        value={form.branch && form.section ? `${form.branch}, Section ${form.section}` : ''}>
        <GroupLabel>Branch</GroupLabel>
        <View style={styles.wrap}>{chips(branches, 'branch')}</View>
        <GroupLabel>Section</GroupLabel>
        <View style={styles.wrap}>{chips(sections, 'section')}</View>
        <Text style={[styles.meta, muted]}>{SECTION_HINT}</Text>
      </Row>

      <Row {...rowProps('term')} icon={Hash} label="Term" empty="Choose"
        value={form.semesterLabel && form.academicYear ? `${form.semesterLabel}, ${form.academicYear}` : ''}>
        <Text style={[styles.meta, muted]}>Match your CR to join the official schedule.</Text>
        <GroupLabel>Semester</GroupLabel>
        <View style={styles.wrap}>{chips(semesters, 'semesterLabel')}</View>
        <GroupLabel>Academic year</GroupLabel>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollRow}>
          {chips(years, 'academicYear', { minWidth: 92 })}
        </ScrollView>
      </Row>

      <Row {...rowProps('dates')} icon={CalendarDays} label="Dates" empty="Pick dates" bad={dateOrderBad}
        value={start && end ? `${fmtDate(form.startDate, SHORT)} to ${fmtDate(form.endDate, SHORT)}` : ''}>
        {presets.length > 0 && (
          <View style={styles.wrap}>
            {presets.map((p) => (
              <Chip key={p.key} label={p.label} sub={p.sub} minWidth={0}
                selected={form.startDate === p.startDate && form.endDate === p.endDate}
                disabled={disabled} onPress={() => applyPreset(p)} />
            ))}
          </View>
        )}
        <View style={styles.dateRow}>
          <Field containerStyle={styles.flex} label="Starts" type="date" value={form.startDate}
            onChange={setDate('startDate')} max={form.endDate || undefined} disabled={disabled} />
          <Field containerStyle={styles.flex} label="Ends" type="date" value={form.endDate}
            onChange={setDate('endDate')} min={form.startDate || undefined} disabled={disabled} />
        </View>
        <View style={[styles.box, dateOrderBad ? tint(colors.badSolid, dark) : surface(colors, dark)]}>
          <Text style={[styles.title, { color: dateOrderBad ? colors.badFg : colors.ink }]}>
            {dateOrderBad ? 'End date is before start date' : days ? `About ${weeks} weeks` : 'No dates yet'}
          </Text>
          <Text style={[styles.meta, muted]}>
            {dateOrderBad
              ? 'Swap them or pick a later end date.'
              : days
                ? `${fmtDate(form.startDate, LONG)} to ${fmtDate(form.endDate, LONG)}. Classes are counted only between these days.`
                : 'Pick the first and last day of your semester.'}
          </Text>
          {!datesTouched && form.startDate ? (
            <Text style={[styles.meta, muted]}>These are typical dates. Change them to match your college calendar.</Text>
          ) : null}
        </View>
      </Row>

      <Row {...rowProps('target')} icon={Target} label="Target" empty="Set target"
        value={form.targetPercentage !== '' ? `${form.targetPercentage}%` : ''}>
        <View style={styles.wrap}>
          {TARGETS.map((t) => (
            <Chip key={t} label={`${t}%`} minWidth={0}
              selected={form.targetPercentage !== '' && Number(form.targetPercentage) === t}
              disabled={disabled} onPress={() => update({ targetPercentage: String(t) })} />
          ))}
        </View>
        <AuthInput label="Custom target %" icon={Target} keyboardType="numeric" value={form.targetPercentage}
          onChangeText={(v) => update({ targetPercentage: v })} editable={!disabled} hint="Most colleges ask for 75%." />
      </Row>

      <Row {...rowProps('name')} icon={Tag} label="Name" empty="Add name" value={form.name.trim() || suggested}>
        <AuthInput label="Setup name" icon={Tag} value={form.name} onChangeText={onName}
          placeholder={suggested || 'e.g. Sem 5 Autumn'} editable={!disabled}
          hint={
            nameTouched
              ? undefined
              : suggested
                ? 'Made from your details. You can rename it.'
                : 'Choose your class and semester and we will suggest a name.'
          } />
        {nameTouched && suggested && form.name.trim() !== suggested && (
          <Btn icon={RotateCcw} label={`Use "${suggested}"`} onPress={resetName} disabled={disabled} />
        )}
      </Row>

      <Row {...rowProps('zone')} icon={Globe} label="Timezone" empty="Set timezone" value={form.timezone}>
        <AuthInput label="Timezone" icon={Globe} value={form.timezone} onChangeText={(v) => update({ timezone: v })}
          hint="e.g. Asia/Kolkata" autoCapitalize="none" autoCorrect={false} editable={!disabled} />
      </Row>

      {allowArchivePrevious && (
        <Checkbox checked={archivePrevious} onChange={setArchivePrevious}
          label="Archive my previous active setup for this class if one exists." />
      )}

      {error ? <Alert type="error">{error}</Alert> : null}

      <Pressable
        onPress={submit}
        disabled={disabled || loading}
        accessibilityRole="button"
        accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }}
        style={({ pressed }) => [
          styles.submit,
          { backgroundColor: dark ? DARK.solid : colors.accent, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        ]}
      >
        {loading ? (
          <ActivityIndicator color={dark ? DARK.onSolid : '#FFFFFF'} />
        ) : (
          <Text style={[styles.title, { color: dark ? DARK.onSolid : '#FFFFFF' }]}>{submitLabel}</Text>
        )}
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  card: { borderRadius: 20, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  icon: { width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 13, fontWeight: '700' },
  meta: { fontSize: 11.5, lineHeight: 16 },
  details: { borderTopWidth: StyleSheet.hairlineWidth, padding: 12, gap: 8 },
  box: { borderRadius: 16, padding: 10, gap: 3 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  scrollRow: { gap: 6, paddingRight: 4 },
  dateRow: { flexDirection: 'row', gap: 8 },
  chip: { minHeight: 36, paddingHorizontal: 13, paddingVertical: 6, borderRadius: 12, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center' },
  submit: { height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});

export default SetupForm;