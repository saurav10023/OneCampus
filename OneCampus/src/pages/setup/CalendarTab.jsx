import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  AlertTriangle, Ban, CalendarRange, Check, ChevronDown, ChevronUp, ClipboardCheck, Coffee, EyeOff,
  GraduationCap, Pencil, Plus, Sparkles, Sun, Trash2,
} from 'lucide-react-native';
import { eventsApi, errMsg, toDateInput } from '@/api/endpoints';
import { getCached, hydratePersistedValue, isSameSnapshot, setCached } from '@/lib/appCache';
import { isNetworkOfflineError, useNetworkOffline, useOnReconnect } from '@/lib/offlineQueue';
import { useSearchParams } from '@/lib/router';
import { Alert, Button, Field, Modal, Warnings, fmtDate } from '@/components/Ui';
import OfflineEmptyCard from '@/components/OfflineEmptyCard';
import { ConfirmDialog, FadeIn, Flash, SkeletonList, useFlash } from '@/components/Ux';
import { daysBetween, dayNum, isoOf, monthKey, monthLabel, monthShort, todayISO } from '@/lib/dateui';
import { getTonePalette } from '@/lib/attendance';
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

/* ---------- glass helpers (same as Setups) ---------- */

const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.10)';
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';

const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: dark ? (pressed ? colors.hover || '#141A28' : colors.cardSurface || '#0D1017') : pressed ? colors.inset : colors.surface,
  borderColor: dark ? LINE : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});

const alpha = (c, a, fallback) => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fallback;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

const tinted = (color, dark) => ({
  borderWidth: 1,
  backgroundColor: alpha(color, dark ? 0.14 : 0.08, '#F1F5F9'),
  borderColor: alpha(color, dark ? 0.36 : 0.24, 'rgba(15,23,42,0.08)'),
});

/* ---------- building blocks ---------- */

const Pill = ({ tone = 'neutral', palette, children }) => {
  const { colors, dark } = useThemeTokens();
  const box = palette.box[tone] || palette.box.neutral;
  const status = { green: colors.okSolid, amber: colors.warnSolid, red: colors.badSolid }[tone];
  const text = dark && !status ? colors.ink : palette.text[tone] || colors.body;
  const look = !dark ? { backgroundColor: box.backgroundColor } : status ? tinted(status, true) : surface(colors, true);
  return (
    <View style={[styles.pill, look]}>
      <View style={[styles.pillDot, { backgroundColor: text }]} />
      <Text style={[styles.pillText, { color: text }]}>{children}</Text>
    </View>
  );
};

const Btn = ({ icon: Icon, label, onPress, disabled, primary, color, small }) => {
  const { colors, dark } = useThemeTokens();
  const fg = color || (!primary ? colors.ink : dark ? ON_SOLID : '#FFFFFF');
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        primary
          ? { backgroundColor: dark ? SOLID : colors.accent, opacity: pressed ? 0.88 : 1 }
          : surface(colors, dark, pressed),
        disabled && { opacity: 0.5 },
      ]}
    >
      {Icon ? <Icon size={small ? 13 : 14} color={fg} /> : null}
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

// Selectable chip: glass when off, solid when on.
const Chip = ({ label, icon: Icon, count, on, onPress }) => {
  const { colors, dark } = useThemeTokens();
  const fg = on ? (dark ? ON_SOLID : '#FFFFFF') : colors.body;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        styles.chip,
        on ? { backgroundColor: dark ? SOLID : colors.accent } : surface(colors, dark, pressed),
      ]}
    >
      {Icon ? <Icon size={13} color={on ? fg : colors.muted} /> : null}
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
      {count ? <Text style={[styles.chipCount, { color: on ? fg : colors.muted }]}>{count}</Text> : null}
    </Pressable>
  );
};

