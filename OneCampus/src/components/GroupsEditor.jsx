import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Plus, Trash2 } from 'lucide-react-native';
import { GROUP_KINDS, emptyGroup, updateRow, removeRow } from '@/lib/groups';
import { Button, Field } from './Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const GroupsEditor = ({ groups, setGroups, lockExisting = false }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.body }}>Lab batches and groups</Text>
          <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }}>
            Optional. Add these if some classes are only for certain batches.
          </Text>
        </View>
        <Button variant="glass" size="sm" onPress={() => setGroups((g) => [...g, emptyGroup()])}>
          <Plus size={15} color={colors.ink} />
          Add group
        </Button>
      </View>

      <View style={{ gap: 10 }}>
        {groups.map((g, i) => (
          <View key={i} style={{ borderRadius: 14, backgroundColor: colors.inset, padding: 12, gap: 10 }}>
            <Field
              label="Key"
              value={g.key}
              onChangeText={(v) => setGroups((a) => updateRow(a, i, 'key', v))}
              placeholder="lab-b1 (optional)"
              disabled={lockExisting && g.existing}
            />
            <Field
              label="Name students see"
              value={g.label}
              onChangeText={(v) => setGroups((a) => updateRow(a, i, 'label', v))}
              placeholder="Lab Batch B1"
            />
            <Field
              as="select"
              label="Type"
              value={g.kind}
              onChange={(e) => setGroups((a) => updateRow(a, i, 'kind', e.target.value))}
            >
              {GROUP_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </Field>
            <Pressable
              onPress={() => setGroups((a) => removeRow(a, i))}
              style={{
                height: 40,
                borderRadius: 12,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                backgroundColor: colors.badBg,
              }}
            >
              <Trash2 size={15} color={colors.badIcon} />
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.badIcon }}>Remove group</Text>
            </Pressable>
          </View>
        ))}

        {groups.length === 0 && (
          <View style={{ borderRadius: 12, backgroundColor: colors.inset, paddingHorizontal: 14, paddingVertical: 12 }}>
            <Text style={{ fontSize: 13, color: colors.muted }}>
              No groups yet. Every class will apply to the whole section.
            </Text>
          </View>
        )}
      </View>

      <Text style={{ fontSize: 12, lineHeight: 17, color: colors.muted }}>
        Leave the key empty to create it from the name.
        {lockExisting
          ? " Keys of existing groups can't be renamed because weekly classes may use them, and removing a group that classes already use may be rejected."
          : ''}
      </Text>
    </View>
  );
};

export default GroupsEditor;
