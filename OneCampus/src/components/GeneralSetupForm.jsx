import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CalendarDays, Check, GraduationCap, RotateCcw, SlidersHorizontal, Tag, Target } from 'lucide-react-native';
import { Alert, Button, Checkbox, Field } from './Ui';
import { AuthInput } from './AuthKit';
import { rgba, surface } from './LiquidKit';
import SearchSelect from './SearchSelect';
import { toDateInput } from '@/api/endpoints';
import {
  GENERAL_PROGRAM_OPTIONS,
  GENERAL_SECTION_OPTIONS,
  GENERAL_TERM_OPTIONS,
  academicYearOptions,
  withCurrent,
} from '@/lib/academic';
import { useThemeTokens } from '@/styles/darkTheme';

const TARGETS = [70, 75, 80, 85];
const DARK = { fill: '#0C1018', press: '#141A28', line: 'rgba(255,255,255,0.10)', solid: '#F4F4F5', onSolid: '#111113' };

const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

// Rejects impossible dates such as 2026-02-31 instead of rolling them into March.
const parseYmd = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return null;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
};

const fmtDate = (s) => {
  const dt = parseYmd(s);
  if (!dt) return '';
  try {
    return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return s;
  }
};

const academicYearFor = (date = new Date()) => {
  const y = date.getMonth() >= 6 ? date.getFullYear() : date.getFullYear() - 1;
  return `${y}-${pad((y + 1) % 100)}`;
};

const isYearWiseTerm = (label) => /^year\s+\d+/i.test(String(label || '').trim());

const termPresetsFor = (academicYear) => {
  const y = parseInt(academicYear, 10);
  if (!y) return [];
  return [
    { key: 'odd', label: 'Aug to Dec', startDate: ymd(y, 8, 1), endDate: ymd(y, 12, 15) },
    { key: 'even', label: 'Jan to May', startDate: ymd(y + 1, 1, 5), endDate: ymd(y + 1, 5, 15) },
  ];
};

const typicalDatesForTerm = (academicYear, termLabel) => {
  const y = parseInt(academicYear, 10);
  if (!y || !termLabel) return null;
  if (isYearWiseTerm(termLabel)) return { startDate: ymd(y, 8, 1), endDate: ymd(y + 1, 5, 31) };
  const n = parseInt(String(termLabel).match(/\d+/)?.[0], 10);
  if (!n) return null;
  const { startDate, endDate } = termPresetsFor(academicYear)[n % 2 === 1 ? 0 : 1];
  return { startDate, endDate };
};

const suggestName = ({ branch, section, semesterLabel, academicYear }, owner) => {
  const sec = section && section !== 'None' ? section : '';
  const core = [[branch, sec].filter(Boolean).join(' '), semesterLabel].filter(Boolean).join(' ');
  if (!core) return '';
  const withYear = academicYear ? `${core} (${academicYear})` : core;
  return owner ? `${owner}'s ${withYear}` : withYear;
};

const buildInitial = (initial, ownerName) => {
  const startDate = toDateInput(initial?.startDate) || '';
  const form = {
    name: initial?.name || '',
    academicYear: String(initial?.academicYear || '').trim() || academicYearFor(parseYmd(startDate) || new Date()),
    semesterLabel: String(initial?.semesterLabel || '').trim(),
    branch: String(initial?.branch || '').trim(),
    section: String(initial?.section || '').trim() || 'None',
    startDate,
    endDate: toDateInput(initial?.endDate) || '',
    timezone: initial?.timezone || 'Asia/Kolkata',
    targetPercentage: String(initial?.targetPercentage ?? 75),
  };
  if (!form.name) form.name = suggestName(form, ownerName);
  return form;
};

const Block = ({ icon: Icon, title, children }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[st.block, surface(colors, dark)]}>
      <View style={st.head}>
        <View style={[st.icon, { backgroundColor: dark ? DARK.fill : rgba(colors.accent, 0.12, colors.brandBg) }]}>
          <Icon size={14} color={dark ? colors.ink : colors.accent} />
        </View>
        <Text style={[st.title, { color: colors.ink }]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
};

const Chip = ({ label, selected, disabled, onPress }) => {
  const { colors, dark } = useThemeTokens();
  const solid = dark ? DARK.solid : colors.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        st.chip,
        { opacity: disabled ? 0.5 : 1 },
        selected
          ? { backgroundColor: solid, borderColor: solid }
          : dark
            ? { backgroundColor: pressed ? DARK.press : DARK.fill, borderColor: DARK.line }
            : { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
      ]}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[st.chipText, { color: !selected ? colors.body : dark ? DARK.onSolid : '#FFFFFF' }]}
      >
        {label}
      </Text>
    </Pressable>
  );
};

