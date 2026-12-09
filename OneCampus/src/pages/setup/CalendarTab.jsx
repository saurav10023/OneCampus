import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  Ban,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Coffee,
  GraduationCap,
  Info,
  Pencil,
  Plus,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react-native';
import { eventsApi, errMsg, toDateInput } from '@/api/endpoints';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  Warnings,
  fmtDate,
} from '@/components/Ui';
import { ConfirmDialog, FadeIn, Flash, SkeletonList, Tabs, useFlash } from '@/components/Ux';
import {
  daysBetween,
  dayNum,
  isoOf,
  monthKey,
  monthLabel,
  monthShort,
  todayISO,
} from '@/lib/dateui';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

const TYPES = [
  { key: 'holiday', label: 'Holiday', tone: 'red', toneKey: 'bad', icon: Sun },
  { key: 'break', label: 'Break', tone: 'amber', toneKey: 'warn', icon: Coffee },
  { key: 'exam', label: 'Exam', tone: 'brand', toneKey: 'brand', icon: GraduationCap },
  { key: 'quiz', label: 'Quiz', tone: 'brand', toneKey: 'violet', icon: ClipboardCheck },
  { key: 'event', label: 'Event', tone: 'green', toneKey: 'ok', icon: Sparkles },
];

const typeInfo = (k) =>
  TYPES.find((t) => t.key === k) || {
    label: k,
    tone: 'neutral',
    toneKey: 'mute',
    icon: CalendarRange,
  };

const TIMED = ['quiz', 'event'];

const blank = {
  title: '',
  type: 'holiday',
  startDate: '',
  endDate: '',
  startTime: '',
  endTime: '',
  affectsClasses: '',
  note: '',
};

const endOf = (ev) => isoOf(ev.endDate || ev.startDate);
const byStart = (a, b) =>
  isoOf(a.startDate).localeCompare(isoOf(b.startDate)) ||
  (a.startTime || '').localeCompare(b.startTime || '');

