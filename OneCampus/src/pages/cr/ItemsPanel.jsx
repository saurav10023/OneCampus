import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CalendarRange, ChevronDown, ChevronUp, Eye, Plus } from 'lucide-react-native';
import { officialSchedulesApi, errMsg, toDateInput } from '@/api/endpoints';
import { isWithdrawn } from '@/lib/prompt';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PageSpinner,
  Summary,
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
import { toneFor } from '@/styles/tones';

const CLASS_TYPES = ['lecture', 'lab', 'tutorial'];
const api = officialSchedulesApi.items;

const idOf = (x) => x?._id || x?.id;
const keyOf = (s) => s.key || idOf(s);

const KINDS = {
  quiz: {
    label: 'Quiz',
    tone: 'brand',
    help: 'A quiz for one subject, on one date and time.',
    slots: ['quiz_1', 'quiz_2'],
    subject: true,
    times: true,
    single: true,
  },
  exam: {
    label: 'Exam',
    tone: 'brand',
    help: 'Mid-sem or end-sem exam period. Times are not used.',
    slots: ['midsem', 'endsem'],
    subject: 'optional',
  },
  holiday: { label: 'Holiday', tone: 'red', help: 'No classes on these dates.' },
  event: {
    label: 'Event',
    tone: 'green',
    help: 'Add times only if it happens on a single day.',
    times: 'optional',
  },
  mass_bunk: {
    label: 'Mass bunk',
    tone: 'amber',
    help: 'The section skips classes. Narrow it down by subject, time, type or group.',
    subject: 'optional',
    times: 'optional',
    classType: 'optional',
    group: true,
  },
  class_cancel: {
    label: 'Class cancel',
    tone: 'red',
    help: 'One subject’s class is cancelled on one date.',
    subject: true,
    times: true,
    single: true,
    classType: 'optional',
    group: true,
  },
};

const blank = {
  kind: 'holiday',
  title: '',
  startDate: '',
  endDate: '',
  startTime: '',
  endTime: '',
  subjectKey: '',
  slotKey: '',
  classType: '',
  group: '',
  note: '',
};

