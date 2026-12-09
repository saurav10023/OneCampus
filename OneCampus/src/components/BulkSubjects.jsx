import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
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
  const { colors } = useThemeTokens();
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

  const skipped = rows.length - valid.length;

  const inputStyle = {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    color: colors.ink,
    fontSize: 14,
  };

  return (
    <Modal open={open} onClose={() => !saving && onClose()} title="Add many subjects">
      <View style={{ gap: 16 }}>
        <Alert type="error">{error}</Alert>

        <View>
          <Text style={{ fontSize: 13, fontWeight: '500', color: colors.body, marginBottom: 6 }}>Paste or type your subjects</Text>
          <TextInput
            multiline
            numberOfLines={4}
            value={text}
            onChangeText={setText}
            editable={!saving}
            placeholder={'Operating Systems, CS301\nDBMS - CS302\nEngineering Maths, MA201, 4'}
            placeholderTextColor={colors.faint}
            textAlignVertical="top"
            style={[inputStyle, { height: 108, paddingVertical: 10 }]}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 8 }}>
            <Text style={{ flex: 1, fontSize: 12.5, color: colors.muted }}>
              One subject per line. A code{withCredits ? ' and credits' : ''} after a comma or dash is picked up for you.
            </Text>
            <Button size="sm" variant="glass" onPress={addFromText} disabled={saving || !text.trim()}>
              <ListPlus size={15} color={colors.ink} />
              Add to list
            </Button>
          </View>
        </View>

        {rows.length > 0 && (
          <View style={{ gap: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>
              {rows.length} to add
              {skipped > 0 ? <Text style={{ color: colors.badFg, fontWeight: '400' }}> ({skipped} need a fix)</Text> : null}
            </Text>

            <ScrollView style={{ maxHeight: 280 }} nestedScrollEnabled contentContainerStyle={{ gap: 10 }}>
              {rows.map((r, i) => {
                const msg = issues[r.id] || r.serverError;
                return (
                  <View
                    key={r.id}
                    style={{
                      borderRadius: 12,
                      padding: 10,
                      backgroundColor: msg ? colors.badBg : colors.inset,
                      borderWidth: msg ? 1 : 0,
                      borderColor: colors.badLine,
                      gap: 8,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ width: 22, textAlign: 'center', fontSize: 12, color: colors.muted }}>{i + 1}</Text>
                      <TextInput
                        value={r.name}
                        onChangeText={edit(r.id, 'name')}
                        editable={!saving}
                        placeholder="Subject name"
                        placeholderTextColor={colors.faint}
                        maxLength={80}
                        style={[inputStyle, { flex: 1 }]}
                      />
                      <Pressable
                        onPress={() => removeRow(r.id)}
                        disabled={saving}
                        style={{ width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <X size={16} color={colors.muted} />
                      </Pressable>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, paddingLeft: 30 }}>
                      <TextInput
                        value={r.code}
                        onChangeText={edit(r.id, 'code')}
                        editable={!saving}
                        placeholder="Code (optional)"
                        placeholderTextColor={colors.faint}
                        maxLength={20}
                        autoCapitalize="characters"
                        style={[inputStyle, { flex: 1 }]}
                      />
                      {withCredits && (
                        <TextInput
                          value={String(r.credits)}
                          onChangeText={edit(r.id, 'credits')}
                          editable={!saving}
                          placeholder="Credits"
                          placeholderTextColor={colors.faint}
                          keyboardType="numeric"
                          style={[inputStyle, { width: 88 }]}
                        />
                      )}
                    </View>
                    {msg ? (
                      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingLeft: 30 }}>
                        <AlertTriangle size={14} color={colors.badFg} style={{ marginTop: 2 }} />
                        <Text style={{ flex: 1, fontSize: 12.5, color: colors.badFg }}>{msg}</Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        )}

        {overLimit && (
          <Alert type="warning">
            A schedule can hold {maxTotal} subjects and it has {activeCount}. Remove {valid.length - room} row{valid.length - room === 1 ? '' : 's'} to continue.
          </Alert>
        )}

        <View style={{ gap: 8 }}>
          <Button loading={saving} disabled={!valid.length || overLimit} onPress={saveAll}>
            {saving ? 'Adding...' : valid.length ? `Add ${valid.length} subject${valid.length === 1 ? '' : 's'}` : 'Add subjects'}
          </Button>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button variant="glass" disabled={saving || rows.length >= MAX_ROWS} onPress={addBlank} style={{ flex: 1 }}>
              <Plus size={15} color={colors.ink} />
              Add a row
            </Button>
            <Button variant="glass" disabled={saving} onPress={onClose} style={{ flex: 1 }}>
              Close
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default BulkSubjects;
