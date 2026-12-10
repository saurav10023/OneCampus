import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Ban, CalendarRange, Check, ChevronDown, ChevronUp, ClipboardCheck, Coffee, EyeOff,
  GraduationCap, Pencil, Plus, Sparkles, Sun, Trash2,
} from 'lucide-react-native';
import { eventsApi, errMsg, toDateInput } from '@/api/endpoints';
import { Alert, Badge, Button, Card, EmptyState, Field, Modal, Warnings, fmtDate } from '@/components/Ui';
import { ConfirmDialog, FadeIn, Flash, SkeletonList, Tabs, useFlash } from '@/components/Ux';
import { daysBetween, dayNum, isoOf, monthKey, monthLabel, monthShort, todayISO } from '@/lib/dateui';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

const TYPES = [
  { key: 'holiday', label: 'Holiday', toneKey: 'bad', icon: Sun },
  { key: 'break', label: 'Break', toneKey: 'warn', icon: Coffee },
  { key: 'exam', label: 'Exam', toneKey: 'brand', icon: GraduationCap },
  { key: 'quiz', label: 'Quiz', toneKey: 'violet', icon: ClipboardCheck },
  { key: 'event', label: 'Event', toneKey: 'ok', icon: Sparkles },
];
const typeInfo = (k) => TYPES.find((t) => t.key === k) || { label: k, toneKey: 'mute', icon: CalendarRange };
const TIMED = ['quiz', 'event'];
const blank = { title: '', type: 'holiday', startDate: '', endDate: '', startTime: '', endTime: '', affectsClasses: '', note: '' };

const endOf = (ev) => isoOf(ev.endDate || ev.startDate);
const byStart = (a, b) => isoOf(a.startDate).localeCompare(isoOf(b.startDate)) || (a.startTime || '').localeCompare(b.startTime || '');
const isDraft = (e) => !e.confirmedAt && e.confirmed !== true;

const Action = ({ icon: Icon, label, onPress, color, colors }) => (
  <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.action, { backgroundColor: colors.inset, opacity: pressed ? 0.6 : 1 }]}>
    <Icon size={14} color={color} />
    <Text style={[styles.actionText, { color }]}>{label}</Text>
  </Pressable>
);

