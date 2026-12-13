import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert as RNAlert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarPlus, Pencil, Power, RefreshCw, Trash2 } from 'lucide-react-native';
import { rulesApi, subjectsApi, errMsg, toDateInput } from '@/api/endpoints';
import { WEEKDAYS } from '@/lib/dates';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Field,
  Modal,
  PageSpinner,
  Warnings,
} from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

/* ───────── Glass theme (same as Calendar) ───────── */
const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.11)';
const RIM = 'rgba(255,255,255,0.20)';
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';
const alpha = (c, a, fallback) => {
  const m = typeof c === 'string' && /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const tint = (color, dark) => ({
  backgroundColor: alpha(color, dark ? 0.16 : 0.1, dark ? LINE : '#F1F5F9'),
  borderWidth: HAIR,
  borderColor: alpha(color, dark ? 0.4 : 0.26, dark ? LINE : 'rgba(15,23,42,0.08)'),
});
const tile = (colors, dark) => ({
  backgroundColor: dark ? 'rgba(255,255,255,0.065)' : colors.surface,
  borderWidth: HAIR,
  borderColor: dark ? LINE : colors.line,
  ...(dark ? { borderTopColor: RIM } : {}),
});
const solidOf = (colors, dark) => (dark ? SOLID : colors.accent);
const onSolidOf = (dark) => (dark ? ON_SOLID : '#FFFFFF');

const CLASS_TYPES = ['lecture', 'lab', 'tutorial'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

const blank = (setup) => ({
  subjectId: '',
  weekday: '1',
  startTime: '09:00',
  endTime: '10:00',
  classType: 'lecture',
  group: '',
  professor: '',
  room: '',
  attendanceUnits: '1',
  effectiveStartDate: toDateInput(setup.startDate),
  effectiveEndDate: toDateInput(setup.endDate),
  effectiveFrom: '',
});

const isOverlapConflict = (e) =>
  e?.response?.status === 409 &&
  (e.response.data?.errors || []).some((x) => /confirmOverlap/i.test(String(x)));

const RulesPanel = ({ setup, onChanged }) => {
  const { colors, dark } = useThemeTokens();
  const setupId = setup._id;
  const readOnly = setup.status === 'archived';

  const [rules, setRules] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(() => blank(setup));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [overlap, setOverlap] = useState(null);
  const [busyId, setBusyId] = useState(null); // class being switched or deleted
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([
        rulesApi.list(setupId),
        subjectsApi.list(setupId, { limit: 100, isActive: true }),
      ]);
      setRules(r);
      setSubjects(s.subjects || []);
      setError('');
      setLoadFailed(false);
    } catch (e) {
      setLoadFailed(true);
      setError(errMsg(e, 'Could not load weekly classes'));
    } finally {
      setLoading(false);
    }
  }, [setupId]);

  useEffect(() => {
    load();
  }, [load]);

  const byDay = useMemo(() => {
    const map = {};
    (rules || []).forEach((r) => {
      (map[r.weekday] = map[r.weekday] || []).push(r);
    });
    Object.values(map).forEach((l) => l.sort((a, b) => a.startTime.localeCompare(b.startTime)));
    return map;
  }, [rules]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const openForm = (rule) => {
    setOverlap(null);
    setFormError('');
    setEditing(rule || 'new');
    setForm(
      rule
        ? {
            subjectId: rule.subjectId?._id || rule.subjectId || '',
            weekday: String(rule.weekday),
            startTime: rule.startTime,
            endTime: rule.endTime,
            classType: rule.classType || 'lecture',
            group: rule.group || '',
            professor: rule.professor || '',
            room: rule.room || '',
            attendanceUnits: String(rule.attendanceUnits ?? 1),
            effectiveStartDate: toDateInput(rule.effectiveStartDate) || toDateInput(setup.startDate),
            effectiveEndDate: toDateInput(rule.effectiveEndDate) || toDateInput(setup.endDate),
            effectiveFrom: '',
          }
        : blank(setup)
    );
  };

  const submit = async (confirmOverlap = false) => {
    setFormError('');
    if (form.endTime <= form.startTime) return setFormError('End time must be after the start time.');
    if (!form.subjectId) return setFormError('Choose a subject.');

    const body = {
      subjectId: form.subjectId,
      weekday: Number(form.weekday),
      startTime: form.startTime,
      endTime: form.endTime,
      classType: form.classType,
      group: form.group.trim() || null,
      professor: form.professor.trim(),
      room: form.room.trim(),
      attendanceUnits: Number(form.attendanceUnits) || 1,
      effectiveStartDate: form.effectiveStartDate,
      effectiveEndDate: form.effectiveEndDate,
      confirmOverlap,
    };
    if (editing !== 'new' && form.effectiveFrom) body.effectiveFrom = form.effectiveFrom;

    setSaving(true);
    try {
      const data =
        editing === 'new'
          ? await rulesApi.create(setupId, body)
          : await rulesApi.update(setupId, editing._id, body);
      setResult(data);
      setEditing(null);
      setOverlap(null);
      await load();
      onChanged?.();
    } catch (e) {
      if (!confirmOverlap && isOverlapConflict(e)) {
        const lines = (e.response.data.errors || []).filter((x) => !/confirmOverlap/i.test(String(x)));
        setOverlap(lines.length ? lines : [e.response.data?.message || 'This class overlaps another one.']);
      } else {
        setOverlap(null);
        setFormError(errMsg(e, 'Could not save the class'));
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (rule) => {
    setBusyId(rule._id);
    setError('');
    try {
      setResult(await rulesApi.update(setupId, rule._id, { isActive: rule.isActive === false }));
      await load();
      onChanged?.();
    } catch (e) {
      setError(errMsg(e, 'Could not update the class'));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (rule) => {
    try {
      const impact = await rulesApi.deleteImpact(setupId, rule._id);
      const recorded = impact?.recordedClasses || 0;
      const text = recorded
        ? `This removes ${impact.classes} classes, ${recorded} of them with attendance already recorded. This cannot be undone. Tip: switching the class off keeps your history.\n\nDelete anyway?`
        : `Delete this weekly class and its ${impact?.classes ?? 0} generated classes?`;

      const doDelete = async () => {
        setBusyId(rule._id);
        setError('');
        try {
          setResult(await rulesApi.remove(setupId, rule._id, true));
          await load();
          onChanged?.();
        } catch (err) {
          setError(errMsg(err, 'Could not delete the class'));
        } finally {
          setBusyId(null);
        }
      };

      // React Native Web's Alert.alert does nothing, so the browser needs its own confirm.
      if (Platform.OS === 'web') {
        if (window.confirm(text)) await doDelete();
        return;
      }
      RNAlert.alert('Delete weekly class?', text, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    } catch (e) {
      setError(errMsg(e, 'Could not delete the class'));
    }
  };

  if (loading) return <PageSpinner />;

  return (
    <View style={{ gap: 8 }}>
      <View style={styles.topRow}>
        <Text style={[styles.countText, { color: colors.muted }]}>
          {rules.length} weekly class{rules.length === 1 ? '' : 'es'}
        </Text>
        {!readOnly ? (
          <Pressable
            onPress={() => openForm(null)}
            disabled={subjects.length === 0}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.addBtn,
              { backgroundColor: solidOf(colors, dark), opacity: subjects.length === 0 ? 0.5 : pressed ? 0.85 : 1 },
            ]}
          >
            <CalendarPlus size={15} color={onSolidOf(dark)} />
            <Text style={[styles.addBtnText, { color: onSolidOf(dark) }]}>Add weekly class</Text>
          </Pressable>
        ) : null}
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}
      <Warnings data={result} />

      {subjects.length === 0 && !readOnly ? (
        <Alert type="warning">
          Add at least one subject (Setups &gt; open your setup &gt; Subjects) before creating weekly classes.
        </Alert>
      ) : null}

      {loadFailed ? (
        <Button variant="glass" onPress={load}>
          <RefreshCw size={16} color={colors.ink} />
          <Text style={[styles.actionText, { color: colors.ink }]}>Try again</Text>
        </Button>
      ) : null}

      {loadFailed && rules.length === 0 ? null : rules.length === 0 ? (
        <EmptyState
          icon={CalendarPlus}
          title="No weekly classes yet"
          text="Add your recurring slots once; every class for the semester is generated for you."
        />
      ) : (
        ORDER.filter((d) => byDay[d]?.length).map((d) => (
          <View key={d} style={{ gap: 6 }}>
            <Text style={[styles.dayHeading, { color: colors.muted }]}>{String(WEEKDAYS[d]).toUpperCase()}</Text>
            {byDay[d].map((r) => {
              const hue = r.subjectId?.color || (colors.accentInk || colors.accent);
              const meta = [r.room, r.professor].filter(Boolean).join(' · ');
              return (
                <View key={r._id} style={[styles.ruleRow, tint(hue, dark), r.isActive === false && { opacity: 0.6 }]}>
                  <View style={[styles.ruleEdge, { backgroundColor: hue }]} />
                  <View style={styles.timeBox}>
                    <Text style={[styles.timeStart, { color: colors.ink }]}>{r.startTime}</Text>
                    <Text style={[styles.timeEnd, { color: colors.muted }]}>{r.endTime}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <Text style={[styles.ruleTitle, { color: colors.ink }]}>{r.subjectId?.name || 'Subject'}</Text>
                    {meta ? <Text style={[styles.ruleMeta, { color: colors.body }]}>{meta}</Text> : null}
                    <View style={styles.bottomRow}>
                      <View style={styles.badges}>
                        {r.classType ? <Badge>{`${r.classType.charAt(0).toUpperCase()}${r.classType.slice(1)}`}</Badge> : null}
                        {r.group ? <Badge tone="brand">{r.group}</Badge> : null}
                        {r.origin === 'official' ? <Badge tone="green">Official</Badge> : null}
                        {r.isActive === false ? <Badge tone="amber">Off</Badge> : null}
                      </View>
                      {!readOnly ? (
                        <View style={styles.actions}>
                          {[
                            { label: r.isActive === false ? 'Turn on' : 'Turn off', icon: Power, onPress: () => toggleActive(r), color: colors.body, busy: true },
                            { label: 'Edit', icon: Pencil, onPress: () => openForm(r), color: colors.body },
                            { label: 'Delete', icon: Trash2, onPress: () => remove(r), color: colors.badFg, busy: true },
                          ].map(({ label, icon: Icon, onPress, color, busy }) => (
                            <Pressable
                              key={label}
                              onPress={onPress}
                              disabled={busy && busyId === r._id}
                              accessibilityRole="button"
                              accessibilityLabel={label}
                              hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                              style={({ pressed }) => [
                                styles.iconBtn,
                                tile(colors, dark),
                                pressed && { opacity: 0.72 },
                                busy && busyId === r._id && { opacity: 0.4 },
                              ]}
                            >
                              <Icon size={16} color={color} />
                            </Pressable>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        ))
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add weekly class' : 'Edit weekly class'}
      >
        <View style={{ gap: 12 }}>
          {editing !== 'new' && editing?.origin === 'official' ? (
            <Alert type="info">
              This class comes from your CR's schedule. Changing the subject, day, time, dates, type or group makes it your own copy, and CR updates to it will stop. Changing only the room or professor keeps it linked.
            </Alert>
          ) : null}

          <Field as="select" label="Subject" value={form.subjectId} onChangeText={set('subjectId')} required>
            <option value="">Choose a subject...</option>
            {subjects.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
                {s.code ? ` (${s.code})` : ''}
              </option>
            ))}
          </Field>

          <Field as="select" label="Day" value={form.weekday} onChangeText={set('weekday')}>
            {ORDER.map((d) => (
              <option key={d} value={String(d)}>
                {WEEKDAYS[d]}
              </option>
            ))}
          </Field>

          <View style={styles.row2}>
            <View style={styles.col}>
              <Field label="Start" type="time" value={form.startTime} onChangeText={set('startTime')} required />
            </View>
            <View style={styles.col}>
              <Field label="End" type="time" value={form.endTime} onChangeText={set('endTime')} required />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={styles.col}>
              <Field as="select" label="Type" value={form.classType} onChangeText={set('classType')}>
                {CLASS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {`${t.charAt(0).toUpperCase()}${t.slice(1)}`}
                  </option>
                ))}
              </Field>
            </View>
            <View style={styles.col}>
              <Field
                label="Units"
                type="number"
                value={form.attendanceUnits}
                onChangeText={set('attendanceUnits')}
                hint="A 2-hour lab is often 2 units."
              />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={styles.col}>
              <Field label="Room" value={form.room} onChangeText={set('room')} placeholder="LH-201" />
            </View>
            <View style={styles.col}>
              <Field label="Professor" value={form.professor} onChangeText={set('professor')} placeholder="Dr. Sharma" />
            </View>
          </View>

          <Field
            label="Group or batch (optional)"
            value={form.group}
            onChangeText={set('group')}
            placeholder="lab-b1"
          />

          <View style={styles.row2}>
            <View style={styles.col}>
              <Field
                label="Runs from"
                type="date"
                value={form.effectiveStartDate}
                onChangeText={set('effectiveStartDate')}
                required
              />
            </View>
            <View style={styles.col}>
              <Field
                label="Runs until"
                type="date"
                value={form.effectiveEndDate}
                onChangeText={set('effectiveEndDate')}
                required
              />
            </View>
          </View>

          {editing !== 'new' ? (
            <Field
              label="Apply changes from (optional)"
              type="date"
              value={form.effectiveFrom}
              onChangeText={set('effectiveFrom')}
              hint="Defaults to today. Past classes and attendance are never changed."
            />
          ) : null}

          {formError ? <Alert type="error">{formError}</Alert> : null}

          {overlap ? (
            <Alert type="warning">
              <View style={{ gap: 8 }}>
                {overlap.map((w, i) => (
                  <Text key={i} style={{ color: colors.warnInk || colors.warnFg, fontSize: 13 }}>
                    {w}
                  </Text>
                ))}
                <Button size="sm" variant="glass" loading={saving} onPress={() => submit(true)}>
                  Save anyway
                </Button>
              </View>
            </Alert>
          ) : null}

          <Button onPress={() => submit(false)} loading={saving && !overlap} disabled={saving}>
            {editing === 'new' ? 'Add class' : 'Save changes'}
          </Button>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  countText: { fontSize: 15, fontWeight: '800', letterSpacing: -0.3 },
  dayHeading: { fontSize: 12, fontWeight: '800', letterSpacing: 0.7, paddingHorizontal: 4, marginTop: 4 },
  badges: { flex: 1, minWidth: 110, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  ruleTitle: { fontSize: 14, fontWeight: '700' },
  ruleMeta: { fontSize: 12.5 },
  actions: { flexDirection: 'row', gap: 5, flexShrink: 0 },
  iconBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 36, paddingHorizontal: 12, borderRadius: 10 },
  addBtnText: { fontSize: 13, fontWeight: '700' },
  actionText: { fontSize: 14, fontWeight: '600' },
  ruleRow: { borderRadius: 12, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8, paddingLeft: 12, paddingRight: 8 },
  ruleEdge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  timeBox: { minWidth: 46, alignItems: 'flex-end' },
  timeStart: { fontSize: 13, fontWeight: '800' },
  timeEnd: { fontSize: 12 },
  bottomRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 },
  row2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  col: { flex: 1, minWidth: 130 },
});

export default RulesPanel;