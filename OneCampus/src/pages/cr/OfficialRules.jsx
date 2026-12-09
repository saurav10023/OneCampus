import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CalendarPlus, ChevronDown, ChevronUp, Plus, X } from 'lucide-react-native';
import { officialSchedulesApi, errMsg, toDateInput } from '@/api/endpoints';
import { WEEKDAYS } from '@/lib/dates';
import { isWithdrawn } from '@/lib/prompt';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PageSpinner,
  fmtDate,
} from '@/components/Ui';
import {
  FormLabel,
  FormModal,
  RowActions,
  shortOf,
  useNoteDialog,
} from '@/components/FormKit';
import { useThemeTokens } from '@/styles/darkTheme';

const CLASS_TYPES = ['lecture', 'lab', 'tutorial'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

const idOf = (x) => x?._id || x?.id;
const keyOf = (s) => s.key || idOf(s);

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

const Row = ({ r, name, readOnly, showDate, onEdit, onToggle, colors }) => {
  const w = isWithdrawn(r);
  const meta = [showDate && fmtDate(r.effectiveStartDate), r.room, r.professor].filter(Boolean);
  return (
    <View
      style={[
        styles.rowBox,
        { backgroundColor: colors.inset },
        w ? { opacity: 0.6 } : null,
      ]}
    >
      <View style={styles.timeCol}>
        <Text style={[styles.startTime, { color: colors.ink }]}>{r.startTime}</Text>
        <Text style={[styles.endTime, { color: colors.muted }]}>{r.endTime}</Text>
      </View>
      <View style={[styles.sep, { backgroundColor: colors.line }]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.titleRow}>
          <Text style={[styles.rowName, { color: colors.ink }]}>{name}</Text>
          {r.classType ? <Badge>{r.classType}</Badge> : null}
          {r.group ? <Badge tone="brand">{r.group}</Badge> : null}
          {w ? <Badge tone="amber">Withdrawn</Badge> : null}
        </View>
        {meta.length > 0 ? (
          <Text style={[styles.rowMeta, { color: colors.muted }]}>{meta.join(' · ')}</Text>
        ) : null}
      </View>
      {!readOnly ? (
        <RowActions withdrawn={w} onEdit={() => onEdit(r)} onToggle={() => onToggle(r)} />
      ) : null}
    </View>
  );
};

const DayGroup = ({ title, count, shorts, today, open, onToggle, children, colors }) => (
  <Card style={styles.dayCard}>
    <TouchableOpacity onPress={onToggle} activeOpacity={0.75} style={styles.dayTrigger}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.titleRow}>
          <Text style={[styles.dayTitle, { color: colors.ink }]}>{title}</Text>
          {today ? <Badge tone="green">Today</Badge> : null}
          <Text style={[styles.dayCount, { color: colors.muted }]}>
            {count} class{count === 1 ? '' : 'es'}
          </Text>
        </View>
        {shorts.length > 0 ? (
          <View style={styles.shortsRow}>
            {shorts.slice(0, 6).map((x) => (
              <Badge key={x} tone="brand">
                {x}
              </Badge>
            ))}
            {shorts.length > 6 ? <Badge>+{shorts.length - 6}</Badge> : null}
          </View>
        ) : null}
      </View>
      {open ? (
        <ChevronUp size={18} color={colors.faint} />
      ) : (
        <ChevronDown size={18} color={colors.faint} />
      )}
    </TouchableOpacity>
    {open ? <View style={styles.dayBody}>{children}</View> : null}
  </Card>
);

