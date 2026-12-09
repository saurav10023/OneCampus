import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  Check,
  ListPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react-native';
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
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || '?';

const SubjectsTab = ({ setupId, readOnly }) => {
  const { colors } = useThemeTokens();
  const [subjects, setSubjects] = useState([]);
  const [view, setView] = useState('active');
  const [query, setQuery] = useState('');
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
      const data = isNew
        ? await subjectsApi.create(setupId, body)
        : await subjectsApi.update(setupId, editing._id, body);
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
      flash(
        s.isActive === false
          ? `"${s.name}" restored`
          : `"${s.name}" archived. Its history is kept.`
      );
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

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.toolbar}>
        <Tabs size="sm" value={view} onChange={setView} items={VIEWS} />
        <View style={styles.searchActions}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <Search size={16} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search subjects"
              placeholderTextColor={colors.faint}
              style={[styles.searchInput, { color: colors.ink }]}
            />
          </View>
          {canAdd ? (
            <View style={styles.addBtns}>
              <Button size="sm" variant="glass" onPress={() => setBulkOpen(true)}>
                <ListPlus size={15} color={colors.ink} />
                <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>Add many</Text>
              </Button>
              <Button size="sm" onPress={() => openForm(null)}>
                <Plus size={15} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>
                  Add subject
                </Text>
              </Button>
            </View>
          ) : null}
        </View>
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}
      <Flash message={flashMsg} />
      <Warnings data={result} />

      {loading ? (
        <SkeletonCards count={4} height={96} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={query ? Search : BookOpen}
          title={
            query
              ? 'No subjects match your search'
              : view === 'archived'
              ? 'No archived subjects'
              : 'No subjects yet'
          }
          text={
            query
              ? 'Try a different name or code.'
              : view === 'archived'
              ? 'Subjects you archive keep their history and appear here.'
              : 'Add the subjects you study this semester, then build your weekly classes on top.'
          }
          action={
            canAdd && !query ? (
              <View style={styles.emptyActions}>
                <Button onPress={() => setBulkOpen(true)}>
                  <ListPlus size={15} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Add all at once</Text>
                </Button>
                <Button variant="glass" onPress={() => openForm(null)}>
                  <Plus size={15} color={colors.ink} />
                  <Text style={{ color: colors.ink, fontWeight: '600' }}>Add one subject</Text>
                </Button>
              </View>
            ) : null
          }
        />
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={[styles.countText, { color: colors.muted }]}>
            {shown.length} subject{shown.length === 1 ? '' : 's'}
          </Text>
          {shown.map((s, i) => {
            const c = s.color || '#6366F1';
            const archived = s.isActive === false;
            return (
              <FadeIn key={s._id} delay={Math.min(i, 8) * 35}>
                <Card style={[styles.card, archived ? { opacity: 0.75 } : null]}>
                  <View style={[styles.bar, { backgroundColor: c }]} />
                  <View style={styles.cardBody}>
                    <View style={[styles.avatar, { backgroundColor: c }]}>
                      <Text style={styles.avatarText}>{initials(s.name)}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.subjName, { color: colors.ink }]} numberOfLines={1}>
                        {s.name}
                      </Text>
                      <View style={styles.badges}>
                        {s.code ? <Badge tone="brand">{s.code}</Badge> : null}
                        {s.credits != null ? <Badge>{s.credits} credits</Badge> : null}
                        {s.targetPercentage != null ? (
                          <Badge>{s.targetPercentage}% target</Badge>
                        ) : null}
                        {s.origin === 'official' ? <Badge tone="green">Official</Badge> : null}
                        {archived ? <Badge tone="amber">Archived</Badge> : null}
                      </View>
                    </View>
                    {!readOnly ? (
                      <View style={styles.cardActions}>
                        {!archived ? (
                          <TouchableOpacity onPress={() => openForm(s)} style={styles.iconBtn}>
                            <Pencil size={16} color={colors.muted} />
                          </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity onPress={() => toggleArchive(s)} style={styles.iconBtn}>
                          {archived ? (
                            <ArchiveRestore size={16} color={colors.muted} />
                          ) : (
                            <Archive size={16} color={colors.muted} />
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => askDelete(s)} style={styles.iconBtn}>
                          <Trash2 size={16} color={colors.badFg} />
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                </Card>
              </FadeIn>
            );
          })}
        </View>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add subject' : 'Edit subject'}
      >
        <View style={{ gap: 14 }}>
          {formError ? <Alert type="error">{formError}</Alert> : null}

          <View style={[styles.previewBox, { backgroundColor: colors.inset }]}>
            <View style={[styles.avatar, { backgroundColor: form.color }]}>
              <Text style={styles.avatarText}>{initials(form.name)}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.previewName, { color: colors.ink }]} numberOfLines={1}>
                {form.name.trim() || 'Subject name'}
              </Text>
              <Text style={[styles.previewCode, { color: colors.muted }]}>
                {form.code.trim() || 'Code'}
              </Text>
            </View>
          </View>

          <Field
            label="Subject name"
            value={form.name}
            onChangeText={set('name')}
            placeholder="Operating Systems"
            required
          />
          <Field label="Code" value={form.code} onChangeText={set('code')} placeholder="CS301" />
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Field
                label="Credits"
                type="number"
                value={form.credits}
                onChangeText={set('credits')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Target %"
                type="number"
                value={form.targetPercentage}
                onChangeText={set('targetPercentage')}
                placeholder="Setup default"
                hint={editing !== 'new' ? 'Empty = use setup target.' : undefined}
              />
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={[styles.colorLabel, { color: colors.body }]}>Colour</Text>
            <View style={styles.colorRow}>
              {COLORS.map((c) => {
                const on = form.color === c;
                return (
                  <TouchableOpacity
                    key={c}
                    onPress={() => setForm((f) => ({ ...f, color: c }))}
                    activeOpacity={0.8}
                    style={[
                      styles.swatch,
                      { backgroundColor: c },
                      on ? { borderWidth: 3, borderColor: colors.ink } : null,
                    ]}
                  >
                    {on ? <Check size={15} color="#FFFFFF" strokeWidth={3} /> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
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

      <Modal
        open={Boolean(toDelete)}
        onClose={() => !deleting && setToDelete(null)}
        title="Delete subject?"
      >
        <View style={{ gap: 14 }}>
          <Alert type="warning">
            Deleting <Text style={{ fontWeight: '700' }}>{toDelete?.name}</Text> permanently removes its classes and attendance. If you only want it out of the way, archive it instead. History is kept.
          </Alert>
          {impactRows.length > 0 ? (
            <View style={styles.impactGrid}>
              {impactRows.map(([k, v]) => (
                <View key={k} style={[styles.impactCell, { backgroundColor: colors.inset }]}>
                  <Text style={[styles.impactVal, { color: colors.ink }]}>{v}</Text>
                  <Text style={[styles.impactKey, { color: colors.muted }]}>
                    {k.replace(/([A-Z])/g, ' $1').toLowerCase()}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {deleteError ? <Alert type="error">{deleteError}</Alert> : null}
          <Field
            label="Type the subject name to confirm"
            value={confirmName}
            onChangeText={setConfirmName}
            placeholder={toDelete?.name}
          />
          <View style={styles.modalActions}>
            <Button
              variant="danger"
              loading={deleting}
              disabled={confirmName !== toDelete?.name}
              onPress={doDelete}
            >
              Delete subject
            </Button>
            <Button variant="glass" disabled={deleting} onPress={() => setToDelete(null)}>
              Cancel
            </Button>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  toolbar: {
    gap: 10,
  },
  searchActions: {
    gap: 8,
  },
  searchBox: {
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  addBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  emptyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  countText: {
    fontSize: 13,
    paddingHorizontal: 4,
  },
  card: {
    padding: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  bar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  cardBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingLeft: 16,
    paddingRight: 10,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  subjName: {
    fontSize: 15,
    fontWeight: '600',
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 5,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    padding: 12,
  },
  previewName: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  previewCode: {
    fontSize: 12.5,
    marginTop: 2,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  colorLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  impactGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  impactCell: {
    minWidth: '30%',
    flex: 1,
    borderRadius: 10,
    padding: 10,
  },
  impactVal: {
    fontSize: 16,
    fontWeight: '700',
  },
  impactKey: {
    fontSize: 11,
    marginTop: 2,
  },
  modalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
});

export default SubjectsTab;
