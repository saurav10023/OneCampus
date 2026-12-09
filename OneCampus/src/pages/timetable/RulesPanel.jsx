import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert as RNAlert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CalendarPlus, Pencil, Power, Trash2 } from 'lucide-react-native';
import { rulesApi, subjectsApi, errMsg, toDateInput } from '@/api/endpoints';
import { WEEKDAYS } from '@/lib/dates';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageSpinner,
  Warnings,
} from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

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
  const { colors } = useThemeTokens();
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

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([
        rulesApi.list(setupId),
        subjectsApi.list(setupId, { limit: 100, isActive: true }),
      ]);
      setRules(r);
      setSubjects(s.subjects || []);
    } catch (e) {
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
    try {
      setResult(await rulesApi.update(setupId, rule._id, { isActive: !rule.isActive }));
      await load();
      onChanged?.();
    } catch (e) {
      setError(errMsg(e, 'Could not update the class'));
    }
  };

  const remove = async (rule) => {
    try {
      const impact = await rulesApi.deleteImpact(setupId, rule._id);
      const recorded = impact?.recordedClasses || 0;
      const text = recorded
        ? `This removes ${impact.classes} classes, ${recorded} of them with attendance already recorded. This cannot be undone. Tip: switching the class off keeps your history.\n\nDelete anyway?`
        : `Delete this weekly class and its ${impact?.classes ?? 0} generated classes?`;

      RNAlert.alert('Delete weekly class?', text, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setResult(await rulesApi.remove(setupId, rule._id, true));
              await load();
              onChanged?.();
            } catch (err) {
              setError(errMsg(err, 'Could not delete the class'));
            }
          },
        },
      ]);
    } catch (e) {
      setError(errMsg(e, 'Could not delete the class'));
    }
  };

  if (loading) return <PageSpinner />;

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.topRow}>
        <Text style={[styles.countText, { color: colors.muted }]}>
          {rules.length} weekly class{rules.length === 1 ? '' : 'es'}
        </Text>
        {!readOnly ? (
          <Button size="sm" onPress={() => openForm(null)} disabled={subjects.length === 0}>
            <CalendarPlus size={15} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Add weekly class</Text>
          </Button>
        ) : null}
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}
      <Warnings data={result} />

      {subjects.length === 0 && !readOnly ? (
        <Alert type="warning">
          Add at least one subject (Setups &gt; open your setup &gt; Subjects) before creating weekly classes.
        </Alert>
      ) : null}

      {rules.length === 0 ? (
        <EmptyState
          icon={CalendarPlus}
          title="No weekly classes yet"
          text="Add your recurring slots once; every class for the semester is generated for you."
        />
      ) : (
        ORDER.filter((d) => byDay[d]?.length).map((d) => (
          <View key={d} style={{ gap: 8 }}>
            <Text style={[styles.dayHeading, { color: colors.body }]}>{WEEKDAYS[d]}</Text>
            <View style={{ gap: 10 }}>
              {byDay[d].map((r) => (
                <Card
                  key={r._id}
                  style={[styles.ruleCard, r.isActive === false ? { opacity: 0.6 } : null]}
                >
                  <View style={styles.ruleTop}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.badges}>
                        <Text style={[styles.ruleTitle, { color: colors.ink }]}>
                          {r.subjectId?.name || 'Subject'}
                        </Text>
                        {r.classType ? <Badge>{r.classType}</Badge> : null}
                        {r.group ? <Badge tone="brand">{r.group}</Badge> : null}
                        {r.origin === 'official' ? <Badge tone="green">Official</Badge> : null}
                        {r.isActive === false ? <Badge tone="amber">Off</Badge> : null}
                      </View>
                      <Text style={[styles.ruleMeta, { color: colors.muted }]}>
                        {r.startTime}-{r.endTime}
                        {r.room ? ` - ${r.room}` : ''}
                        {r.professor ? ` - ${r.professor}` : ''}
                      </Text>
                    </View>

                    {!readOnly ? (
                      <View style={styles.actions}>
                        <TouchableOpacity
                          onPress={() => toggleActive(r)}
                          accessibilityLabel={r.isActive === false ? 'Turn on' : 'Turn off'}
                          style={styles.iconBtn}
                        >
                          <Power size={16} color={colors.body} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => openForm(r)}
                          accessibilityLabel="Edit"
                          style={styles.iconBtn}
                        >
                          <Pencil size={16} color={colors.body} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => remove(r)}
                          accessibilityLabel="Delete"
                          style={styles.iconBtn}
                        >
                          <Trash2 size={16} color={colors.badFg} />
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                </Card>
              ))}
            </View>
          </View>
        ))
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add weekly class' : 'Edit weekly class'}
      >
        <View style={{ gap: 12 }}>
          {formError ? <Alert type="error">{formError}</Alert> : null}

          {editing !== 'new' && editing?.origin === 'official' ? (
            <Alert type="info">
              This class comes from your CR's schedule. Changing the subject, day, time, dates, type or group makes it your own copy, and CR updates to it will stop. Changing only the room or professor keeps it linked.
            </Alert>
          ) : null}

          {overlap ? (
            <Alert type="warning">
              <View style={{ gap: 8 }}>
                {overlap.map((w, i) => (
                  <Text key={i} style={{ color: colors.warnFg, fontSize: 13 }}>
                    {w}
                  </Text>
                ))}
                <Button size="sm" variant="glass" loading={saving} onPress={() => submit(true)}>
                  Save anyway
                </Button>
              </View>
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
            <View style={{ flex: 1 }}>
              <Field label="Start" type="time" value={form.startTime} onChangeText={set('startTime')} required />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="End" type="time" value={form.endTime} onChangeText={set('endTime')} required />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Field as="select" label="Type" value={form.classType} onChangeText={set('classType')}>
                {CLASS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Field>
            </View>
            <View style={{ flex: 1 }}>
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
            <View style={{ flex: 1 }}>
              <Field label="Room" value={form.room} onChangeText={set('room')} placeholder="LH-201" />
            </View>
            <View style={{ flex: 1 }}>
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
            <View style={{ flex: 1 }}>
              <Field
                label="Runs from"
                type="date"
                value={form.effectiveStartDate}
                onChangeText={set('effectiveStartDate')}
                required
              />
            </View>
            <View style={{ flex: 1 }}>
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

          <Button onPress={() => submit(false)} loading={saving && !overlap}>
            {editing === 'new' ? 'Add class' : 'Save changes'}
          </Button>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  countText: {
    fontSize: 13.5,
  },
  dayHeading: {
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
  ruleCard: {
    padding: 14,
  },
  ruleTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  ruleTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  ruleMeta: {
    fontSize: 13,
    marginTop: 4,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
});

export default RulesPanel;
