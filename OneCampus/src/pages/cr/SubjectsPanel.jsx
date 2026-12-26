import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  Archive, ArchiveRestore, BookOpen, ChevronDown, ChevronUp, ListPlus, Pencil, Plus, Search, X,
} from 'lucide-react-native';
import { officialSchedulesApi, errMsg } from '@/api/endpoints';
import { getCached, hydratePersistedValue, isSameSnapshot, setCached } from '@/lib/appCache';
import { getTonePalette } from '@/lib/attendance';
import { isWithdrawn } from '@/lib/prompt';
import { Alert, Field } from '@/components/Ui';
import { FadeIn, Flash, SkeletonCards, useFlash } from '@/components/Ux';
import { FormModal, useNoteDialog } from '@/components/FormKit';
import BulkSubjects from '@/components/BulkSubjects';
import { useThemeTokens } from '@/styles/darkTheme';

const api = officialSchedulesApi.subjects;
const idOf = (x) => x?._id || x?.id;
const blank = { name: '', code: '', note: '' };
const MAX_SCHEDULE_SUBJECTS = 20;
const COLORS = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#8B5CF6', '#14B8A6'];
const VIEWS = [
  { key: 'active', label: 'Active' },
  { key: 'withdrawn', label: 'Withdrawn' },
  { key: 'all', label: 'All' },
];

/* ---------- glass helpers (same as SubjectsTab) ---------- */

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

const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

// Official subjects may have no colour, so derive a stable one from the id.
const colorOf = (s) =>
  s.color || COLORS[[...String(idOf(s))].reduce((n, ch) => n + ch.charCodeAt(0), 0) % COLORS.length];

/* ---------- small building blocks ---------- */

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

const Btn = ({ icon: Icon, label, onPress, primary }) => {
  const { colors, dark } = useThemeTokens();
  const fg = !primary ? colors.ink : dark ? ON_SOLID : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        primary
          ? { backgroundColor: dark ? SOLID : colors.accent, opacity: pressed ? 0.88 : 1 }
          : surface(colors, dark, pressed),
      ]}
    >
      <Icon size={14} color={fg} />
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

const SquareBtn = ({ icon: Icon, label, onPress, primary }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.squareBtn,
        primary
          ? { backgroundColor: dark ? SOLID : colors.accent, opacity: pressed ? 0.88 : 1 }
          : surface(colors, dark, pressed),
      ]}
    >
      <Icon size={18} color={primary ? (dark ? ON_SOLID : '#FFFFFF') : colors.ink} />
    </Pressable>
  );
};

const Notice = ({ icon: Icon, title, text, action }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <FadeIn>
      <View style={[styles.emptyBox, surface(colors, dark)]}>
        <View style={[styles.iconTile, { backgroundColor: dark ? 'rgba(255,255,255,0.08)' : alpha(colors.accent, 0.12, colors.brandBg) }]}>
          <Icon size={16} color={dark ? colors.ink : colors.accent} />
        </View>
        <Text style={[styles.itemName, { color: colors.ink }]}>{title}</Text>
        <Text style={[styles.meta, styles.center, { color: colors.muted }]}>{text}</Text>
        {action || null}
      </View>
    </FadeIn>
  );
};

/* ---------- subject card ---------- */

