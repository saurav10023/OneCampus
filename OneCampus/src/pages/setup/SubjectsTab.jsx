import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Archive, ArchiveRestore, BookOpen, Check, ChevronDown, ChevronUp, ListPlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react-native';
import { subjectsApi, errMsg } from '@/api/endpoints';
import { Alert, Badge, Button, Card, EmptyState, Field, Modal, Warnings } from '@/components/Ui';
import { FadeIn, Flash, SkeletonCards, Tabs, useFlash } from '@/components/Ux';
import BulkSubjects from '@/components/BulkSubjects';
import { useThemeTokens } from '@/styles/darkTheme';

const COLORS = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#8B5CF6', '#14B8A6'];
const VIEWS = [
  { key: 'active', label: 'Active' },
  { key: 'archived', label: 'Archived' },
  { key: 'all', label: 'All' },
];
const blank = { name: '', code: '', credits: '', targetPercentage: '', color: COLORS[0] };

const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

const Action = ({ icon: Icon, label, onPress, color, bg }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    style={({ pressed }) => [styles.action, { backgroundColor: bg, opacity: pressed ? 0.6 : 1 }]}
  >
    <Icon size={14} color={color} />
    <Text style={[styles.actionText, { color }]}>{label}</Text>
  </Pressable>
);

const SubjectsTab = ({ setupId, readOnly }) => {
  const { colors } = useThemeTokens();
  const [subjects, setSubjects] = useState([]);
  const [view, setView] = useState('active');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);
  const [loading, setLoading] = useState(true);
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
  const [confirmName, setConfirmName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const params = { limit: 100, sort: 'name' };
      if (view === 'active') params.isActive = true;
      if (view === 'archived') params.isActive = false;
      const data = await subjectsApi.list(setupId, params);
      setSubjects(data.subjects || []);
    } catch (e) {
      setError(errMsg(e, 'Could not load subjects'));
    } finally {
      setLoading(false);
    }
  }, [setupId, view]);

  useEffect(() => {
    load();
  }, [load]);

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
    try {
      if (s.isActive === false) await subjectsApi.restore(setupId, s._id);
      else await subjectsApi.archive(setupId, s._id);
      flash(s.isActive === false ? `"${s.name}" restored` : `"${s.name}" archived. Its history is kept.`);
      await load();
    } catch (err) {
      setError(errMsg(err, 'Could not update the subject'));
    }
  };

  const askDelete = async (s) => {
    setToDelete(s);
    setConfirmName('');
    setDeleteError('');
    setImpact(null);
    try {
      setImpact(await subjectsApi.deleteImpact(setupId, s._id));
    } catch {
      /* preview optional */
    }
  };

  const doDelete = async () => {
    setDeleting(true);
    setDeleteError('');
    try {
      await subjectsApi.remove(setupId, toDelete._id, confirmName);
      flash(`"${toDelete.name}" deleted`);
      setToDelete(null);
      await load();
    } catch (err) {
      setDeleteError(errMsg(err, 'Could not delete the subject'));
    } finally {
      setDeleting(false);
    }
  };

  const impactRows = impact ? Object.entries(impact).filter(([, v]) => typeof v === 'number') : [];
  const canAdd = !readOnly && view !== 'archived';
  const box = { backgroundColor: colors.surface, borderColor: colors.line };

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.toolbar}>
        <View style={[styles.searchBox, box]}>
          <Search size={16} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`Search ${subjects.length} subject${subjects.length === 1 ? '' : 's'}`}
            placeholderTextColor={colors.faint}
            style={[styles.searchInput, { color: colors.ink }]}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
              <X size={15} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        {canAdd ? (
          <>
            <Pressable onPress={() => setBulkOpen(true)} accessibilityRole="button" accessibilityLabel="Add many subjects" style={[styles.squareBtn, box]}>
              <ListPlus size={18} color={colors.ink} />
            </Pressable>
            <Pressable
              onPress={() => openForm(null)}
              accessibilityRole="button"
              accessibilityLabel="Add subject"
              style={[styles.squareBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
            >
              <Plus size={19} color="#FFFFFF" />
            </Pressable>
          </>
        ) : null}
      </View>

      <Tabs
        size="sm"
        value={view}
        onChange={(v) => {
          setView(v);
          setOpenId(null);
        }}
        items={VIEWS}
      />

      {error ? <Alert type="error">{error}</Alert> : null}
      <Flash message={flashMsg} />
      <Warnings data={result} />

      {loading ? (
        <SkeletonCards count={4} height={60} />
      ) : shown.length === 0 ? (
        <EmptyState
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
                <Button onPress={() => setBulkOpen(true)}>
                  <ListPlus size={15} color="#FFFFFF" />
                  <Text style={[styles.btnText, { color: '#FFFFFF' }]}>Add all at once</Text>
                </Button>
                <Button variant="glass" onPress={() => openForm(null)}>
                  <Plus size={15} color={colors.ink} />
                  <Text style={[styles.btnText, { color: colors.ink }]}>Add one subject</Text>
                </Button>
              </View>
            ) : null
          }
        />
      ) : (
        <FadeIn>
          <Card style={styles.list}>
            {shown.map((s, i) => {
              const c = s.color || COLORS[0];
              const archived = s.isActive === false;
              const open = openId === s._id;
              const meta = [
                s.code,
                s.credits != null && `${s.credits} credits`,
                s.targetPercentage != null && `${s.targetPercentage}% target`,
              ]
                .filter(Boolean)
                .join(', ');
              const Chevron = open ? ChevronUp : ChevronDown;
              return (
                <View key={s._id} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }}>
                  <Pressable
                    onPress={() => setOpenId(open ? null : s._id)}
                    disabled={readOnly}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.inset }]}
                  >
                    <View style={[styles.avatar, { backgroundColor: c, opacity: archived ? 0.5 : 1 }]}>
                      <Text style={styles.avatarText}>{initials(s.name)}</Text>
                    </View>
                    <View style={styles.flex}>
                      <Text style={[styles.name, { color: archived ? colors.muted : colors.ink }]} numberOfLines={1}>
                        {s.name}
                      </Text>
                      {meta ? (
                        <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={1}>
                          {meta}
                        </Text>
                      ) : null}
                    </View>
                    {s.origin === 'official' ? <Badge tone="green">Official</Badge> : null}
                    {archived ? <Badge tone="amber">Archived</Badge> : null}
                    {!readOnly ? <Chevron size={16} color={colors.faint} /> : null}
                  </Pressable>
                  {open && !readOnly ? (
                    <View style={styles.actions}>
                      {!archived ? (
                        <Action icon={Pencil} label="Edit" onPress={() => openForm(s)} color={colors.ink} bg={colors.inset} />
                      ) : null}
                      <Action
                        icon={archived ? ArchiveRestore : Archive}
                        label={archived ? 'Restore' : 'Archive'}
                        onPress={() => toggleArchive(s)}
                        color={colors.ink}
                        bg={colors.inset}
                      />
                      <Action icon={Trash2} label="Delete" onPress={() => askDelete(s)} color={colors.badFg} bg={colors.inset} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Card>
        </FadeIn>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add subject' : 'Edit subject'}>
        <View style={{ gap: 12 }}>
          {formError ? <Alert type="error">{formError}</Alert> : null}
          <Field label="Subject name" value={form.name} onChangeText={set('name')} placeholder="Operating Systems" required />
          <View style={styles.fields}>
            <View style={styles.flex}>
              <Field label="Code" value={form.code} onChangeText={set('code')} placeholder="CS301" />
            </View>
            <View style={styles.flex}>
              <Field label="Credits" type="number" value={form.credits} onChangeText={set('credits')} />
            </View>
            <View style={styles.flex}>
              <Field label="Target %" type="number" value={form.targetPercentage} onChangeText={set('targetPercentage')} placeholder="Default" />
            </View>
          </View>
          <Text style={[styles.meta, { color: colors.muted }]}>Leave target empty to use your setup target.</Text>
          <View style={styles.colorRow}>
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

      <Modal open={Boolean(toDelete)} onClose={() => !deleting && setToDelete(null)} title="Delete subject?">
        <View style={{ gap: 12 }}>
          <Alert type="warning">
            This permanently removes <Text style={{ fontWeight: '700' }}>{toDelete?.name}</Text>, its classes and attendance. Archive it instead to keep the history.
          </Alert>
          {impactRows.length > 0 ? (
            <Text style={[styles.meta, { color: colors.body }]}>
              Affected: {impactRows.map(([k, v]) => `${k.replace(/([A-Z])/g, ' $1').toLowerCase()} ${v}`).join(', ')}
            </Text>
          ) : null}
          {deleteError ? <Alert type="error">{deleteError}</Alert> : null}
          <Field label="Type the subject name to confirm" value={confirmName} onChangeText={setConfirmName} placeholder={toDelete?.name} />
          <View style={styles.rowWrap}>
            <Button variant="glass" disabled={deleting} onPress={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} disabled={confirmName !== toDelete?.name} onPress={doDelete}>
              Delete subject
            </Button>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  toolbar: { flexDirection: 'row', gap: 8 },
  searchBox: { flex: 1, height: 44, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  squareBtn: { width: 44, height: 44, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 0, borderRadius: 18, overflow: 'hidden' },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  avatar: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  name: { fontSize: 14.5, fontWeight: '600' },
  meta: { fontSize: 12.5, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  action: { flex: 1, minHeight: 40, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionText: { fontSize: 13, fontWeight: '700' },
  fields: { flexDirection: 'row', gap: 8 },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  swatch: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  btnText: { fontSize: 13.5, fontWeight: '600' },
});

export default SubjectsTab;