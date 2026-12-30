import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  Archive, ArchiveRestore, BookOpen, Check, ChevronDown, ChevronUp, ListPlus, Pencil, Plus, Search, Trash2, X,
} from 'lucide-react-native';
import { subjectsApi, errMsg } from '@/api/endpoints';
import { getCached, hydratePersistedValue, isSameSnapshot, setCached } from '@/lib/appCache';
import { isNetworkOfflineError, useNetworkOffline, useOnReconnect } from '@/lib/offlineQueue';
import { useSearchParams } from '@/lib/router';
import { getTonePalette } from '@/lib/attendance';
import { Alert, Button, Field, Modal, Warnings } from '@/components/Ui';
import OfflineEmptyCard from '@/components/OfflineEmptyCard';
import { FadeIn, Flash, SkeletonCards, useFlash } from '@/components/Ux';
import BulkSubjects from '@/components/BulkSubjects';
import ConfirmDeleteCountdown, { DELETE_DELAY_SECONDS } from '@/components/ConfirmDeleteCountdown';
import { useThemeTokens } from '@/styles/darkTheme';

const COLORS = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#8B5CF6', '#14B8A6'];
const VIEWS = [
  { key: 'active', label: 'Active' },
  { key: 'archived', label: 'Archived' },
  { key: 'all', label: 'All' },
];
const blank = { name: '', code: '', credits: '', targetPercentage: '', color: COLORS[0] };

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

const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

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

const Btn = ({ icon: Icon, label, onPress, disabled, primary, color }) => {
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
        primary
          ? { backgroundColor: dark ? SOLID : colors.accent, opacity: pressed ? 0.88 : 1 }
          : surface(colors, dark, pressed),
        disabled && { opacity: 0.5 },
      ]}
    >
      {Icon ? <Icon size={14} color={fg} /> : null}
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

const IconTile = ({ icon: Icon }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[styles.iconTile, { backgroundColor: dark ? 'rgba(255,255,255,0.08)' : alpha(colors.accent, 0.12, colors.brandBg) }]}>
      <Icon size={16} color={dark ? colors.ink : colors.accent} />
    </View>
  );
};

const Notice = ({ icon, title, text, action }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <FadeIn>
      <View style={[styles.emptyBox, surface(colors, dark)]}>
        <IconTile icon={icon} />
        <Text style={[styles.itemName, { color: colors.ink }]}>{title}</Text>
        <Text style={[styles.meta, styles.center, { color: colors.muted }]}>{text}</Text>
        {action || null}
      </View>
    </FadeIn>
  );
};

/* ---------- subject card ---------- */

const SubjectCard = ({ subject: s, open, busy, readOnly, palette, onToggle, onEdit, onArchive, onDelete }) => {
  const { colors, dark } = useThemeTokens();
  const c = s.color || COLORS[0];
  const archived = s.isActive === false;
  const meta = [
    s.code,
    s.credits != null && `${s.credits} credits`,
    s.targetPercentage != null && `${s.targetPercentage}% target`,
  ].filter(Boolean).join(' · ');
  const Chevron = open ? ChevronUp : ChevronDown;

  return (
    <View style={[styles.card, surface(colors, dark)]}>
      <View style={[styles.edge, { backgroundColor: archived ? colors.muted : c }]} />
      <Pressable
        onPress={onToggle}
        disabled={readOnly}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.trigger, pressed && { opacity: 0.7 }]}
      >
        <View style={[styles.avatar, { backgroundColor: alpha(c, dark ? 0.2 : 0.14, colors.inset), opacity: archived ? 0.55 : 1 }]}>
          <Text style={[styles.avatarText, { color: c }]}>{initials(s.name)}</Text>
        </View>
        <View style={styles.flex1}>
          <Text numberOfLines={1} style={[styles.itemName, { color: archived ? colors.muted : colors.ink }]}>{s.name}</Text>
          {meta ? <Text numberOfLines={1} style={[styles.meta, { color: colors.muted }]}>{meta}</Text> : null}
        </View>
        {archived ? (
          <Pill tone="amber" palette={palette}>Archived</Pill>
        ) : s.origin === 'official' ? (
          <Pill tone="green" palette={palette}>Official</Pill>
        ) : null}
        {!readOnly ? <Chevron size={16} color={colors.muted} /> : null}
      </Pressable>

      {open && !readOnly ? (
        <View style={[styles.body, { borderTopColor: dark ? LINE : colors.line }]}>
          <View style={styles.actions}>
            {!archived ? <Btn icon={Pencil} label="Edit" onPress={onEdit} /> : null}
            <Btn
              icon={archived ? ArchiveRestore : Archive}
              label={busy ? 'Saving…' : archived ? 'Restore' : 'Archive'}
              disabled={busy}
              onPress={onArchive}
            />
            <View style={styles.flex1} />
            <Btn icon={Trash2} label="Delete" color={colors.badFg} disabled={busy} onPress={onDelete} />
          </View>
        </View>
      ) : null}
    </View>
  );
};

