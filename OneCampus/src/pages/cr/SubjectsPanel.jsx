import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { BookOpen, ListPlus, Plus, Search, X } from 'lucide-react-native';
import { officialSchedulesApi, errMsg } from '@/api/endpoints';
import { isWithdrawn } from '@/lib/prompt';
import { Alert, Badge, Button, Card, EmptyState, Field, PageSpinner } from '@/components/Ui';
import { FormModal, RowActions, shortOf, useNoteDialog } from '@/components/FormKit';
import BulkSubjects from '@/components/BulkSubjects';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

const api = officialSchedulesApi.subjects;
const idOf = (x) => x?._id || x?.id;
const blank = { name: '', code: '', note: '' };
const MAX_SCHEDULE_SUBJECTS = 20;

const SubjectsPanel = ({ scheduleId, readOnly, onChanged }) => {
  const { colors } = useThemeTokens();
  const brandTone = toneFor(colors, 'brand');

  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [initial, setInitial] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [ask, noteDialog] = useNoteDialog();
  const [query, setQuery] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await api.list(scheduleId));
      setError('');
    } catch (e) {
      setError(errMsg(e, 'Could not load subjects'));
    } finally {
      setLoading(false);
    }
  }, [scheduleId]);

  useEffect(() => {
    load();
  }, [load]);

  const dirty = Boolean(editing) && JSON.stringify(form) !== initial;

  const open = (s) => {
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
      const clash = list.some(
        (s) =>
          !isWithdrawn(s) &&
          idOf(s) !== idOf(editing) &&
          (s.code || '').toLowerCase() === code.toLowerCase()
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
    const body = { name: form.name.trim(), code: form.code.trim() };
    if (form.note.trim()) body.note = form.note.trim();
    try {
      if (editing === 'new') await api.create(scheduleId, body);
      else await api.update(scheduleId, idOf(editing), body);
      setEditing(null);
      await load();
      onChanged?.();
    } catch (err) {
      setFormError(errMsg(err, 'Could not save the subject'));
    } finally {
      setSaving(false);
    }
  };

  const toggle = (s) => {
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
        await load();
        onChanged?.();
      },
    });
  };

  const sorted = useMemo(
    () =>
      [...list].sort(
        (a, b) =>
          Number(isWithdrawn(a)) - Number(isWithdrawn(b)) ||
          (a.name || '').localeCompare(b.name || '')
      ),
    [list]
  );
  const activeList = useMemo(() => list.filter((s) => !isWithdrawn(s)), [list]);

  if (loading) return <PageSpinner />;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? sorted.filter((s) => `${s.name} ${s.code || ''}`.toLowerCase().includes(q))
    : sorted;

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.topRow}>
        <Text style={[styles.countText, { color: colors.muted }]}>
          {activeList.length} subject{activeList.length === 1 ? '' : 's'}
          {list.length > activeList.length ? `  ·  ${list.length - activeList.length} withdrawn` : ''}
        </Text>
        {!readOnly && list.length > 0 ? (
          <View style={styles.btnsRow}>
            <TouchableOpacity
              onPress={() => setBulkOpen(true)}
              activeOpacity={0.75}
              style={[styles.roundBtn, { backgroundColor: colors.surface, borderColor: colors.line }]}
            >
              <ListPlus size={16} color={colors.ink} />
            </TouchableOpacity>
            <Button size="sm" onPress={() => open(null)}>
              <Plus size={15} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Add</Text>
            </Button>
          </View>
        ) : null}
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}

      {list.length > 6 ? (
        <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Search size={16} color={colors.faint} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search subjects"
            placeholderTextColor={colors.faint}
            style={[styles.searchInput, { color: colors.ink }]}
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
              <X size={15} color={colors.faint} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {list.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No subjects yet"
          text="Add the subjects for your section. Weekly classes are attached to them."
          action={
            !readOnly ? (
              <View style={styles.btnsRow}>
                <Button variant="glass" onPress={() => setBulkOpen(true)}>
                  <ListPlus size={15} color={colors.ink} />
                  <Text style={{ color: colors.ink, fontWeight: '600' }}>Add many</Text>
                </Button>
                <Button onPress={() => open(null)}>
                  <Plus size={15} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Add subject</Text>
                </Button>
              </View>
            ) : null
          }
        />
      ) : filtered.length === 0 ? (
        <View style={styles.noMatch}>
          <Text style={{ color: colors.muted, fontSize: 13.5 }}>No subject matches “{query}”.</Text>
        </View>
      ) : (
        <Card style={styles.listCard}>
          {filtered.map((s, i) => {
            const w = isWithdrawn(s);
            return (
              <View
                key={idOf(s)}
                style={[
                  styles.row,
                  i > 0 && { borderTopWidth: 1, borderTopColor: colors.lineSoft || colors.line },
                  w ? { opacity: 0.55 } : null,
                ]}
              >
                <View style={[styles.codeBox, { backgroundColor: w ? colors.inset : brandTone.bg }]}>
                  <Text style={[styles.codeText, { color: w ? colors.muted : brandTone.tx }]}>
                    {shortOf(s.name, s.code).slice(0, 5)}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.nameText, { color: colors.ink }]} numberOfLines={1}>
                    {s.name}
                  </Text>
                  <Text style={[styles.subText, { color: colors.muted }]} numberOfLines={1}>
                    {s.code || 'No code'}
                  </Text>
                </View>
                {w ? <Badge tone="amber">Withdrawn</Badge> : null}
                {!readOnly ? (
                  <RowActions withdrawn={w} onEdit={() => open(s)} onToggle={() => toggle(s)} />
                ) : null}
              </View>
            );
          })}
        </Card>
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
        <Field
          label="Note for the history (optional)"
          value={form.note}
          onChangeText={setField('note')}
        />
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  countText: { fontSize: 13, flexShrink: 1 },
  btnsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  roundBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  noMatch: { paddingVertical: 24, alignItems: 'center' },
  listCard: { padding: 0, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  codeBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeText: { fontSize: 11.5, fontWeight: '700' },
  nameText: { fontSize: 15, fontWeight: '600' },
  subText: { fontSize: 12.5, marginTop: 1 },
});

export default SubjectsPanel;