const SubjectCard = ({ subject: s, open, readOnly, palette, onToggle, onEdit, onWithdraw }) => {
  const { colors, dark } = useThemeTokens();
  const c = colorOf(s);
  const withdrawn = isWithdrawn(s);
  const Chevron = open ? ChevronUp : ChevronDown;

  return (
    <View style={[styles.card, surface(colors, dark)]}>
      <View style={[styles.edge, { backgroundColor: withdrawn ? colors.muted : c }]} />
      <Pressable
        onPress={onToggle}
        disabled={readOnly}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.trigger, pressed && { opacity: 0.7 }]}
      >
        <View style={[styles.avatar, { backgroundColor: alpha(c, dark ? 0.2 : 0.14, colors.inset), opacity: withdrawn ? 0.55 : 1 }]}>
          <Text style={[styles.avatarText, { color: c }]}>{initials(s.name)}</Text>
        </View>
        <View style={styles.flex1}>
          <Text numberOfLines={1} style={[styles.itemName, { color: withdrawn ? colors.muted : colors.ink }]}>{s.name}</Text>
          <Text numberOfLines={1} style={[styles.meta, { color: colors.muted }]}>{s.code || 'No code'}</Text>
        </View>
        {withdrawn ? <Pill tone="amber" palette={palette}>Withdrawn</Pill> : null}
        {!readOnly ? <Chevron size={16} color={colors.muted} /> : null}
      </Pressable>

      {open && !readOnly ? (
        <View style={[styles.body, { borderTopColor: dark ? LINE : colors.line }]}>
          <View style={styles.actions}>
            {!withdrawn ? <Btn icon={Pencil} label="Edit" onPress={onEdit} /> : null}
            <Btn
              icon={withdrawn ? ArchiveRestore : Archive}
              label={withdrawn ? 'Restore' : 'Withdraw'}
              onPress={onWithdraw}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
};

/* ---------- panel ---------- */

const SubjectsPanel = ({ scheduleId, readOnly, onChanged }) => {
  const { colors, dark } = useThemeTokens();
  const palette = useMemo(() => getTonePalette(colors), [colors]);

  const key = `crSchedule:${scheduleId}:subjects`;
  const initList = (scheduleId ? getCached(key)?.value : null) || null;
  const [list, setList] = useState(() => (Array.isArray(initList) ? initList : []));
  const listRef = useRef(list);
  listRef.current = list;
  const [view, setView] = useState('active');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);
  const [loading, setLoading] = useState(!Array.isArray(initList));
  const [error, setError] = useState('');
  const [flashMsg, flash] = useFlash();

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [initial, setInitial] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [ask, noteDialog] = useNoteDialog();

  const load = useCallback(async () => {
    const canPersist = !readOnly;
    let cached = getCached(key)?.value;
    if (!cached && canPersist) cached = await hydratePersistedValue(key);
    if (Array.isArray(cached)) {
      setList((prev) => (isSameSnapshot(prev, cached) ? prev : cached));
      setLoading(false);
    }
    try {
      const next = await api.list(scheduleId);
      setList((prev) => (isSameSnapshot(prev, next) ? prev : next));
      setCached(key, next, { persist: canPersist });
      setError('');
    } catch (e) {
      if (!Array.isArray(cached) && !listRef.current?.length) {
        setError(errMsg(e, 'Could not load subjects'));
      }
    } finally {
      setLoading(false);
    }
  }, [scheduleId, key, readOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const activeList = useMemo(() => list.filter((s) => !isWithdrawn(s)), [list]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list
      .filter((s) => view === 'all' || isWithdrawn(s) === (view === 'withdrawn'))
      .filter((s) => !q || `${s.name} ${s.code || ''}`.toLowerCase().includes(q))
      .sort(
        (a, b) =>
          Number(isWithdrawn(a)) - Number(isWithdrawn(b)) ||
          (a.name || '').localeCompare(b.name || '')
      );
  }, [list, view, query]);

  const dirty = Boolean(editing) && JSON.stringify(form) !== initial;

  const openForm = (s) => {
    const f = s ? { name: s.name || '', code: s.code || '', note: '' } : blank;
    setEditing(s || 'new');
    setForm(f);
    setInitial(JSON.stringify(f));
    setErrors({});
    setFormError('');
  };

  const setField = (k) => (v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const validate = () => {
    const errs = {};
    const name = form.name.trim();
    const code = form.code.trim();
    if (!name) errs.name = 'Enter the subject name.';
    else if (name.length > 80) errs.name = 'Keep the name under 80 characters.';
    if (code) {
      const clash = activeList.some(
        (s) => idOf(s) !== idOf(editing) && (s.code || '').toLowerCase() === code.toLowerCase()
      );
      if (clash) errs.code = 'Another subject already uses this code.';
    }
    return errs;
  };

  const save = async () => {
    if (saving) return;
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    setFormError('');
    const isNew = editing === 'new';
    const body = { name: form.name.trim(), code: form.code.trim() };
    if (form.note.trim()) body.note = form.note.trim();
    try {
      if (isNew) await api.create(scheduleId, body);
      else await api.update(scheduleId, idOf(editing), body);
      setEditing(null);
      flash(isNew ? `"${body.name}" added` : 'Subject updated');
      await load();
      onChanged?.();
    } catch (err) {
      setFormError(errMsg(err, 'Could not save the subject'));
    } finally {
      setSaving(false);
    }
  };

  const toggleWithdraw = (s) => {
    const withdrawn = isWithdrawn(s);
    ask({
      title: withdrawn ? 'Restore subject' : 'Withdraw subject',
      message: withdrawn
        ? `"${s.name}" will be part of the schedule again.`
        : `"${s.name}" will be removed from the schedule. You can restore it later.`,
      confirmLabel: withdrawn ? 'Restore' : 'Withdraw',
      tone: withdrawn ? 'primary' : 'danger',
      run: async (note) => {
        if (withdrawn) await api.restore(scheduleId, idOf(s), note);
        else await api.withdraw(scheduleId, idOf(s), note);
        flash(`"${s.name}" ${withdrawn ? 'restored' : 'withdrawn'}`);
        await load();
        onChanged?.();
      },
    });
  };

  const canAdd = !readOnly && view !== 'withdrawn';

  return (
    <View style={styles.stack}>
      <View style={styles.toolbar}>
        <View style={[styles.searchBox, surface(colors, dark)]}>
          <Search size={15} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`Search ${shown.length} subject${shown.length === 1 ? '' : 's'}`}
            placeholderTextColor={colors.faint}
            style={[styles.searchInput, { color: colors.ink }]}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
              <X size={14} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        {canAdd ? (
          <>
            <SquareBtn icon={ListPlus} label="Add many subjects" onPress={() => setBulkOpen(true)} />
            <SquareBtn primary icon={Plus} label="Add subject" onPress={() => openForm(null)} />
          </>
        ) : null}
      </View>

      <View style={[styles.segment, surface(colors, dark)]}>
        {VIEWS.map(({ key, label }) => {
          const on = view === key;
          return (
            <Pressable
              key={key}
              onPress={() => {
                setView(key);
                setOpenId(null);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[styles.segBtn, on && { backgroundColor: dark ? SOLID : colors.accent }]}
            >
              <Text style={[styles.btnText, { color: on ? (dark ? ON_SOLID : '#FFFFFF') : colors.body }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}
      <Flash message={flashMsg} />

      {loading ? (
        <SkeletonCards count={4} height={60} />
      ) : shown.length === 0 ? (
        <Notice
          icon={query ? Search : BookOpen}
          title={query ? 'No subjects match your search' : view === 'withdrawn' ? 'No withdrawn subjects' : 'No subjects yet'}
          text={
            query
              ? 'Try a different name or code.'
              : view === 'withdrawn'
                ? 'Subjects you withdraw appear here and can be restored.'
                : 'Add the subjects for your section. Weekly classes are attached to them.'
          }
          action={
            canAdd && !query ? (
              <View style={styles.rowWrap}>
                <Btn primary icon={ListPlus} label="Add all at once" onPress={() => setBulkOpen(true)} />
                <Btn icon={Plus} label="Add one subject" onPress={() => openForm(null)} />
              </View>
            ) : null
          }
        />
      ) : (
        <View style={styles.stack}>
          {shown.map((s, i) => (
            <FadeIn key={idOf(s)} delay={Math.min(i, 6) * 45}>
              <SubjectCard
                subject={s}
                open={openId === idOf(s)}
                readOnly={readOnly}
                palette={palette}
                onToggle={() => setOpenId(openId === idOf(s) ? null : idOf(s))}
                onEdit={() => openForm(s)}
                onWithdraw={() => toggleWithdraw(s)}
              />
            </FadeIn>
          ))}
        </View>
      )}

      <FormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add subject' : 'Edit subject'}
        onSubmit={save}
        submitLabel={editing === 'new' ? 'Add subject' : 'Save changes'}
        saving={saving}
        dirty={dirty}
        error={formError}
      >
        <Field
          label="Subject name"
          value={form.name}
          onChangeText={setField('name')}
          error={errors.name}
          placeholder="Operating Systems"
        />
        <Field
          label="Code (optional)"
          value={form.code}
          onChangeText={setField('code')}
          error={errors.code}
          placeholder="CS301"
        />
        <Field label="Note for the history (optional)" value={form.note} onChangeText={setField('note')} />
      </FormModal>

      <BulkSubjects
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        existing={activeList}
        activeCount={activeList.length}
        maxTotal={MAX_SCHEDULE_SUBJECTS}
        createOne={({ name, code }) => api.create(scheduleId, { name, ...(code ? { code } : {}) })}
        onDone={() => {
          load();
          onChanged?.();
        }}
      />

      {noteDialog}
    </View>
  );
};

const styles = StyleSheet.create({
  stack: { gap: 8 },
  flex1: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  toolbar: { flexDirection: 'row', gap: 8 },
  searchBox: { flex: 1, height: 40, borderRadius: 12, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7 },
  searchInput: { flex: 1, fontSize: 13.5, paddingVertical: 0 },
  squareBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 20, overflow: 'hidden' },
  edge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 13, paddingRight: 10, paddingVertical: 10 },
  body: { borderTopWidth: HAIR, paddingHorizontal: 13, paddingBottom: 11 },
  avatar: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 12.5, fontWeight: '800' },
  itemName: { fontSize: 13.5, lineHeight: 18, fontWeight: '700' },
  meta: { fontSize: 11.5, lineHeight: 16 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 22, paddingHorizontal: 9, borderRadius: 999 },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '700' },
  btn: { minHeight: 36, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  btnText: { fontSize: 12.5, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  iconTile: { width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  emptyBox: { borderRadius: 22, padding: 18, alignItems: 'center', gap: 6 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 6 },
});

export default SubjectsPanel;