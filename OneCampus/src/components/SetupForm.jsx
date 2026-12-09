import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CalendarDays, Check, ChevronDown, RotateCcw } from 'lucide-react-native';
import { Alert, Button, Checkbox, Field } from './Ui';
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
const fmtDateLocal = (s) => {
  const dt = parseYmd(s);
  if (!dt) return '';
  try {
    return dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return s;
  }
};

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

const ChoiceSelect = ({ label, value, options, onChange, disabled, hint }) => (
  <Field as="select" label={label} value={value} onChange={onChange} disabled={disabled} hint={hint}>
    <option value="">Select {label.toLowerCase()}</option>
    {options.map((o) => (
      <option key={o} value={o}>
        {o}
      </option>
    ))}
  </Field>
);

const Chips = ({ label, value, options, onChange, disabled }) => {
  const { colors } = useThemeTokens();
  return (
    <View>
      <Text style={{ fontSize: 13, fontWeight: '500', color: colors.body, marginBottom: 6 }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => {
          const on = value === o;
          return (
            <Pressable
              key={o}
              disabled={disabled}
              onPress={() => onChange(o)}
              style={{
                height: 44,
                minWidth: 54,
                paddingHorizontal: 14,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: on ? colors.accent : colors.line,
                backgroundColor: on ? colors.accent : colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: disabled ? 0.6 : 1,
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: '600', color: on ? '#fff' : colors.body }}>{o}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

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

  const classPrefilled = Boolean(build(initial).branch && build(initial).section);
  const [editClass, setEditClass] = useState(false);
  const [showMore, setShowMore] = useState(false);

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

  const set = (k) => (e) => update({ [k]: e.target.value });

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

  const submit = () => {
    setError('');
    if (!form.academicYear || !form.semesterLabel || !form.branch || !form.section) {
      setError('Choose the academic year, semester, branch and section.');
      return;
    }
    if (!form.startDate || !form.endDate || form.endDate < form.startDate) {
      setError('End date must be on or after the start date.');
      return;
    }
    const target = Number(form.targetPercentage);
    if (form.targetPercentage === '' || !(target >= 0 && target <= 100)) {
      setError('Target attendance must be between 0 and 100.');
      return;
    }
    const name = form.name.trim() || suggested;
    if (!name) {
      setError('Give your setup a name.');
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

  return (
    <View style={{ gap: 20 }}>
      <Alert type="error">{error}</Alert>

      {classPrefilled && !editClass ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            borderRadius: 14,
            backgroundColor: colors.inset,
            paddingHorizontal: 16,
            paddingVertical: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, color: colors.muted }}>Your class</Text>
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>
              {form.branch} Section {form.section}
            </Text>
          </View>
          <Pressable onPress={() => setEditClass(true)} disabled={disabled} style={{ paddingHorizontal: 10, paddingVertical: 8 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.accentSoft }}>Change</Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          <ChoiceSelect label="Branch" value={form.branch} options={branches} onChange={set('branch')} disabled={disabled} />
          <ChoiceSelect label="Section" value={form.section} options={sections} onChange={set('section')} disabled={disabled} />
        </View>
      )}

      <View style={{ gap: 14 }}>
        <Chips label="Semester" value={form.semesterLabel} options={semesters} onChange={(v) => update({ semesterLabel: v })} disabled={disabled} />
        <ChoiceSelect label="Academic year" value={form.academicYear} options={years} onChange={set('academicYear')} disabled={disabled} />
      </View>

      <View style={{ borderRadius: 14, backgroundColor: colors.inset, padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.brandBg, alignItems: 'center', justifyContent: 'center' }}>
            <CalendarDays size={16} color={colors.accentSoft} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Semester dates</Text>
            <Text style={{ fontSize: 12.5, color: colors.muted }}>Classes are counted only between these two days.</Text>
          </View>
        </View>

        {presets.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {presets.map((p) => {
              const on = form.startDate === p.startDate && form.endDate === p.endDate;
              return (
                <Pressable
                  key={p.key}
                  disabled={disabled}
                  onPress={() => applyPreset(p)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    height: 40,
                    paddingHorizontal: 14,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: on ? colors.accent : colors.line,
                    backgroundColor: on ? colors.accent : colors.surface,
                  }}
                >
                  {on && <Check size={14} color="#FFFFFF" />}
                  <Text style={{ fontSize: 13, fontWeight: '600', color: on ? '#FFFFFF' : colors.body }}>
                    {p.label}{' '}
                    <Text style={{ fontWeight: '400', color: on ? 'rgba(255,255,255,0.8)' : colors.muted }}>{p.sub}</Text>
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Field
            containerStyle={{ flex: 1 }}
            label="Starts"
            type="date"
            value={form.startDate}
            onChange={setDate('startDate')}
            max={form.endDate || undefined}
            disabled={disabled}
          />
          <Field
            containerStyle={{ flex: 1 }}
            label="Ends"
            type="date"
            value={form.endDate}
            onChange={setDate('endDate')}
            min={form.startDate || undefined}
            disabled={disabled}
          />
        </View>

        {dateOrderBad ? (
          <Text style={{ fontSize: 13, color: colors.badFg }}>
            The end date is before the start date. Swap them or pick a later end date.
          </Text>
        ) : days ? (
          <Text style={{ fontSize: 13, color: colors.body }}>
            {fmtDateLocal(form.startDate)} to {fmtDateLocal(form.endDate)}, about{' '}
            <Text style={{ fontWeight: '700', color: colors.ink }}>{weeks} weeks</Text>.
          </Text>
        ) : (
          <Text style={{ fontSize: 13, color: colors.muted }}>Pick the first and last day of your semester.</Text>
        )}

        {!datesTouched && form.startDate ? (
          <Text style={{ fontSize: 12.5, color: colors.muted }}>
            These are typical dates for this term. Change them to match your college calendar.
          </Text>
        ) : null}
      </View>

      <View>
        <Text style={{ fontSize: 13, fontWeight: '500', color: colors.body, marginBottom: 6 }}>Attendance target</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TARGETS.map((t) => {
            const on = Number(form.targetPercentage) === t && form.targetPercentage !== '';
            return (
              <Pressable
                key={t}
                disabled={disabled}
                onPress={() => setForm((f) => ({ ...f, targetPercentage: String(t) }))}
                style={{
                  height: 44,
                  paddingHorizontal: 16,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: on ? colors.accent : colors.line,
                  backgroundColor: on ? colors.accent : colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: on ? '#fff' : colors.body }}>{t}%</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 8 }}>
          Most colleges ask for 75%. Use More options for another value.
        </Text>
      </View>

      <View>
        <Field
          label="Setup name"
          value={form.name}
          onChangeText={onName}
          placeholder={suggested || 'e.g. Sem 5 Autumn'}
          hint={
            nameTouched
              ? undefined
              : suggested
                ? 'Made from your details. It updates when you change the semester, and you can rename it.'
                : 'Choose your class and semester and we will suggest a name.'
          }
          disabled={disabled}
        />
        {nameTouched && suggested && form.name.trim() !== suggested && (
          <Pressable
            onPress={useSuggestedName}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingVertical: 6 }}
          >
            <RotateCcw size={14} color={colors.accentSoft} />
            <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.accentSoft }}>Use "{suggested}"</Text>
          </Pressable>
        )}
      </View>

      <Text style={{ fontSize: 12.5, color: colors.muted }}>
        Academic year, semester, branch and section decide which official schedule you can join, so pick the same ones your CR used.
      </Text>

      <View>
        <Pressable
          onPress={() => setShowMore((s) => !s)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 }}
        >
          <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.body }}>More options</Text>
          <ChevronDown size={16} color={colors.body} style={{ transform: [{ rotate: showMore ? '180deg' : '0deg' }] }} />
        </Pressable>
        {showMore && (
          <View style={{ gap: 14, marginTop: 8 }}>
            <Field
              label="Target attendance %"
              type="number"
              value={form.targetPercentage}
              onChangeText={(v) => update({ targetPercentage: v })}
              disabled={disabled}
            />
            <Field
              label="Timezone"
              value={form.timezone}
              onChangeText={(v) => update({ timezone: v })}
              hint="e.g. Asia/Kolkata"
              disabled={disabled}
            />
          </View>
        )}
      </View>

      {allowArchivePrevious && (
        <Checkbox
          checked={archivePrevious}
          onChange={setArchivePrevious}
          label="Archive my previous active setup for this class if one exists."
        />
      )}

      <Button loading={loading} disabled={disabled} onPress={submit}>
        {submitLabel}
      </Button>
    </View>
  );
};

export default SetupForm;