const OfficialRules = ({ schedule, scheduleId: scheduleIdProp, readOnly, onChanged }) => {
  const { colors } = useThemeTokens();
  const scheduleId = scheduleIdProp || idOf(schedule);
  const api = officialSchedulesApi.rules;

  const [rules, setRules] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blankShared);
  const [slots, setSlots] = useState([blankSlot]);
  const [initial, setInitial] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [ask, noteDialog] = useNoteDialog();
  const [openDays, setOpenDays] = useState(null);

  const load = useCallback(async () => {
    if (!scheduleId) return;
    try {
      const [r, s] = await Promise.all([
        api.list(scheduleId),
        officialSchedulesApi.subjects.list(scheduleId),
      ]);
      setRules(r);
      setSubjects(s.filter((x) => !isWithdrawn(x)));
      setError('');
    } catch (e) {
      setError(errMsg(e, 'Could not load classes'));
    } finally {
      setLoading(false);
    }
  }, [scheduleId, api]);

  useEffect(() => {
    load();
  }, [load]);

  const { nameOf, shortOfRule } = useMemo(() => {
    const names = {};
    const codes = {};
    subjects.forEach((s) => {
      [keyOf(s), idOf(s)].forEach((k) => {
        names[k] = s.name;
        codes[k] = s.code;
      });
    });
    const ref = (r) => r.subjectKey?._id || r.subjectKey;
    const getName = (r) => r.subjectName || r.subject?.name || names[ref(r)] || 'Subject';
    const getShort = (r) =>
      shortOf(getName(r), codes[ref(r)] || r.subject?.code || r.subjectCode);
    return { nameOf: getName, shortOfRule: getShort };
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

  const open = (r) => {
    let f = blankShared;
    let s = [blankSlot];
    if (r) {
      f = {
        subjectKey: r.subjectKey?._id || r.subjectKey || '',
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
        await api.update(scheduleId, idOf(editing), buildBody(slots[0], { isEdit: true }));
        setEditing(null);
        await load();
        onChanged?.();
        return;
      }

      const failed = [];
      let created = 0;
      for (let i = 0; i < slots.length; i++) {
        try {
          await api.create(scheduleId, buildBody(slots[i]));
          created++;
        } catch (err) {
          failed.push({ slot: slots[i], message: errMsg(err, 'failed') });
        }
      }
      if (created > 0) {
        await load();
        onChanged?.();
      }
      if (failed.length === 0) {
        setEditing(null);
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
        await load();
        onChanged?.();
      },
    });
  };

  if (loading) return <PageSpinner />;

  const weekly = rules.filter((r) => r.entryType !== 'makeup');
  const makeups = rules.filter((r) => r.entryType === 'makeup');
  const dayGroups = ORDER.filter((d) => weekly.some((r) => r.weekday === d)).map((d) => ({
    key: d,
    title: WEEKDAYS[d],
    rows: weekly
      .filter((r) => r.weekday === d)
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
  }));
  const groupsList = [
    ...dayGroups,
    ...(makeups.length
      ? [
          {
            key: 'makeup',
            title: 'Makeup classes',
            makeup: true,
            rows: [...makeups].sort(
              (a, b) =>
                String(a.effectiveStartDate).localeCompare(String(b.effectiveStartDate)) ||
                a.startTime.localeCompare(b.startTime)
            ),
          },
        ]
      : []),
  ];
  const todayKey = new Date().getDay();
  const defaultKey = dayGroups.some((g) => g.key === todayKey) ? todayKey : groupsList[0]?.key;
  const isOpen = (k) => (openDays ? Boolean(openDays[k]) : k === defaultKey);
  const toggleDay = (k) =>
    setOpenDays((cur) => {
      const base = cur || { [defaultKey]: true };
      return { ...base, [k]: !base[k] };
    });
  const allOpen = groupsList.length > 0 && groupsList.every((g) => isOpen(g.key));
  const setAll = (v) => setOpenDays(Object.fromEntries(groupsList.map((g) => [g.key, v])));

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.topRow}>
        <Text style={[styles.countText, { color: colors.muted }]}>
          {weekly.length} weekly · {makeups.length} makeup
        </Text>
        {!readOnly ? (
          <Button size="sm" onPress={() => open(null)} disabled={subjects.length === 0}>
            <CalendarPlus size={15} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Add class</Text>
          </Button>
        ) : null}
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}
      {subjects.length === 0 && !readOnly ? (
        <Alert type="warning">
          Add an official subject first. Classes are attached to subjects.
        </Alert>
      ) : null}

      {rules.length === 0 ? (
        <EmptyState
          icon={CalendarPlus}
          title="No classes yet"
          text="Add the weekly timetable and any one-day makeup classes."
        />
      ) : (
        <View style={{ gap: 10 }}>
          {groupsList.length > 1 ? (
            <TouchableOpacity onPress={() => setAll(!allOpen)} style={styles.expandBtn}>
              <Text style={[styles.expandText, { color: colors.accent }]}>
                {allOpen ? 'Collapse all' : 'Expand all'}
              </Text>
            </TouchableOpacity>
          ) : null}

          {groupsList.map((g) => (
            <DayGroup
              key={g.key}
              title={g.title}
              count={g.rows.length}
              shorts={[...new Set(g.rows.filter((r) => !isWithdrawn(r)).map(shortOfRule))]}
              today={g.key === todayKey}
              open={isOpen(g.key)}
              onToggle={() => toggleDay(g.key)}
              colors={colors}
            >
              {g.rows.map((r) => (
                <Row
                  key={idOf(r)}
                  r={r}
                  name={nameOf(r)}
                  readOnly={readOnly}
                  showDate={g.makeup}
                  onEdit={open}
                  onToggle={toggle}
                  colors={colors}
                />
              ))}
            </DayGroup>
          ))}
        </View>
      )}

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
          <View style={{ flex: 1 }}>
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
          <View style={{ flex: 1 }}>
            <Field
              label="Attendance units"
              type="number"
              value={form.attendanceUnits}
              onChangeText={set('attendanceUnits')}
              error={errors.attendanceUnits}
            />
          </View>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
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
                    {creating && slots.length > 1
                      ? `Slot ${i + 1}`
                      : isMakeup
                      ? 'Makeup class'
                      : 'Weekly class'}
                  </Text>
                  {creating && slots.length > 1 ? (
                    <TouchableOpacity onPress={() => removeSlot(i)} style={styles.removeBtn}>
                      <X size={16} color={colors.badFg} />
                    </TouchableOpacity>
                  ) : null}
                </View>

                <View style={{ gap: 10 }}>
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

        <Field
          label="Note for the history (optional)"
          value={form.note}
          onChangeText={set('note')}
        />
      </FormModal>

      {noteDialog}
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
  expandBtn: {
    alignSelf: 'flex-end',
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  expandText: {
    fontSize: 13,
    fontWeight: '600',
  },
  dayCard: {
    padding: 0,
    overflow: 'hidden',
  },
  dayTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  dayTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  dayCount: {
    fontSize: 12.5,
  },
  shortsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 6,
  },
  dayBody: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
  },
  rowBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  timeCol: {
    width: 48,
    alignItems: 'center',
  },
  startTime: {
    fontSize: 13,
    fontWeight: '700',
  },
  endTime: {
    fontSize: 11.5,
  },
  sep: {
    width: 1,
    alignSelf: 'stretch',
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  rowName: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  rowMeta: {
    fontSize: 12,
    marginTop: 3,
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
  removeBtn: {
    padding: 4,
  },
});

export default OfficialRules;