/** Setup create / edit form for General College mode (`campusMode === "general"`). */
export default function GeneralSetupForm({
  initial,
  ownerName,
  onSubmit,
  onCancel,
  submitLabel = 'Save',
  loading = false,
  disabled = false,
  allowArchivePrevious = false,
}) {
  const { colors, dark } = useThemeTokens();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 380 || fontScale > 1.2;
  const locked = disabled || loading;

  const [form, setForm] = useState(() => buildInitial(initial, ownerName));
  const [archivePrevious, setArchivePrevious] = useState(false);
  const [error, setError] = useState('');
  const [nameTouched, setNameTouched] = useState(() => Boolean(initial?.name));
  const [datesTouched, setDatesTouched] = useState(() => Boolean(initial?.startDate || initial?.endDate));
  const [customTarget, setCustomTarget] = useState(
    () => !TARGETS.includes(Number(initial?.targetPercentage ?? 75))
  );

  // The owner's name can load after the form has mounted.
  useEffect(() => {
    if (!nameTouched) setForm((f) => ({ ...f, name: suggestName(f, ownerName) }));
  }, [ownerName, nameTouched]);

  const yearOptions = useMemo(
    () =>
      withCurrent(academicYearOptions(), form.academicYear).map((y) => ({
        value: y,
        label: y,
        category: 'Academic year',
      })),
    [form.academicYear]
  );

  const suggested = suggestName(form, ownerName);
  const yearWise = isYearWiseTerm(form.semesterLabel);
  const presets = yearWise ? [] : termPresetsFor(form.academicYear);

  const patchForm = (patch) => {
    setError('');
    setForm((f) => ({ ...f, ...patch }));
  };

  // For fields that also drive the suggested name and default dates.
  const update = (patch) => {
    setError('');
    setForm((f) => {
      const next = { ...f, ...patch };
      if (!nameTouched) next.name = suggestName(next, ownerName);
      const yearChanged = next.academicYear !== f.academicYear;
      const termChanged = next.semesterLabel !== f.semesterLabel;
      // A chosen preset moves with the academic year.
      const preset =
        yearChanged &&
        !termChanged &&
        termPresetsFor(f.academicYear).find((p) => p.startDate === f.startDate && p.endDate === f.endDate);
      if (preset) {
        const moved = termPresetsFor(next.academicYear).find((p) => p.key === preset.key);
        if (moved) Object.assign(next, { startDate: moved.startDate, endDate: moved.endDate });
      } else if (!datesTouched && (yearChanged || termChanged)) {
        Object.assign(next, typicalDatesForTerm(next.academicYear, next.semesterLabel));
      }
      return next;
    });
  };

  const setDate = (key) => (e) => {
    setDatesTouched(true);
    patchForm({ [key]: e?.target?.value ?? e });
  };

  const start = parseYmd(form.startDate);
  const end = parseYmd(form.endDate);
  const dateOrderBad = Boolean(start && end && end < start);
  const days = start && end && !dateOrderBad ? Math.round((end - start) / 86400000) + 1 : 0;

  const submit = () => {
    if (locked) return;
    const fail = (message) => setError(message);
    setError('');
    if (!form.branch.trim()) return fail('Select your degree or branch.');
    if (!form.semesterLabel.trim()) return fail('Select your semester, year, or trimester.');
    if (!form.section.trim()) return fail('Select your section or batch (or None).');
    if (!/^\d{4}-\d{2}$/.test(form.academicYear.trim())) return fail('Choose an academic year, such as 2026-27.');
    if (!start || !end) return fail('Pick a valid start date and end date.');
    if (dateOrderBad) return fail('The end date must be on or after the start date.');

    // Number('') is 0, so an empty box has to be caught on its own.
    const raw = form.targetPercentage.trim();
    const target = Number(raw);
    if (!raw || !Number.isFinite(target) || target < 0 || target > 100) {
      return fail('Enter a target between 0 and 100.');
    }

    onSubmit?.({
      name: form.name.trim() || suggested || form.semesterLabel.trim(),
      academicYear: form.academicYear.trim(),
      semesterLabel: form.semesterLabel.trim(),
      branch: form.branch.trim(),
      section: form.section.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      timezone: form.timezone.trim() || 'Asia/Kolkata',
      targetPercentage: target,
      ...(allowArchivePrevious ? { archivePrevious } : {}),
    });
  };

  const onSolid = dark ? DARK.onSolid : '#FFFFFF';
  const rowStyle = narrow ? st.column : st.row;
  const cell = narrow ? undefined : st.flex;

  return (
    <View style={st.form}>
      <Block icon={GraduationCap} title="Your class">
        <SearchSelect
          label="Degree / Branch"
          value={form.branch}
          onChange={(v) => update({ branch: v })}
          options={GENERAL_PROGRAM_OPTIONS}
          placeholder="Select degree or branch"
          searchPlaceholder="Search B.Tech, MBBS, BBA, BCA, B.Com, LLB..."
          required
          disabled={locked}
        />
        <View style={rowStyle}>
          <View style={cell}>
            <SearchSelect
              label="Semester / Year"
              value={form.semesterLabel}
              onChange={(v) => update({ semesterLabel: v })}
              options={GENERAL_TERM_OPTIONS}
              placeholder="Select term"
              searchPlaceholder="Search Sem 1-12, Year 1-6, Trimester 1-6..."
              required
              disabled={locked}
            />
          </View>
          <View style={cell}>
            <SearchSelect
              label="Section / Batch"
              value={form.section}
              onChange={(v) => update({ section: v })}
              options={GENERAL_SECTION_OPTIONS}
              placeholder="Select section"
              searchPlaceholder="Search A-Z, Batch 1-6, G1-G6, None..."
              required
              disabled={locked}
            />
          </View>
        </View>
      </Block>

      <Block icon={CalendarDays} title={yearWise ? 'Year dates' : 'Term dates'}>
        <SearchSelect
          label="Academic year"
          value={form.academicYear}
          onChange={(v) => update({ academicYear: v })}
          options={yearOptions}
          placeholder="Select academic year"
          searchPlaceholder="Search year (e.g. 2026-27)..."
          required
          disabled={locked}
        />
        {presets.length > 0 && (
          <View style={st.row}>
            {presets.map((p) => (
              <Chip
                key={p.key}
                label={p.label}
                selected={form.startDate === p.startDate && form.endDate === p.endDate}
                disabled={locked}
                onPress={() => {
                  setDatesTouched(false);
                  patchForm({ startDate: p.startDate, endDate: p.endDate });
                }}
              />
            ))}
          </View>
        )}
        <View style={rowStyle}>
          {/* No max on Starts, so a whole term can be moved later. */}
          <Field
            containerStyle={cell}
            label="Starts"
            type="date"
            value={form.startDate}
            onChange={setDate('startDate')}
            disabled={locked}
          />
          <Field
            containerStyle={cell}
            label="Ends"
            type="date"
            value={form.endDate}
            onChange={setDate('endDate')}
            min={form.startDate || undefined}
            disabled={locked}
          />
        </View>
        {dateOrderBad || days ? (
          <Text style={[st.note, { color: dateOrderBad ? colors.badFg : colors.muted }]}>
            {dateOrderBad
              ? 'The end date is before the start date.'
              : `${fmtDate(form.startDate)} to ${fmtDate(form.endDate)}, ${days} day${days === 1 ? '' : 's'}`}
          </Text>
        ) : null}
      </Block>

      <Block icon={SlidersHorizontal} title="Attendance target and name">
        <View style={st.row}>
          {TARGETS.map((t) => (
            <Chip
              key={t}
              label={`${t}%`}
              selected={!customTarget && Number(form.targetPercentage) === t}
              disabled={locked}
              onPress={() => {
                setCustomTarget(false);
                patchForm({ targetPercentage: String(t) });
              }}
            />
          ))}
          <Chip label="Other" selected={customTarget} disabled={locked} onPress={() => setCustomTarget(true)} />
        </View>
        {customTarget && (
          <AuthInput
            label="Custom target %"
            icon={Target}
            keyboardType="decimal-pad"
            maxLength={5}
            value={form.targetPercentage}
            onChangeText={(v) => patchForm({ targetPercentage: v.replace(',', '.').replace(/[^\d.]/g, '') })}
            editable={!locked}
            placeholder="75"
          />
        )}
        <AuthInput
          label="Setup name"
          icon={Tag}
          value={form.name}
          onChangeText={(v) => {
            setNameTouched(true);
            patchForm({ name: v });
          }}
          editable={!locked}
          placeholder={suggested || 'e.g. BBA Year 1'}
        />
        {nameTouched && suggested && form.name.trim() !== suggested ? (
          <Pressable
            onPress={() => {
              setNameTouched(false);
              patchForm({ name: suggested });
            }}
            disabled={locked}
            hitSlop={8}
            accessibilityRole="button"
            style={st.reset}
          >
            <RotateCcw size={13} color={colors.accent} />
            <Text style={[st.resetText, { color: colors.accent }]}>Use “{suggested}”</Text>
          </Pressable>
        ) : null}
      </Block>

      {allowArchivePrevious && (
        <Checkbox
          checked={archivePrevious}
          onChange={setArchivePrevious}
          disabled={locked}
          label="Archive my previous active setup for this class if one exists."
        />
      )}

      {error ? <Alert type="error">{error}</Alert> : null}

      <View style={st.row}>
        {onCancel ? (
          <Button variant="glass" onPress={onCancel} disabled={loading} style={st.flex}>
            Cancel
          </Button>
        ) : null}
        <Button onPress={submit} loading={loading} disabled={locked} style={st.submit}>
          <Check size={16} color="#FFFFFF" /> {loading ? 'Saving…' : submitLabel}
        </Button>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  form: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: 10 },
  block: { borderRadius: 16, padding: 12, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 14, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  column: { gap: 8 },
  flex: { flex: 1 },
  chip: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  note: { fontSize: 12 },
  reset: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2 },
  resetText: { flex: 1, fontSize: 12.5, fontWeight: '600' },
  submit: { flex: 2 },
  submitText: { fontSize: 14, fontWeight: '700' },
});