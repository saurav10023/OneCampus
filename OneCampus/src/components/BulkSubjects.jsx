import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AlertTriangle, ListPlus, Plus, X } from 'lucide-react-native';
import { errMsg } from '@/api/endpoints';
import { Alert, Button, Modal } from './Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const MAX_ROWS = 30;
const CODE = /^[A-Za-z]{2,5}-?\d{2,4}[A-Za-z]?$/;

export const parseSubjects = (text) =>
  text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s+/, '').trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(/\s*[,;\t|]\s*|\s+-\s+/).map((p) => p.trim()).filter(Boolean);
      let code = '';
      let credits = '';
      const nameBits = [];

      if (parts.length === 1) {
        const m = parts[0].match(/^([A-Za-z]{2,5}-?\d{2,4}[A-Za-z]?)\s+(.+)$/);
        if (m) {
          code = m[1];
          nameBits.push(m[2]);
        } else nameBits.push(parts[0]);
      } else {
        parts.forEach((p, i) => {
          if (i > 0 && !credits && /^\d{1,2}$/.test(p)) credits = p;
          else if (!code && CODE.test(p)) code = p;
          else nameBits.push(p);
        });
      }
      return { name: nameBits.join(' ').trim(), code: code.toUpperCase(), credits };
    });

const BulkSubjects = ({ open, onClose, existing = [], createOne, onDone, withCredits = false, maxTotal, activeCount = 0 }) => {
  const { colors, dark } = useThemeTokens();
  const [text, setText] = useState('');
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const nextId = useRef(1);

  useEffect(() => {
    if (open) {
      setText('');
      setRows([]);
      setError('');
      setSaving(false);
    }
  }, [open]);

  const newRow = (r = {}) => ({ id: nextId.current++, name: '', code: '', credits: '', serverError: '', ...r });

  const addFromText = () => {
    const parsed = parseSubjects(text);
    if (!parsed.length) return;
    setRows((rs) => [...rs, ...parsed.map((p) => newRow(p))].slice(0, MAX_ROWS));
    setText('');
    setError('');
  };

  const addBlank = () => setRows((rs) => (rs.length >= MAX_ROWS ? rs : [...rs, newRow()]));
  const removeRow = (id) => setRows((rs) => rs.filter((r) => r.id !== id));
  const edit = (id, k) => (v) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [k]: v, serverError: '' } : r)));

  const issues = useMemo(() => {
    const out = {};
    const exName = new Set(existing.map((s) => (s.name || '').trim().toLowerCase()));
    const exCode = new Set(existing.map((s) => (s.code || '').trim().toLowerCase()).filter(Boolean));
    const seenName = new Set();
    const seenCode = new Set();
    rows.forEach((r) => {
      const n = r.name.trim().toLowerCase();
      const c = r.code.trim().toLowerCase();
      let msg = '';
      if (!n) msg = 'Enter a name.';
      else if (r.name.trim().length > 80) msg = 'Keep the name under 80 characters.';
      else if (exName.has(n)) msg = 'You already have a subject with this name.';
      else if (seenName.has(n)) msg = 'This name appears twice in your list.';
      else if (c && exCode.has(c)) msg = 'Another subject already uses this code.';
      else if (c && seenCode.has(c)) msg = 'This code appears twice in your list.';
      else if (withCredits && r.credits !== '' && !(Number(r.credits) >= 0 && Number(r.credits) <= 30)) msg = 'Credits must be from 0 to 30.';
      if (n) seenName.add(n);
      if (c) seenCode.add(c);
      if (msg) out[r.id] = msg;
    });
    return out;
  }, [rows, existing, withCredits]);

  const valid = rows.filter((r) => !issues[r.id]);
  const room = maxTotal ? Math.max(0, maxTotal - activeCount) : Infinity;
  const overLimit = valid.length > room;
  const skipped = rows.length - valid.length;

  const saveAll = async () => {
    if (saving || !valid.length || overLimit) return;
    setSaving(true);
    setError('');
    let ok = 0;
    let failed = 0;
    for (let i = 0; i < valid.length; i++) {
      const r = valid[i];
      try {
        await createOne({ name: r.name.trim(), code: r.code.trim(), credits: r.credits }, i);
        ok++;
        setRows((rs) => rs.filter((x) => x.id !== r.id));
      } catch (e) {
        failed++;
        setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, serverError: errMsg(e, 'Could not save this subject') } : x)));
      }
    }
    setSaving(false);
    if (ok) onDone?.(ok);
    if (!failed && rows.length === valid.length) onClose();
    else if (failed) setError(`${ok} saved, ${failed} failed. Fix the rows marked below and save again.`);
    else setError(`${ok} saved. Fix the rows marked below to add the rest.`);
  };

  const surface = {
    backgroundColor: dark ? colors.inset || '#0C1018' : colors.inset,
    borderWidth: dark ? 1 : StyleSheet.hairlineWidth,
    borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.lineSoft,
  };
  const inputStyle = [styles.input, surface, { color: colors.ink }];
  const inputProps = { editable: !saving, placeholderTextColor: colors.faint };

  return (
    <Modal open={open} onClose={() => !saving && onClose()} title="Add many subjects">
      <View style={{ gap: 10 }}>
        <Alert type="error">{error}</Alert>

        <Text style={[styles.label, { color: colors.muted }]}>Paste or type your subjects</Text>
        <TextInput
          {...inputProps}
          multiline
          value={text}
          onChangeText={setText}
          placeholder={'Operating Systems, CS301\nDBMS - CS302\nEngineering Maths, MA201, 4'}
          textAlignVertical="top"
          style={[inputStyle, styles.paste]}
        />
        <View style={styles.row}>
          <Text style={[styles.hint, { color: colors.muted }]}>
            One per line. A code{withCredits ? ' and credits' : ''} after a comma or dash is picked up.
          </Text>
          <Button size="sm" variant="glass" onPress={addFromText} disabled={saving || !text.trim()}>
            <ListPlus size={15} color={colors.ink} />
            Add to list
          </Button>
        </View>

        {rows.length > 0 && (
          <>
            <Text style={[styles.label, { color: colors.muted }]}>
              {rows.length} to add
              {skipped > 0 ? <Text style={{ color: colors.badFg }}> ({skipped} need a fix)</Text> : null}
            </Text>
            <ScrollView style={{ maxHeight: 280 }} nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
              {rows.map((r, i) => {
                const msg = issues[r.id] || r.serverError;
                return (
                  <View key={r.id} style={[styles.card, surface, msg && { borderColor: colors.badLine }]}>
                    <View style={styles.row}>
                      <Text style={[styles.index, { color: colors.muted }]}>{i + 1}</Text>
                      <TextInput
                        {...inputProps}
                        value={r.name}
                        onChangeText={edit(r.id, 'name')}
                        placeholder="Subject name"
                        maxLength={80}
                        style={[inputStyle, styles.flex]}
                      />
                      <Pressable
                        onPress={() => removeRow(r.id)}
                        disabled={saving}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove row ${i + 1}`}
                        style={styles.remove}
                      >
                        <X size={16} color={colors.muted} />
                      </Pressable>
                    </View>
                    <View style={[styles.row, styles.indent]}>
                      <TextInput
                        {...inputProps}
                        value={r.code}
                        onChangeText={edit(r.id, 'code')}
                        placeholder="Code (optional)"
                        maxLength={20}
                        autoCapitalize="characters"
                        style={[inputStyle, styles.flex]}
                      />
                      {withCredits && (
                        <TextInput
                          {...inputProps}
                          value={String(r.credits)}
                          onChangeText={edit(r.id, 'credits')}
                          placeholder="Credits"
                          keyboardType="numeric"
                          style={[inputStyle, { width: 80 }]}
                        />
                      )}
                    </View>
                    {msg ? (
                      <View style={[styles.row, styles.indent]}>
                        <AlertTriangle size={13} color={colors.badFg} />
                        <Text style={[styles.hint, { color: colors.badFg }]}>{msg}</Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>
          </>
        )}

        {overLimit && (
          <Alert type="warning">
            A schedule can hold {maxTotal} subjects and it has {activeCount}. Remove {valid.length - room} row{valid.length - room === 1 ? '' : 's'} to continue.
          </Alert>
        )}

        <Button loading={saving} disabled={!valid.length || overLimit} onPress={saveAll}>
          {saving ? 'Adding...' : valid.length ? `Add ${valid.length} subject${valid.length === 1 ? '' : 's'}` : 'Add subjects'}
        </Button>
        <View style={styles.row}>
          <Button variant="glass" disabled={saving || rows.length >= MAX_ROWS} onPress={addBlank} style={styles.flex}>
            <Plus size={15} color={colors.ink} />
            Add a row
          </Button>
          <Button variant="glass" disabled={saving} onPress={onClose} style={styles.flex}>
            Close
          </Button>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  hint: { flex: 1, fontSize: 12, lineHeight: 17 },
  input: { height: 42, borderRadius: 12, paddingHorizontal: 12, fontSize: 13.5 },
  paste: { height: 92, paddingVertical: 10 },
  card: { borderRadius: 16, padding: 10, gap: 6 },
  index: { width: 18, textAlign: 'center', fontSize: 12 },
  indent: { paddingLeft: 26 },
  remove: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
});

export default BulkSubjects;