const EventRow = ({ ev, readOnly, past, onEdit, onRemove, onConfirm, colors }) => {
  const info = typeInfo(ev.type);
  const toneColors = toneFor(colors, info.toneKey);
  const official = ev.source === 'official';
  const draft = !ev.confirmedAt && ev.confirmed !== true;
  const multi = isoOf(ev.startDate) !== endOf(ev);

  return (
    <Card style={[styles.rowCard, past ? { opacity: 0.7 } : null]}>
      <View style={styles.rowInner}>
        <View style={[styles.dateTile, { backgroundColor: toneColors.bg }]}>
          <Text style={[styles.dateMonth, { color: toneColors.tx }]}>
            {monthShort(ev.startDate)}
          </Text>
          <Text style={[styles.dateDay, { color: toneColors.tx }]}>
            {dayNum(ev.startDate)}
          </Text>
        </View>

        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            <Text style={[styles.evTitle, { color: colors.ink }]}>{ev.title}</Text>
            <Badge tone={info.tone}>{info.label}</Badge>
            {draft ? <Badge tone="amber">Draft</Badge> : null}
            {official ? <Badge tone="green">Official</Badge> : null}
            {ev.lastAutoUpdate ? <Badge tone="brand">Updated automatically</Badge> : null}
          </View>

          <Text style={[styles.evRange, { color: colors.muted }]}>
            {multi
              ? `${fmtDate(ev.startDate)} to ${fmtDate(endOf(ev))} · ${daysBetween(
                  ev.startDate,
                  endOf(ev)
                )} days`
              : fmtDate(ev.startDate)}
            {ev.startTime ? ` · ${ev.startTime}–${ev.endTime}` : ''}
          </Text>

          {ev.affectsClasses ? (
            <View style={styles.evNoteRow}>
              <Ban size={13} color={colors.badFg} />
              <Text style={[styles.evNoteText, { color: colors.badFg }]}>
                Cancels classes on these days
              </Text>
            </View>
          ) : null}

          {draft && !official ? (
            <View style={styles.evNoteRow}>
              <Info size={13} color={colors.warnFg} />
              <Text style={[styles.evNoteText, { color: colors.warnFg }]}>
                Not active yet. Confirm it to apply.
              </Text>
            </View>
          ) : null}

          {!readOnly ? (
            <View style={styles.evActions}>
              {draft && !official ? (
                <Button size="sm" variant="glass" onPress={() => onConfirm(ev)}>
                  <Check size={14} color={colors.ink} />
                  <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>Confirm</Text>
                </Button>
              ) : null}
              <TouchableOpacity onPress={() => onEdit(ev)} style={styles.iconBtn}>
                <Pencil size={16} color={colors.muted} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => onRemove(ev)} style={styles.iconBtn}>
                <Trash2 size={16} color={colors.badFg} />
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </View>
    </Card>
  );
};

const CalendarTab = ({ setupId, readOnly }) => {
  const { colors } = useThemeTokens();
  const [events, setEvents] = useState([]);
  const [filter, setFilter] = useState('');
  const [showPast, setShowPast] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [flashMsg, flash] = useFlash();

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [toRemove, setToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setEvents(await eventsApi.list(setupId));
    } catch (e) {
      setError(errMsg(e, 'Could not load calendar events'));
    } finally {
      setLoading(false);
    }
  }, [setupId]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const applyType = (type) =>
    setForm((f) => ({
      ...f,
      type,
      affectsClasses: type === 'quiz' ? 'false' : '',
      startTime: TIMED.includes(type) ? f.startTime : '',
      endTime: TIMED.includes(type) ? f.endTime : '',
    }));

  const timedFilled = TIMED.includes(form.type) && Boolean(form.startTime && form.endTime);
  const cannotCancel = form.type === 'quiz' || timedFilled;

  const openForm = (ev) => {
    setEditing(ev || 'new');
    setForm(
      ev
        ? {
            title: ev.title || '',
            type: ev.type || 'holiday',
            startDate: toDateInput(ev.startDate),
            endDate: toDateInput(ev.endDate),
            startTime: ev.startTime || '',
            endTime: ev.endTime || '',
            affectsClasses:
              typeof ev.affectsClasses === 'boolean' ? String(ev.affectsClasses) : '',
            note: ev.note || '',
          }
        : blank
    );
    setFormError('');
  };

  const save = async () => {
    setFormError('');
    if (!form.title.trim()) return setFormError('Enter an event title.');
    if (!form.startDate) return setFormError('Choose a start date.');

    const endDate = timedFilled ? form.startDate : form.endDate || form.startDate;
    if (endDate < form.startDate) {
      return setFormError('End date must be on or after the start date.');
    }
    if (TIMED.includes(form.type) && Boolean(form.startTime) !== Boolean(form.endTime)) {
      return setFormError('Add both start and end times, or leave both empty.');
    }
    if (timedFilled && form.endTime <= form.startTime) {
      return setFormError('End time must be after the start time.');
    }

    const body = {
      title: form.title.trim(),
      type: form.type,
      startDate: form.startDate,
      endDate,
    };
    if (form.note.trim()) body.note = form.note.trim();
    if (cannotCancel) body.affectsClasses = false;
    else if (form.affectsClasses !== '') body.affectsClasses = form.affectsClasses === 'true';
    if (timedFilled) {
      body.startTime = form.startTime;
      body.endTime = form.endTime;
    }

    const isNew = editing === 'new';
    setSaving(true);
    try {
      const data = isNew
        ? await eventsApi.create(setupId, body)
        : await eventsApi.update(setupId, editing._id, body);
      setResult(data);
      setEditing(null);
      flash(isNew ? `"${body.title}" added` : 'Event updated');
      await load();
    } catch (err) {
      setFormError(errMsg(err, 'Could not save the event'));
    } finally {
      setSaving(false);
    }
  };

  const confirm = async (ev) => {
    try {
      setResult(await eventsApi.confirm(setupId, ev._id));
      flash(`"${ev.title}" confirmed`);
      await load();
    } catch (err) {
      setError(errMsg(err, 'Could not confirm the event'));
    }
  };

  const doRemove = async () => {
    const ev = toRemove;
    setRemoving(true);
    try {
      setResult(await eventsApi.remove(setupId, ev._id));
      flash(ev.source === 'official' ? `"${ev.title}" hidden` : `"${ev.title}" deleted`);
      setToRemove(null);
      await load();
    } catch (err) {
      setError(errMsg(err, 'Could not delete the event'));
      setToRemove(null);
    } finally {
      setRemoving(false);
    }
  };

  const today = todayISO();
  const counts = useMemo(() => {
    const c = { '': events.length };
    TYPES.forEach((t) => (c[t.key] = events.filter((e) => e.type === t.key).length));
    return c;
  }, [events]);

  const filtered = useMemo(
    () => events.filter((e) => !filter || e.type === filter),
    [events, filter]
  );
  const upcoming = useMemo(
    () => filtered.filter((e) => endOf(e) >= today).sort(byStart),
    [filtered, today]
  );
  const past = useMemo(
    () => filtered.filter((e) => endOf(e) < today).sort((a, b) => byStart(b, a)),
    [filtered, today]
  );

  const groups = useMemo(() => {
    const out = [];
    upcoming.forEach((ev) => {
      const key = monthKey(ev.startDate);
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(ev);
      else out.push({ key, label: monthLabel(ev.startDate), items: [ev] });
    });
    return out;
  }, [upcoming]);

  const draftCount = events.filter(
    (e) => !e.confirmedAt && e.confirmed !== true && e.source !== 'official'
  ).length;

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.topRow}>
        <Tabs
          size="sm"
          value={filter}
          onChange={setFilter}
          items={[
            { key: '', label: 'All', count: counts[''] },
            ...TYPES.map((t) => ({
              key: t.key,
              label: t.label,
              count: counts[t.key] || undefined,
            })),
          ]}
        />
        {!readOnly ? (
          <View style={{ alignSelf: 'flex-start' }}>
            <Button size="sm" onPress={() => openForm(null)}>
              <Plus size={15} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Add event</Text>
            </Button>
          </View>
        ) : null}
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}
      <Flash message={flashMsg} />
      <Warnings data={result} />

      {draftCount > 0 && !readOnly ? (
        <Alert type="info">
          {draftCount} draft event{draftCount === 1 ? ' is' : 's are'} waiting. Confirm{' '}
          {draftCount === 1 ? 'it' : 'them'} so holidays and breaks start cancelling classes.
        </Alert>
      ) : null}

      {loading ? (
        <SkeletonList count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title={
            filter ? `No ${typeInfo(filter).label.toLowerCase()}s yet` : 'No calendar events'
          }
          text="Add holidays, breaks, exams and quizzes. Confirmed holidays and breaks cancel the classes they cover."
          action={
            !readOnly ? (
              <Button onPress={() => openForm(null)}>
                <Plus size={15} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Add event</Text>
              </Button>
            ) : null
          }
        />
      ) : (
        <View style={{ gap: 18 }}>
          {groups.length === 0 ? (
            <Card style={styles.emptyUpcoming}>
              <Text style={{ color: colors.muted, fontSize: 14 }}>
                Nothing coming up. Past events are below.
              </Text>
            </Card>
          ) : null}

          {groups.map((g) => (
            <View key={g.key} style={{ gap: 10 }}>
              <View style={styles.monthHdr}>
                <Text style={[styles.monthText, { color: colors.ink }]}>{g.label}</Text>
                <View style={[styles.monthLine, { backgroundColor: colors.line }]} />
              </View>
              <View style={{ gap: 10 }}>
                {g.items.map((ev, i) => (
                  <FadeIn key={ev._id} delay={Math.min(i, 6) * 35}>
                    <EventRow
                      ev={ev}
                      readOnly={readOnly}
                      onEdit={openForm}
                      onRemove={setToRemove}
                      onConfirm={confirm}
                      colors={colors}
                    />
                  </FadeIn>
                ))}
              </View>
            </View>
          ))}

          {past.length > 0 ? (
            <View style={{ gap: 10 }}>
              <TouchableOpacity
                onPress={() => setShowPast((v) => !v)}
                style={styles.pastToggle}
              >
                {showPast ? (
                  <ChevronUp size={16} color={colors.muted} />
                ) : (
                  <ChevronDown size={16} color={colors.muted} />
                )}
                <Text style={[styles.pastText, { color: colors.muted }]}>
                  {showPast ? 'Hide' : 'Show'} past events ({past.length})
                </Text>
              </TouchableOpacity>

              {showPast ? (
                <View style={{ gap: 10 }}>
                  {past.map((ev) => (
                    <FadeIn key={ev._id}>
                      <EventRow
                        ev={ev}
                        past
                        readOnly={readOnly}
                        onEdit={openForm}
                        onRemove={setToRemove}
                        onConfirm={confirm}
                        colors={colors}
                      />
                    </FadeIn>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add calendar event' : 'Edit event'}
      >
        <View style={{ gap: 14 }}>
          {formError ? <Alert type="error">{formError}</Alert> : null}

          <View style={{ gap: 8 }}>
            <Text style={[styles.kindLabel, { color: colors.body }]}>What kind of event?</Text>
            <View style={styles.kindRow}>
              {TYPES.map((t) => {
                const on = form.type === t.key;
                const Icon = t.icon;
                const tColors = toneFor(colors, t.toneKey);
                return (
                  <TouchableOpacity
                    key={t.key}
                    onPress={() => applyType(t.key)}
                    activeOpacity={0.75}
                    style={[
                      styles.kindBtn,
                      on
                        ? { backgroundColor: colors.brandBg, borderColor: colors.brandLine }
                        : { backgroundColor: colors.surface, borderColor: colors.line },
                    ]}
                  >
                    <View style={[styles.kindTile, { backgroundColor: tColors.bg }]}>
                      <Icon size={16} color={tColors.tx} />
                    </View>
                    <Text
                      style={[
                        styles.kindText,
                        { color: on ? colors.brandFg : colors.body },
                      ]}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <Field
            label="Title"
            value={form.title}
            onChangeText={set('title')}
            placeholder="Diwali break"
            required
          />

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Field
                label="Start date"
                type="date"
                value={form.startDate}
                onChangeText={set('startDate')}
                required
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="End date"
                type="date"
                value={timedFilled ? form.startDate : form.endDate}
                onChangeText={set('endDate')}
                disabled={timedFilled}
                hint={timedFilled ? 'A timed event is on one date.' : undefined}
                required
              />
            </View>
          </View>

          {TIMED.includes(form.type) ? (
            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Start time (optional)"
                  type="time"
                  value={form.startTime}
                  onChangeText={set('startTime')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="End time (optional)"
                  type="time"
                  value={form.endTime}
                  onChangeText={set('endTime')}
                />
              </View>
            </View>
          ) : null}

          <Field
            as="select"
            label="Cancels classes?"
            value={cannotCancel ? 'false' : form.affectsClasses}
            onChangeText={set('affectsClasses')}
            disabled={cannotCancel}
            hint={
              form.type === 'quiz'
                ? 'A quiz never cancels classes.'
                : timedFilled
                ? 'An event with times never cancels classes.'
                : 'Default: yes for holidays and breaks, no for the rest.'
            }
          >
            {!cannotCancel ? <option value="">Use default for this type</option> : null}
            {!cannotCancel ? <option value="true">Yes</option> : null}
            <option value="false">No</option>
          </Field>

          <Field
            label="Note (optional)"
            value={form.note}
            onChangeText={set('note')}
            placeholder="Festival holidays"
          />

          <Button onPress={save} loading={saving}>
            {editing === 'new' ? 'Add event' : 'Save changes'}
          </Button>
        </View>
      </Modal>

      <ConfirmDialog
        open={Boolean(toRemove)}
        title={toRemove?.source === 'official' ? 'Hide this event?' : 'Delete this event?'}
        confirmLabel={toRemove?.source === 'official' ? 'Hide event' : 'Delete event'}
        busy={removing}
        onConfirm={doRemove}
        onClose={() => setToRemove(null)}
      >
        {toRemove?.source === 'official' ? (
          <Text style={{ color: colors.body, fontSize: 14, lineHeight: 20 }}>
            <Text style={{ fontWeight: '700', color: colors.ink }}>{toRemove?.title}</Text> will be hidden from your calendar. It will not come back when your official schedule syncs.
          </Text>
        ) : (
          <Text style={{ color: colors.body, fontSize: 14, lineHeight: 20 }}>
            <Text style={{ fontWeight: '700', color: colors.ink }}>{toRemove?.title}</Text> will be deleted. Any classes it cancelled will be restored.
          </Text>
        )}
      </ConfirmDialog>
    </View>
  );
};

const styles = StyleSheet.create({
  topRow: {
    gap: 10,
  },
  rowCard: {
    padding: 14,
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  dateTile: {
    width: 52,
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  dateMonth: {
    fontSize: 11,
    fontWeight: '600',
  },
  dateDay: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 1,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  evTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  evRange: {
    fontSize: 13,
    marginTop: 4,
  },
  evNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  evNoteText: {
    fontSize: 12.5,
  },
  evActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyUpcoming: {
    padding: 20,
    alignItems: 'center',
  },
  monthHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  monthText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  monthLine: {
    flex: 1,
    height: 1,
  },
  pastToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  pastText: {
    fontSize: 13,
    fontWeight: '600',
  },
  kindLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  kindRow: {
    flexDirection: 'row',
    gap: 6,
  },
  kindBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 5,
  },
  kindTile: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindText: {
    fontSize: 11,
    fontWeight: '600',
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
});

export default CalendarTab;