const Segment = ({ items, value, onChange }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[styles.segment, surface(colors, dark)]}>
      {items.map(([v, label]) => {
        const on = value === v;
        return (
          <Pressable key={label} onPress={() => onChange(v)} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={[styles.segBtn, on && { backgroundColor: dark ? SOLID : colors.accent }]}>
            <Text style={[styles.btnText, { color: on ? (dark ? ON_SOLID : '#FFFFFF') : colors.body }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const IconTile = ({ icon: Icon }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[styles.iconTile, { backgroundColor: dark ? 'rgba(255,255,255,0.08)' : alpha(colors.accent, 0.12, colors.brandBg) }]}>
      <Icon size={16} color={dark ? colors.ink : colors.accent} />
    </View>
  );
};

/* ---------- event card ---------- */

const EventCard = ({ ev, open, onToggle, readOnly, past, palette, onEdit, onRemove, onConfirm }) => {
  const { colors, dark } = useThemeTokens();
  const info = typeInfo(ev.type);
  const tone = toneFor(colors, info.toneKey);
  const official = ev.source === 'official';
  const pending = isDraft(ev) && !official;
  const multi = isoOf(ev.startDate) !== endOf(ev);
  const meta = [
    info.label,
    multi && `to ${fmtDate(endOf(ev))} · ${daysBetween(ev.startDate, endOf(ev))} days`,
    ev.startTime && `${ev.startTime}–${ev.endTime}`,
  ].filter(Boolean).join(' · ');
  const Chevron = open ? ChevronUp : ChevronDown;

  return (
    <View style={[styles.card, surface(colors, dark), past && { opacity: 0.65 }]}>
      <View style={[styles.edge, { backgroundColor: tone.tx }]} />
      <View style={styles.trigger}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${ev.title}, ${fmtDate(ev.startDate)}, ${meta}`}
          style={({ pressed }) => [styles.triggerMain, pressed && { opacity: 0.7 }]}
        >
          <View style={[styles.date, { backgroundColor: tone.bg }]}>
            <Text style={[styles.day, { color: tone.tx }]}>{dayNum(ev.startDate)}</Text>
            <Text style={[styles.month, { color: tone.tx }]}>{monthShort(ev.startDate)}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={[styles.itemName, { color: colors.ink }]} numberOfLines={open ? undefined : 1}>{ev.title}</Text>
            <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={open ? undefined : 1}>{meta}</Text>
          </View>
          {ev.affectsClasses ? <Ban size={14} color={colors.badFg} /> : null}
          {pending ? <Pill tone="amber" palette={palette}>Draft</Pill> : official ? <Pill tone="green" palette={palette}>Official</Pill> : null}
        </Pressable>
        {pending && !readOnly ? (
          <Btn small primary icon={Check} label="Confirm" onPress={() => onConfirm(ev)} />
        ) : (
          <Chevron size={16} color={colors.muted} />
        )}
      </View>

      {open ? (
        <View style={[styles.body, { borderTopColor: dark ? LINE : colors.line }]}>
          {ev.lastAutoUpdate ? (
            <View style={styles.wrap}>
              <Pill tone="brand" palette={palette}>Updated automatically</Pill>
            </View>
          ) : null}
          {ev.note ? <Text style={[styles.sub, { color: colors.body }]}>{ev.note}</Text> : null}
          {ev.affectsClasses ? <Text style={[styles.meta, { color: colors.badFg }]}>Cancels classes on these days.</Text> : null}
          {pending ? <Text style={[styles.meta, { color: colors.warnFg }]}>Not active yet. Confirm it to apply.</Text> : null}
          {!readOnly ? (
            <View style={styles.actions}>
              <Btn icon={Pencil} label="Edit" onPress={() => onEdit(ev)} />
              <View style={styles.flex} />
              <Btn icon={official ? EyeOff : Trash2} label={official ? 'Hide' : 'Delete'} color={colors.badFg} onPress={() => onRemove(ev)} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

/* ---------- tab ---------- */

const CalendarTab = ({ setupId, readOnly }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { colors, dark } = useThemeTokens();
  const palette = useMemo(() => getTonePalette(colors), [colors]);

  const evKey = `setup:${setupId}:setupEvents`;
  const initEvents = (setupId ? getCached(evKey)?.value : null) || null;
  const [events, setEvents] = useState(() => (Array.isArray(initEvents) ? initEvents : []));
  const hasEventsRef = useRef(Array.isArray(initEvents));
  hasEventsRef.current = events.length > 0 || Array.isArray(initEvents);
  const [filter, setFilter] = useState('');
  const [showPast, setShowPast] = useState(false);
  const [openId, setOpenId] = useState(null);
  const netOffline = useNetworkOffline();
  const [offlineUncached, setOfflineUncached] = useState(false);
  const [loading, setLoading] = useState(!Array.isArray(initEvents));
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
    const canPersist = !readOnly;
    let cached = getCached(evKey)?.value;
    if (!cached && canPersist) cached = await hydratePersistedValue(evKey);
    if (Array.isArray(cached)) {
      setEvents((prev) => (isSameSnapshot(prev, cached) ? prev : cached));
      setLoading(false);
    }
    setError('');
    try {
      const list = await eventsApi.list(setupId);
      const isUncached = Boolean(list?._offlineUncached && !list.length && !Array.isArray(cached) && !hasEventsRef.current);
      setOfflineUncached(isUncached);
      setEvents((prev) => (isSameSnapshot(prev, list) ? prev : list));
      if (!list?._offlineUncached) {
        setCached(evKey, list, { persist: canPersist });
      }
    } catch (e) {
      if (!Array.isArray(cached) && !hasEventsRef.current) {
        if (isNetworkOfflineError(e)) setOfflineUncached(true);
        else setError(errMsg(e, 'Could not load calendar events'));
      }
    } finally {
      setLoading(false);
    }
  }, [setupId, evKey, readOnly]);

  useEffect(() => {
    load();
  }, [load]);

  useOnReconnect(load);

  useEffect(() => {
    if (loading || readOnly) return;
    if (searchParams.get('action') !== 'add') return;
    const type = searchParams.get('type');
    const validType = TYPES.some((t) => t.key === type) ? type : 'holiday';
    setEditing('new');
    setForm({
      ...blank,
      type: validType,
      affectsClasses: validType === 'quiz' ? 'false' : '',
    });
    setFormError('');
    const next = new URLSearchParams(searchParams);
    next.delete('action');
    next.delete('type');
    setSearchParams(next, { replace: true });
  }, [loading, readOnly, searchParams, setSearchParams]);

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
    <View style={styles.stack}>
      {items.map((ev, i) => (
        <FadeIn key={ev._id} delay={Math.min(i, 6) * 45}>
          <EventCard
            ev={ev}
            past={isPast}
            palette={palette}
            open={openId === ev._id}
            onToggle={() => setOpenId((id) => (id === ev._id ? null : ev._id))}
            readOnly={readOnly}
            onEdit={openForm}
            onRemove={setToRemove}
            onConfirm={confirm}
          />
        </FadeIn>
      ))}
    </View>
  );

  const PastChevron = showPast ? ChevronUp : ChevronDown;

  return (
    <View style={styles.stack}>
      {/* toolbar */}
      <View style={styles.toolbar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.flex} contentContainerStyle={styles.chips}>
          <Chip label="All" count={events.length} on={filter === ''} onPress={() => setFilter('')} />
          {TYPES.map((t) => (
            <Chip
              key={t.key}
              label={t.label}
              icon={t.icon}
              count={events.filter((e) => e.type === t.key).length || undefined}
              on={filter === t.key}
              onPress={() => setFilter(t.key)}
            />
          ))}
        </ScrollView>
        {!readOnly ? (
          <Pressable
            onPress={() => openForm(null)}
            accessibilityRole="button"
            accessibilityLabel="Add event"
            style={({ pressed }) => [styles.squareBtn, { backgroundColor: dark ? SOLID : colors.accent, opacity: pressed ? 0.88 : 1 }]}
          >
            <Plus size={18} color={dark ? ON_SOLID : '#FFFFFF'} />
          </Pressable>
        ) : null}
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}
      <Flash message={flashMsg} />
      <Warnings data={result} />
      {draftCount > 0 && !readOnly ? (
        <View style={[styles.note, tinted(colors.warnSolid, dark)]}>
          <AlertTriangle size={14} color={colors.warnFg} />
          <Text style={[styles.sub, styles.flex, { color: colors.warnFg }]}>
            {draftCount} draft{draftCount === 1 ? '' : 's'} to confirm. Drafts don't cancel classes.
          </Text>
        </View>
      ) : null}

      {loading ? (
        <SkeletonList count={4} />
      ) : filtered.length === 0 && (offlineUncached || (netOffline && events.length === 0)) && !filter ? (
        <OfflineEmptyCard
          title="Events aren't saved offline yet"
          text="Connect to the internet once to sync holidays, exams, and breaks."
          onRetry={load}
        />
      ) : filtered.length === 0 ? (
        <FadeIn>
          <View style={[styles.emptyBox, surface(colors, dark)]}>
            <IconTile icon={CalendarRange} />
            <Text style={[styles.itemName, { color: colors.ink }]}>
              {filter ? `No ${typeInfo(filter).label.toLowerCase()}s yet` : 'No calendar events'}
            </Text>
            <Text style={[styles.meta, styles.center, { color: colors.muted }]}>
              Add holidays, breaks, exams and quizzes. Confirmed holidays and breaks cancel the classes they cover.
            </Text>
            {!readOnly ? (
              <View style={{ marginTop: 6 }}>
                <Btn primary icon={Plus} label="Add event" onPress={() => openForm(null)} />
              </View>
            ) : null}
          </View>
        </FadeIn>
      ) : (
        <View style={{ gap: 12 }}>
          {groups.length === 0 ? (
            <Text style={[styles.meta, { color: colors.muted }]}>Nothing coming up. Past events are below.</Text>
          ) : null}
          {groups.map((g) => (
            <View key={g.key} style={{ gap: 6 }}>
              <Text style={[styles.section, { color: colors.muted }]}>{g.label}</Text>
              {list(g.items, false)}
            </View>
          ))}
          {past.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Pressable
                onPress={() => setShowPast((v) => !v)}
                accessibilityRole="button"
                accessibilityState={{ expanded: showPast }}
                style={({ pressed }) => [styles.pastToggle, surface(colors, dark, pressed)]}
              >
                <Text style={[styles.btnText, styles.flex, { color: colors.body }]}>Past events · {past.length}</Text>
                <PastChevron size={15} color={colors.muted} />
              </Pressable>
              {showPast ? list(past, true) : null}
            </View>
          ) : null}
        </View>
      )}

      {/* add / edit */}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add event' : 'Edit event'}>
        <View style={{ gap: 10 }}>
          {formError ? <Alert type="error">{formError}</Alert> : null}
          <View style={styles.wrap}>
            {TYPES.map((t) => (
              <Chip key={t.key} label={t.label} icon={t.icon} on={form.type === t.key} onPress={() => applyType(t.key)} />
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
              <Text style={[styles.itemName, { color: colors.body }]}>Cancels classes?</Text>
              <Segment
                items={[['', 'Default'], ['true', 'Yes'], ['false', 'No']]}
                value={form.affectsClasses}
                onChange={set('affectsClasses')}
              />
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
        <Text style={[styles.dialogText, { color: colors.body }]}>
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
  stack: { gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { gap: 6, paddingRight: 4 },
  chip: { height: 34, paddingHorizontal: 11, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipCount: { fontSize: 11, fontWeight: '700' },
  squareBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, padding: 11 },
  card: { borderRadius: 20, overflow: 'hidden' },
  edge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 13, paddingRight: 10 },
  triggerMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  body: { borderTopWidth: HAIR, paddingHorizontal: 13, paddingTop: 10, paddingBottom: 11, gap: 6 },
  date: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  day: { fontSize: 15, fontWeight: '800', lineHeight: 17 },
  month: { fontSize: 10, fontWeight: '600' },
  itemName: { fontSize: 13.5, lineHeight: 18, fontWeight: '700' },
  meta: { fontSize: 11.5, lineHeight: 16 },
  sub: { fontSize: 12.5, lineHeight: 18 },
  section: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', paddingHorizontal: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 22, paddingHorizontal: 9, borderRadius: 999 },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '700' },
  btn: { minHeight: 36, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  btnSmall: { minHeight: 30, paddingHorizontal: 10 },
  btnText: { fontSize: 12.5, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  iconTile: { width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  emptyBox: { borderRadius: 22, padding: 18, alignItems: 'center', gap: 6 },
  pastToggle: { minHeight: 40, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  row2: { flexDirection: 'row', gap: 8 },
  dialogText: { fontSize: 13, lineHeight: 19 },
});
export { surface, Pill, Btn, Chip };
export default CalendarTab;