/* ---------- tab ---------- */

const SubjectsTab = ({ setupId, readOnly }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { colors, dark } = useThemeTokens();
  const palette = useMemo(() => getTonePalette(colors), [colors]);

  const [view, setView] = useState(() => {
    const v = searchParams.get('view');
    return VIEWS.some((x) => x.key === v) ? v : 'active';
  });
  const subKey = `setup:${setupId}:subjects:${view}`;
  const initSubj = (setupId ? getCached(subKey)?.value : null) || null;
  const [subjects, setSubjects] = useState(() => (Array.isArray(initSubj) ? initSubj : []));
  const subjectsRef = useRef(subjects);
  subjectsRef.current = subjects;

  useEffect(() => {
    const v = searchParams.get('view');
    if (v && VIEWS.some((x) => x.key === v)) setView(v);
  }, [searchParams]);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const netOffline = useNetworkOffline();
  const [offlineUncached, setOfflineUncached] = useState(false);
  const [loading, setLoading] = useState(!Array.isArray(initSubj));
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [flashMsg, flash] = useFlash();

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);

  const [toDelete, setToDelete] = useState(null);
  const [impact, setImpact] = useState(null);
  const [deleteStep, setDeleteStep] = useState('confirm'); // 'confirm' | 'counting' | 'deleting'
  const [deleteError, setDeleteError] = useState('');

  const load = useCallback(async () => {
    const canPersist = !readOnly && view === 'active';
    let cached = getCached(subKey)?.value;
    if (!cached && canPersist) cached = await hydratePersistedValue(subKey);
    if (Array.isArray(cached)) {
      setSubjects((prev) => (isSameSnapshot(prev, cached) ? prev : cached));
      setLoading(false);
    }
    setError('');
    try {
      const params = { limit: 100, sort: 'name' };
      if (view === 'active') params.isActive = true;
      if (view === 'archived') params.isActive = false;
      const data = await subjectsApi.list(setupId, params);
      const list = data.subjects || [];
      const isUncached = Boolean(data?.uncached && list.length === 0 && !Array.isArray(cached) && !subjectsRef.current?.length);
      setOfflineUncached(isUncached);
      setSubjects((prev) => (isSameSnapshot(prev, list) ? prev : list));
      if (!data?.uncached) {
        setCached(subKey, list, { persist: canPersist });
      }
    } catch (e) {
      if (!Array.isArray(cached) && !subjectsRef.current?.length) {
        if (isNetworkOfflineError(e)) setOfflineUncached(true);
        else setError(errMsg(e, 'Could not load subjects'));
      }
    } finally {
      setLoading(false);
    }
  }, [setupId, view, subKey, readOnly]);

  useEffect(() => {
    load();
  }, [load]);

  useOnReconnect(load);

  useEffect(() => {
    if (loading || readOnly) return;
    const action = searchParams.get('action');
    if (action === 'add') {
      setEditing('new');
      setForm(blank);
      setFormError('');
    } else if (action === 'bulk') {
      setBulkOpen(true);
    } else {
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.delete('action');
    setSearchParams(next, { replace: true });
  }, [loading, readOnly, searchParams, setSearchParams]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return subjects;
    return subjects.filter((s) => `${s.name} ${s.code || ''}`.toLowerCase().includes(q));
  }, [subjects, query]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const openForm = (s) => {
    setEditing(s || 'new');
    setForm(
      s
        ? {
            name: s.name || '',
            code: s.code || '',
            credits: s.credits != null ? String(s.credits) : '',
            targetPercentage: s.targetPercentage != null ? String(s.targetPercentage) : '',
            color: s.color || COLORS[0],
          }
        : blank
    );
    setFormError('');
  };

  const save = async () => {
    if (!form.name.trim()) {
      setFormError('Enter a subject name.');
      return;
    }
    setSaving(true);
    setFormError('');
    const isNew = editing === 'new';
    const body = { name: form.name.trim(), code: form.code.trim(), color: form.color };
    if (form.credits !== '') body.credits = Number(form.credits);
    else if (!isNew) body.credits = null;
    if (form.targetPercentage !== '') body.targetPercentage = Number(form.targetPercentage);
    else if (!isNew) body.targetPercentage = null;

    try {
      const data = isNew ? await subjectsApi.create(setupId, body) : await subjectsApi.update(setupId, editing._id, body);
      setResult(data);
      setEditing(null);
      flash(isNew ? `"${body.name}" added` : 'Subject updated');
      await load();
    } catch (err) {
      setFormError(errMsg(err, 'Could not save the subject'));
    } finally {
      setSaving(false);
    }
  };

  const toggleArchive = async (s) => {
    setBusyId(s._id);
    setError('');
    try {
      if (s.isActive === false) await subjectsApi.restore(setupId, s._id);
      else await subjectsApi.archive(setupId, s._id);
      flash(s.isActive === false ? `"${s.name}" restored` : `"${s.name}" archived. Its history is kept.`);
      await load();
    } catch (err) {
      setError(errMsg(err, 'Could not update the subject'));
    } finally {
      setBusyId(null);
    }
  };

  const askDelete = async (s) => {
    setToDelete(s);
    setDeleteStep('confirm');
    setDeleteError('');
    setImpact(null);
    try {
      setImpact(await subjectsApi.deleteImpact(setupId, s._id));
    } catch {
      /* preview optional */
    }
  };

  const doDelete = async () => {
    if (!toDelete) return;
    setDeleteStep('deleting');
    setDeleteError('');
    try {
      await subjectsApi.remove(setupId, toDelete._id, toDelete.name);
      flash(`"${toDelete.name}" deleted`);
      setToDelete(null);
      await load();
    } catch (err) {
      setDeleteError(errMsg(err, 'Could not delete the subject'));
      setDeleteStep('confirm');
    }
  };

  const impactRows = impact ? Object.entries(impact).filter(([, v]) => typeof v === 'number') : [];
  const canAdd = !readOnly && view !== 'archived';

  return (
    <View style={styles.stack}>
      {/* toolbar */}
      <View style={styles.toolbar}>
        <View style={[styles.searchBox, surface(colors, dark)]}>
          <Search size={15} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`Search ${subjects.length} subject${subjects.length === 1 ? '' : 's'}`}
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

      {/* segmented filter */}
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
      <Warnings data={result} />

      {loading ? (
        <SkeletonCards count={4} height={60} />
      ) : shown.length === 0 && (offlineUncached || (netOffline && subjects.length === 0)) && !query ? (
        <OfflineEmptyCard
          title="Subjects aren't saved offline yet"
          text="Connect to the internet once to load your subjects for offline use."
          onRetry={load}
        />
      ) : shown.length === 0 ? (
        <Notice
          icon={query ? Search : BookOpen}
          title={query ? 'No subjects match your search' : view === 'archived' ? 'No archived subjects' : 'No subjects yet'}
          text={
            query
              ? 'Try a different name or code.'
              : view === 'archived'
                ? 'Subjects you archive keep their history and appear here.'
                : 'Add the subjects you study this semester, then build your weekly classes on top.'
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
            <FadeIn key={s._id} delay={Math.min(i, 6) * 45}>
              <SubjectCard
                subject={s}
                open={openId === s._id}
                busy={busyId === s._id}
                readOnly={readOnly}
                palette={palette}
                onToggle={() => setOpenId(openId === s._id ? null : s._id)}
                onEdit={() => openForm(s)}
                onArchive={() => toggleArchive(s)}
                onDelete={() => askDelete(s)}
              />
            </FadeIn>
          ))}
        </View>
      )}

      {/* add / edit */}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add subject' : 'Edit subject'}>
        <View style={{ gap: 12 }}>
          {formError ? <Alert type="error">{formError}</Alert> : null}
          <Field label="Subject name" value={form.name} onChangeText={set('name')} placeholder="Operating Systems" required />
          <View style={styles.fields}>
            <View style={styles.flex1}>
              <Field label="Code" value={form.code} onChangeText={set('code')} placeholder="CS301" />
            </View>
            <View style={styles.flex1}>
              <Field label="Credits" type="number" value={form.credits} onChangeText={set('credits')} />
            </View>
            <View style={styles.flex1}>
              <Field label="Target %" type="number" value={form.targetPercentage} onChangeText={set('targetPercentage')} placeholder="Default" />
            </View>
          </View>
          <Text style={[styles.meta, { color: colors.muted }]}>Leave target empty to use your setup target.</Text>
          <View style={[styles.colorRow, surface(colors, dark)]}>
            {COLORS.map((c, i) => {
              const on = form.color === c;
              return (
                <Pressable
                  key={c}
                  onPress={() => set('color')(c)}
                  hitSlop={4}
                  accessibilityRole="radio"
                  accessibilityLabel={`Colour ${i + 1}`}
                  accessibilityState={{ checked: on }}
                  style={[styles.swatch, { backgroundColor: c }, on && { borderWidth: 2.5, borderColor: colors.ink }]}
                >
                  {on ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Button onPress={save} loading={saving}>
            {editing === 'new' ? 'Add subject' : 'Save changes'}
          </Button>
        </View>
      </Modal>

      <BulkSubjects
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        existing={subjects}
        withCredits
        createOne={({ name, code, credits }, i) =>
          subjectsApi.create(setupId, {
            name,
            ...(code ? { code } : {}),
            ...(credits !== '' ? { credits: Number(credits) } : {}),
            color: COLORS[(subjects.length + i) % COLORS.length],
          })
        }
        onDone={(n) => {
          flash(`${n} subject${n === 1 ? '' : 's'} added`);
          load();
        }}
      />

      {/* delete */}
      <Modal
        open={Boolean(toDelete)}
        onClose={() => deleteStep !== 'deleting' && setToDelete(null)}
        title={deleteStep === 'confirm' ? 'Delete subject?' : `Deleting ${toDelete?.name || 'subject'}`}
      >
        {deleteStep === 'confirm' ? (
          <View style={{ gap: 12 }}>
            <View style={[styles.warning, tinted(colors.badSolid, dark)]}>
              <Text style={[styles.dialogText, { color: colors.badFg }]}>
                This permanently removes <Text style={{ fontWeight: '700' }}>{toDelete?.name}</Text>, its classes and attendance. Archive it instead to keep the history.
              </Text>
            </View>
            {impactRows.length > 0 ? (
              <Text style={[styles.meta, { color: colors.body }]}>
                Affected: {impactRows.map(([k, v]) => `${k.replace(/([A-Z])/g, ' $1').toLowerCase()} ${v}`).join(', ')}
              </Text>
            ) : null}
            {deleteError ? <Alert type="error">{deleteError}</Alert> : null}
            <View style={styles.rowWrap}>
              <Button variant="glass" onPress={() => setToDelete(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onPress={() => {
                  setDeleteError('');
                  setDeleteStep('counting');
                }}
              >
                Confirm delete ({DELETE_DELAY_SECONDS}s timer)
              </Button>
            </View>
          </View>
        ) : (
          <ConfirmDeleteCountdown
            seconds={DELETE_DELAY_SECONDS}
            busy={deleteStep === 'deleting'}
            itemLabel="this subject"
            onStop={() => setToDelete(null)}
            onComplete={doDelete}
          />
        )}
      </Modal>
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
  fields: { flexDirection: 'row', gap: 8 },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, borderRadius: 12, padding: 8 },
  swatch: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  warning: { borderRadius: 12, padding: 10 },
  dialogText: { fontSize: 13, lineHeight: 19 },
});

export default SubjectsTab;