const ymdLocal = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(
    2,
    '0'
  )}`;

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const DateTile = ({ ymd, past, colors, brandTone }) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  return (
    <View
      style={[
        styles.dateTile,
        past
          ? { backgroundColor: colors.surface, borderColor: colors.line }
          : { backgroundColor: brandTone.bg, borderColor: brandTone.bd },
      ]}
    >
      <Text style={[styles.tileDay, { color: past ? colors.muted : brandTone.tx }]}>
        {Number.isNaN(d.getTime()) ? '-' : d.getUTCDate()}
      </Text>
      <Text style={[styles.tileMon, { color: past ? colors.muted : brandTone.tx }]}>
        {Number.isNaN(d.getTime()) ? '' : MONTHS_SHORT[d.getUTCMonth()]}
      </Text>
    </View>
  );
};

const Group = ({ title, tone, count, next, chips, open, onToggle, children, colors }) => (
  <Card style={styles.groupCard}>
    <TouchableOpacity onPress={onToggle} activeOpacity={0.75} style={styles.groupTrigger}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.groupTitleRow}>
          <Text style={[styles.groupTitle, { color: colors.ink }]}>{title}</Text>
          <Badge tone={tone}>{count}</Badge>
          {next ? <Text style={[styles.nextText, { color: colors.muted }]}>Next: {next}</Text> : null}
        </View>
        {chips.length > 0 ? (
          <View style={styles.chipsRow}>
            {chips.slice(0, 6).map((c) => (
              <Badge key={c}>{c}</Badge>
            ))}
            {chips.length > 6 ? <Badge>+{chips.length - 6}</Badge> : null}
          </View>
        ) : null}
      </View>
      {open ? (
        <ChevronUp size={18} color={colors.faint} />
      ) : (
        <ChevronDown size={18} color={colors.faint} />
      )}
    </TouchableOpacity>
    {open ? <View style={styles.groupBody}>{children}</View> : null}
  </Card>
);

const ItemsPanel = ({ schedule, scheduleId: scheduleIdProp, readOnly, onChanged }) => {
  const { colors } = useThemeTokens();
  const brandTone = toneFor(colors, 'brand');
  const scheduleId = scheduleIdProp || idOf(schedule);

  const [items, setItems] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [openKinds, setOpenKinds] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
    try {
      const [i, s] = await Promise.all([
        api.list(scheduleId),
        officialSchedulesApi.subjects.list(scheduleId),
      ]);
      setItems(i);
      setSubjects(s.filter((x) => !isWithdrawn(x)));
      setError('');
    } catch (e) {
      setError(errMsg(e, 'Could not load items'));
    } finally {
      setLoading(false);
    }
  }, [scheduleId]);

  useEffect(() => {
    load();
  }, [load]);

  const { nameOf, shortOfItem } = useMemo(() => {
    const names = {};
    const codes = {};
    subjects.forEach((s) => {
      [keyOf(s), idOf(s)].forEach((k) => {
        names[k] = s.name;
        codes[k] = s.code;
      });
    });
    const ref = (it) => it.subjectKey?._id || it.subjectKey;
    const getName = (it) => it.subjectName || it.subject?.name || names[ref(it)] || '';
    const getShort = (it) => {
      const n = getName(it);
      return n ? shortOf(n, codes[ref(it)] || it.subject?.code) : '';
    };
    return { nameOf: getName, shortOfItem: getShort };
  }, [subjects]);

  const cfg = KINDS[form.kind] || {};
  const timedEvent = form.kind === 'event' && Boolean(form.startTime || form.endTime);
  const singleDate = Boolean(cfg.single) || timedEvent;
  const creating = editing === 'new';
  const dirty = Boolean(editing) && JSON.stringify(form) !== initial;

  const set = (k) => (v) => {
    setPreview(null);
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined, times: undefined }));
  };

  const setStartDate = (v) => {
    setPreview(null);
    setForm((f) => ({
      ...f,
      startDate: v,
      endDate: !f.endDate || f.endDate < v ? v : f.endDate,
    }));
    setErrors((x) => ({ ...x, startDate: undefined, endDate: undefined }));
  };

  const setKind = (kind) => {
    setPreview(null);
    setErrors({});
    setForm((f) => ({
      ...blank,
      kind,
      title: f.title,
      startDate: f.startDate,
      endDate: f.endDate,
      note: f.note,
    }));
  };

  const open = (it) => {
    const f = it
      ? {
          kind: it.kind,
          title: it.title || '',
          startDate: toDateInput(it.startDate),
          endDate: toDateInput(it.endDate),
          startTime: it.startTime || '',
          endTime: it.endTime || '',
          subjectKey: it.subjectKey?._id || it.subjectKey || '',
          slotKey: it.slotKey || '',
          classType: it.classType || '',
          group: it.group || '',
          note: '',
        }
      : blank;
    setEditing(it || 'new');
    setForm(f);
    setInitial(JSON.stringify(f));
    setErrors({});
    setFormError('');
    setPreview(null);
  };

  const validate = () => {
    const errs = {};
    const endDate = singleDate ? form.startDate : form.endDate;
    if (!form.title.trim()) errs.title = 'Give it a title.';
    if (!form.startDate) errs.startDate = singleDate ? 'Pick a date.' : 'Pick a start date.';
    if (!singleDate && !form.endDate) errs.endDate = 'Pick an end date.';
    else if (form.startDate && endDate < form.startDate) {
      errs.endDate = 'Must be on or after the start date.';
    }
    if (cfg.slots && !form.slotKey) errs.slotKey = 'Choose one.';
    if (cfg.subject === true && !form.subjectKey) errs.subjectKey = 'Choose a subject.';
    if (cfg.times === true && !form.startTime) errs.startTime = 'Required.';
    if (cfg.times === true && !form.endTime) errs.endTime = 'Required.';
    if (cfg.times && Boolean(form.startTime) !== Boolean(form.endTime)) {
      errs[form.startTime ? 'endTime' : 'startTime'] = 'Add both times, or leave both empty.';
    }
    if (form.startTime && form.endTime && form.endTime <= form.startTime) {
      errs.endTime = 'Must be after the start time.';
    }
    return errs;
  };

  const buildBody = () => {
    const endDate = singleDate ? form.startDate : form.endDate;
    const body = {
      kind: form.kind,
      title: form.title.trim(),
      startDate: form.startDate,
      endDate,
    };
    if (cfg.slots) body.slotKey = form.slotKey;
    if (cfg.subject && form.subjectKey) body.subjectKey = form.subjectKey;
    if (cfg.times && form.startTime && form.endTime) {
      body.startTime = form.startTime;
      body.endTime = form.endTime;
    }
    if (cfg.classType) body.classType = form.classType || null;
    if (cfg.group) body.group = form.group || null;
    if (form.note.trim()) body.note = form.note.trim();
    return body;
  };

  const check = () => {
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Check the highlighted fields.');
      return false;
    }
    setFormError('');
    return true;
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
        await load();
        onChanged?.();
      },
    });
  };

  if (loading) return <PageSpinner />;

  const todayYmd = ymdLocal();
  const isPast = (it) => toDateInput(it.endDate) < todayYmd;
  const groupsList = Object.entries(KINDS)
    .map(([key, k]) => ({
      key,
      k,
      rows: items
        .filter((i) => i.kind === key)
        .sort(
          (a, b) =>
            Number(isWithdrawn(a)) - Number(isWithdrawn(b)) ||
            toDateInput(a.startDate).localeCompare(toDateInput(b.startDate))
        ),
    }))
    .filter((g) => g.rows.length > 0);

  const upcoming = (g) => g.rows.filter((r) => !isWithdrawn(r) && !isPast(r));
  const nextDate = (g) => upcoming(g).map((r) => toDateInput(r.startDate)).sort()[0];
  const defaultKey =
    [...groupsList]
      .filter((g) => nextDate(g))
      .sort((a, b) => nextDate(a).localeCompare(nextDate(b)))[0]?.key || groupsList[0]?.key;
  const isOpen = (k) => (openKinds ? Boolean(openKinds[k]) : k === defaultKey);
  const toggleGroup = (k) =>
    setOpenKinds((cur) => {
      const base = cur || { [defaultKey]: true };
      return { ...base, [k]: !base[k] };
    });
  const allOpen = groupsList.length > 0 && groupsList.every((g) => isOpen(g.key));
  const setAll = (v) => setOpenKinds(Object.fromEntries(groupsList.map((g) => [g.key, v])));

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.topRow}>
        <Text style={[styles.countText, { color: colors.muted }]}>
          {items.length} item{items.length === 1 ? '' : 's'}
        </Text>
        <View style={styles.topActions}>
          {groupsList.length > 1 ? (
            <TouchableOpacity onPress={() => setAll(!allOpen)} style={styles.expandBtn}>
              <Text style={[styles.expandText, { color: colors.accent }]}>
                {allOpen ? 'Collapse all' : 'Expand all'}
              </Text>
            </TouchableOpacity>
          ) : null}
          {!readOnly ? (
            <Button size="sm" onPress={() => open(null)}>
              <Plus size={15} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Add item</Text>
            </Button>
          ) : null}
        </View>
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}

      {groupsList.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title="Nothing here yet"
          text="Declare quizzes, exams, holidays, mass bunks and single-class cancellations for your section."
        />
      ) : (
        <View style={{ gap: 10 }}>
          {groupsList.map(({ key, k, rows }) => {
            const live = rows.filter((r) => !isWithdrawn(r));
            const shorts = [...new Set(live.map(shortOfItem).filter(Boolean))];
            const chips = shorts.length
              ? shorts
              : live.slice(0, 6).map((r) => (r.title.length > 18 ? `${r.title.slice(0, 17)}…` : r.title));
            const nd = nextDate({ rows });

            return (
              <Group
                key={key}
                title={k.label}
                tone={k.tone}
                count={rows.length}
                next={nd ? fmtDate(nd) : ''}
                chips={chips}
                open={isOpen(key)}
                onToggle={() => toggleGroup(key)}
                colors={colors}
              >
                {rows.map((it) => {
                  const w = isWithdrawn(it);
                  const past = isPast(it);
                  const multiDay = toDateInput(it.startDate) !== toDateInput(it.endDate);
                  const short = shortOfItem(it);
                  const meta = [
                    multiDay && `until ${fmtDate(it.endDate)}`,
                    it.startTime && `${it.startTime}–${it.endTime}`,
                    nameOf(it),
                    it.classType,
                    it.group,
                  ].filter(Boolean);

                  return (
                    <View
                      key={idOf(it)}
                      style={[
                        styles.itemRow,
                        { backgroundColor: colors.inset },
                        w || past ? { opacity: 0.6 } : null,
                      ]}
                    >
                      <DateTile
                        ymd={toDateInput(it.startDate)}
                        past={past || w}
                        colors={colors}
                        brandTone={brandTone}
                      />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.titleRow}>
                          <Text style={[styles.itemTitle, { color: colors.ink }]}>{it.title}</Text>
                          {short ? <Badge tone="brand">{short}</Badge> : null}
                          {it.slotKey ? <Badge>{it.slotKey}</Badge> : null}
                          {past && !w ? <Badge>Past</Badge> : null}
                          {w ? <Badge tone="amber">Withdrawn</Badge> : null}
                        </View>
                        {meta.length > 0 ? (
                          <Text style={[styles.itemMeta, { color: colors.muted }]}>
                            {meta.join(' · ')}
                          </Text>
                        ) : null}
                      </View>
                      {!readOnly ? (
                        <RowActions withdrawn={w} onEdit={() => open(it)} onToggle={() => toggle(it)} />
                      ) : null}
                    </View>
                  );
                })}
              </Group>
            );
          })}
        </View>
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
          <Button
            variant="glass"
            loading={previewing}
            disabled={saving}
            onPress={runPreview}
            style={{ flex: 1 }}
          >
            <Eye size={14} color={colors.ink} />
            <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
              Preview impact
            </Text>
          </Button>
        }
      >
        <Field
          as="select"
          label="Kind"
          value={form.kind}
          onChangeText={setKind}
          disabled={!creating}
          hint={cfg.help}
        >
          {Object.entries(KINDS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Field>

        <Field
          label="Title"
          value={form.title}
          onChangeText={set('title')}
          error={errors.title}
          placeholder="OS lecture cancelled"
        />

        {cfg.slots ? (
          <Field
            as="select"
            label="Which one"
            value={form.slotKey}
            onChangeText={set('slotKey')}
            error={errors.slotKey}
          >
            <option value="">Choose…</option>
            {cfg.slots.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Field>
        ) : null}

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Field
              label={singleDate ? 'Date' : 'Start date'}
              type="date"
              value={form.startDate}
              onChangeText={setStartDate}
              error={errors.startDate}
            />
          </View>
          {!singleDate ? (
            <View style={{ flex: 1 }}>
              <Field
                label="End date"
                type="date"
                value={form.endDate}
                onChangeText={set('endDate')}
                error={errors.endDate}
              />
            </View>
          ) : null}
        </View>

        {cfg.subject ? (
          <Field
            as="select"
            label={cfg.subject === true ? 'Subject' : 'Subject (optional)'}
            value={form.subjectKey}
            onChangeText={set('subjectKey')}
            error={errors.subjectKey}
            hint={cfg.subject === 'optional' ? 'Leave on “All subjects” to cover everything.' : undefined}
          >
            <option value="">{cfg.subject === true ? 'Choose a subject…' : 'All subjects'}</option>
            {subjects.map((s) => (
              <option key={idOf(s)} value={keyOf(s)}>
                {s.name}
              </option>
            ))}
          </Field>
        ) : null}

        {cfg.times ? (
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Field
                label={cfg.times === true ? 'Start time' : 'Start (optional)'}
                type="time"
                value={form.startTime}
                onChangeText={set('startTime')}
                error={errors.startTime}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label={cfg.times === true ? 'End time' : 'End (optional)'}
                type="time"
                value={form.endTime}
                onChangeText={set('endTime')}
                error={errors.endTime}
              />
            </View>
          </View>
        ) : null}

        {(cfg.classType || cfg.group) ? (
          <View style={styles.row2}>
            {cfg.classType ? (
              <View style={{ flex: 1 }}>
                <Field
                  as="select"
                  label="Class type"
                  value={form.classType}
                  onChangeText={set('classType')}
                >
                  <option value="">Any</option>
                  {CLASS_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Field>
              </View>
            ) : null}
            {cfg.group ? (
              <View style={{ flex: 1 }}>
                <Field
                  as="select"
                  label="Group (optional)"
                  value={form.group}
                  onChangeText={set('group')}
                >
                  <option value="">Whole section</option>
                  {(schedule?.groups || []).map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.label || g.key}
                    </option>
                  ))}
                </Field>
              </View>
            ) : null}
          </View>
        ) : null}

        <Field
          label="Note (optional)"
          value={form.note}
          onChangeText={set('note')}
          placeholder="Professor is out of station"
        />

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
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expandBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  expandText: {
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
    fontSize: 15.5,
    fontWeight: '700',
  },
  nextText: {
    fontSize: 12.5,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 6,
  },
  groupBody: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  dateTile: {
    width: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 6,
    alignItems: 'center',
  },
  tileDay: {
    fontSize: 16,
    fontWeight: '700',
  },
  tileMon: {
    fontSize: 10.5,
    marginTop: 1,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  itemMeta: {
    fontSize: 12,
    marginTop: 3,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
});

export default ItemsPanel;