const EventRow = ({ ev, first, open, onToggle, readOnly, past, onEdit, onRemove, onConfirm, colors }) => {
  const info = typeInfo(ev.type);
  const tone = toneFor(colors, info.toneKey);
  const official = ev.source === 'official';
  const pending = isDraft(ev) && !official;
  const multi = isoOf(ev.startDate) !== endOf(ev);
  const meta = [
    info.label,
    multi && `to ${fmtDate(endOf(ev))}, ${daysBetween(ev.startDate, endOf(ev))} days`,
    ev.startTime && `${ev.startTime}–${ev.endTime}`,
    isDraft(ev) && 'Draft',
  ].filter(Boolean).join(', ');

  return (
    <View style={[!first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }, past && { opacity: 0.65 }]}>
      <View style={styles.row}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${ev.title}, ${fmtDate(ev.startDate)}, ${meta}`}
          style={styles.rowMain}
        >
          <View style={[styles.date, { backgroundColor: tone.bg }]}>
            <Text style={[styles.day, { color: tone.tx }]}>{dayNum(ev.startDate)}</Text>
            <Text style={[styles.month, { color: tone.tx }]}>{monthShort(ev.startDate)}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={[styles.title, { color: colors.ink }]} numberOfLines={open ? undefined : 1}>{ev.title}</Text>
            <Text style={[styles.meta, { color: pending ? colors.warnFg : colors.muted }]} numberOfLines={open ? undefined : 1}>{meta}</Text>
          </View>
          {ev.affectsClasses ? <Ban size={14} color={colors.badFg} /> : null}
        </Pressable>
        {pending && !readOnly ? (
          <Pressable onPress={() => onConfirm(ev)} hitSlop={6} accessibilityRole="button" style={[styles.confirm, { backgroundColor: colors.accent }]}>
            <Check size={13} color="#FFFFFF" />
            <Text style={styles.confirmText}>Confirm</Text>
          </Pressable>
        ) : open ? <ChevronUp size={15} color={colors.faint} /> : <ChevronDown size={15} color={colors.faint} />}
      </View>

      {open ? (
        <View style={styles.details}>
          {official || ev.lastAutoUpdate ? (
            <View style={styles.wrap}>
              {official ? <Badge tone="green">Official</Badge> : null}
              {ev.lastAutoUpdate ? <Badge tone="brand">Updated automatically</Badge> : null}
            </View>
          ) : null}
          {ev.note ? <Text style={[styles.meta, { color: colors.body }]}>{ev.note}</Text> : null}
          {ev.affectsClasses ? <Text style={[styles.meta, { color: colors.badFg }]}>Cancels classes on these days.</Text> : null}
          {pending ? <Text style={[styles.meta, { color: colors.warnFg }]}>Not active yet. Confirm it to apply.</Text> : null}
          {!readOnly ? (
            <View style={styles.actions}>
              <Action icon={Pencil} label="Edit" onPress={() => onEdit(ev)} color={colors.ink} colors={colors} />
              <Action icon={official ? EyeOff : Trash2} label={official ? 'Hide' : 'Delete'} onPress={() => onRemove(ev)} color={colors.badFg} colors={colors} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const Pill = ({ label, icon: Icon, on, onPress, colors }) => (
  <Pressable
    onPress={onPress}
    hitSlop={4}
    accessibilityRole="button"
    accessibilityState={{ selected: on }}
    style={[styles.pill, { backgroundColor: on ? colors.accent : colors.surface, borderColor: on ? colors.accent : colors.line }]}
  >
    {Icon ? <Icon size={13} color={on ? '#FFFFFF' : colors.muted} /> : null}
    <Text style={[styles.pillText, { color: on ? '#FFFFFF' : colors.body }]}>{label}</Text>
  </Pressable>
);

const CalendarTab = ({ setupId, readOnly }) => {
  const { colors } = useThemeTokens();
  const [events, setEvents] = useState([]);
  const [filter, setFilter] = useState('');
  const [showPast, setShowPast] = useState(false);
  const [openId, setOpenId] = useState(null);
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
            affectsClasses: typeof ev.affectsClasses === 'boolean' ? String(ev.affectsClasses) : '',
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
    if (endDate < form.startDate) return setFormError('End date must be on or after the start date.');
    if (TIMED.includes(form.type) && Boolean(form.startTime) !== Boolean(form.endTime)) {
      return setFormError('Add both start and end times, or leave both empty.');
    }
    if (timedFilled && form.endTime <= form.startTime) return setFormError('End time must be after the start time.');

    const body = { title: form.title.trim(), type: form.type, startDate: form.startDate, endDate };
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
      const data = isNew ? await eventsApi.create(setupId, body) : await eventsApi.update(setupId, editing._id, body);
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
  const filtered = useMemo(() => events.filter((e) => !filter || e.type === filter), [events, filter]);
  const upcoming = useMemo(() => filtered.filter((e) => endOf(e) >= today).sort(byStart), [filtered, today]);
  const past = useMemo(() => filtered.filter((e) => endOf(e) < today).sort((a, b) => byStart(b, a)), [filtered, today]);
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
  const draftCount = events.filter((e) => isDraft(e) && e.source !== 'official').length;

  const list = (items, isPast) => (
    <FadeIn>
      <Card style={styles.list}>
        {items.map((ev, i) => (
          <EventRow
            key={ev._id}
            ev={ev}
            first={i === 0}
            past={isPast}
            open={openId === ev._id}
            onToggle={() => setOpenId((id) => (id === ev._id ? null : ev._id))}
            readOnly={readOnly}
            onEdit={openForm}
            onRemove={setToRemove}
            onConfirm={confirm}
            colors={colors}
          />
        ))}
      </Card>
    </FadeIn>
  );

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.toolbar}>
        <View style={styles.flex}>
          <Tabs
            size="sm"
            value={filter}
            onChange={setFilter}
            items={[
              { key: '', label: 'All', count: events.length },
              ...TYPES.map((t) => ({ key: t.key, label: t.label, count: events.filter((e) => e.type === t.key).length || undefined })),
            ]}
          />
        </View>
        {!readOnly ? (
          <Pressable onPress={() => openForm(null)} accessibilityRole="button" accessibilityLabel="Add event" style={[styles.addBtn, { backgroundColor: colors.accent }]}>
            <Plus size={18} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}
      <Flash message={flashMsg} />
      <Warnings data={result} />
      {draftCount > 0 && !readOnly ? (
        <Text style={[styles.meta, { color: colors.warnFg }]}>
          {draftCount} draft{draftCount === 1 ? '' : 's'} to confirm. Drafts don't cancel classes.
        </Text>
      ) : null}

      {loading ? (
        <SkeletonList count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title={filter ? `No ${typeInfo(filter).label.toLowerCase()}s yet` : 'No calendar events'}
          text="Add holidays, breaks, exams and quizzes. Confirmed holidays and breaks cancel the classes they cover."
          action={
            !readOnly ? (
              <Button onPress={() => openForm(null)}>
                <Plus size={15} color="#FFFFFF" />
                <Text style={styles.confirmText}>Add event</Text>
              </Button>
            ) : null
          }
        />
      ) : (
        <View style={{ gap: 12 }}>
          {groups.length === 0 ? (
            <Text style={[styles.meta, { color: colors.muted }]}>Nothing coming up. Past events are below.</Text>
          ) : null}
          {groups.map((g) => (
            <View key={g.key} style={{ gap: 6 }}>
              <Text style={[styles.monthText, { color: colors.muted }]}>{g.label}</Text>
              {list(g.items, false)}
            </View>
          ))}
          {past.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Pressable onPress={() => setShowPast((v) => !v)} accessibilityRole="button" style={styles.pastToggle}>
                {showPast ? <ChevronUp size={15} color={colors.muted} /> : <ChevronDown size={15} color={colors.muted} />}
                <Text style={[styles.monthText, { color: colors.muted }]}>Past events ({past.length})</Text>
              </Pressable>
              {showPast ? list(past, true) : null}
            </View>
          ) : null}
        </View>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add event' : 'Edit event'}>
        <View style={{ gap: 10 }}>
          {formError ? <Alert type="error">{formError}</Alert> : null}
          <View style={styles.wrap}>
            {TYPES.map((t) => (
              <Pill key={t.key} colors={colors} label={t.label} icon={t.icon} on={form.type === t.key} onPress={() => applyType(t.key)} />
            ))}
          </View>
          <Field label="Title" value={form.title} onChangeText={set('title')} placeholder="Diwali break" required />
          <View style={styles.row2}>
            <View style={styles.flex}>
              <Field label="Starts" type="date" value={form.startDate} onChangeText={set('startDate')} required />
            </View>
            <View style={styles.flex}>
              <Field label="Ends" type="date" value={timedFilled ? form.startDate : form.endDate} onChangeText={set('endDate')} disabled={timedFilled} />
            </View>
          </View>
          {TIMED.includes(form.type) ? (
            <View style={styles.row2}>
              <View style={styles.flex}>
                <Field label="From (optional)" type="time" value={form.startTime} onChangeText={set('startTime')} />
              </View>
              <View style={styles.flex}>
                <Field label="To (optional)" type="time" value={form.endTime} onChangeText={set('endTime')} />
              </View>
            </View>
          ) : null}

          {cannotCancel ? (
            <Text style={[styles.meta, { color: colors.muted }]}>
              {form.type === 'quiz' ? 'A quiz never cancels classes.' : 'A timed event is on one date and never cancels classes.'}
            </Text>
          ) : (
            <View style={{ gap: 6 }}>
              <Text style={[styles.actionText, { color: colors.body }]}>Cancels classes?</Text>
              <View style={styles.wrap}>
                {[['', 'Default'], ['true', 'Yes'], ['false', 'No']].map(([v, label]) => (
                  <Pill key={label} colors={colors} label={label} on={form.affectsClasses === v} onPress={() => set('affectsClasses')(v)} />
                ))}
              </View>
              <Text style={[styles.meta, { color: colors.muted }]}>By default only holidays and breaks cancel classes.</Text>
            </View>
          )}

          <Field label="Note (optional)" value={form.note} onChangeText={set('note')} placeholder="Festival holidays" />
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
        <Text style={{ color: colors.body, fontSize: 14, lineHeight: 20 }}>
          <Text style={{ fontWeight: '700', color: colors.ink }}>{toRemove?.title}</Text>
          {toRemove?.source === 'official'
            ? ' will be hidden from your calendar. It will not come back when your official schedule syncs.'
            : ' will be deleted. Any classes it cancelled will be restored.'}
        </Text>
      </ConfirmDialog>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 0, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, minHeight: 54 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  date: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  day: { fontSize: 15, fontWeight: '800', lineHeight: 17 },
  month: { fontSize: 10, fontWeight: '600' },
  title: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12, lineHeight: 17 },
  confirm: { height: 30, paddingHorizontal: 10, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 4 },
  confirmText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  details: { paddingLeft: 58, paddingRight: 10, paddingBottom: 10, gap: 6 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { height: 34, paddingHorizontal: 14, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionText: { fontSize: 12.5, fontWeight: '700' },
  monthText: { fontSize: 12.5, fontWeight: '700', paddingHorizontal: 2 },
  pastToggle: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 4 },
  pill: { height: 30, paddingHorizontal: 10, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 5 },
  pillText: { fontSize: 12.5, fontWeight: '700' },
  row2: { flexDirection: 'row', gap: 8 },
});

export default CalendarTab;