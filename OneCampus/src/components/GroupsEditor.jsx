import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Plus, Trash2 } from 'lucide-react-native';
import { GROUP_KINDS, emptyGroup, updateRow, removeRow } from '@/lib/groups';
import { Button, Field } from './Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const GroupsEditor = ({ groups, setGroups, lockExisting = false }) => {
  const { colors, dark } = useThemeTokens();
  const card = {
    backgroundColor: dark ? 'rgba(255,255,255,0.065)' : colors.inset,
    borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.lineSoft,
  };
  const set = (i, key) => (v) => setGroups((a) => updateRow(a, i, key, v));

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.label, { color: colors.muted }]}>Lab batches and groups</Text>
          <Text style={[styles.hint, { color: colors.muted }]}>Optional, for classes only some batches attend.</Text>
        </View>
        <Button variant="glass" size="sm" onPress={() => setGroups((g) => [...g, emptyGroup()])}>
          <Plus size={15} color={colors.ink} />
          Add group
        </Button>
      </View>

      {groups.map((g, i) => (
        <View key={i} style={[styles.card, card]}>
          <View style={styles.cardHead}>
            <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
              {g.label || `Group ${i + 1}`}
            </Text>
            <Pressable
              onPress={() => setGroups((a) => removeRow(a, i))}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${g.label || `group ${i + 1}`}`}
              style={({ pressed }) => [styles.remove, pressed && { backgroundColor: colors.badBg }]}
            >
              <Trash2 size={16} color={colors.badIcon} />
            </Pressable>
          </View>

          <Field label="Name students see" value={g.label} onChangeText={set(i, 'label')} placeholder="Lab Batch B1" />
          <Field
            label="Key"
            value={g.key}
            onChangeText={set(i, 'key')}
            placeholder="lab-b1 (optional)"
            disabled={lockExisting && g.existing}
          />
          <Field as="select" label="Type" value={g.kind} onChange={(e) => set(i, 'kind')(e.target.value)}>
            {GROUP_KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </Field>
        </View>
      ))}

      {groups.length === 0 && (
        <View style={[styles.card, card]}>
          <Text style={[styles.hint, { color: colors.muted }]}>No groups yet. Every class applies to the whole section.</Text>
        </View>
      )}

      <Text style={[styles.hint, { color: colors.muted }]}>
        Leave the key empty to create it from the name.
        {lockExisting
          ? " Keys of existing groups can't be renamed because weekly classes may use them, and removing a group that classes already use may be rejected."
          : ''}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  hint: { fontSize: 12, lineHeight: 17 },
  card: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 10, gap: 8 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 14, fontWeight: '700' },
  remove: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});

export default GroupsEditor;