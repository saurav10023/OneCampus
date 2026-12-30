import React, { useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react-native';
import { useThemeTokens } from '@/styles/darkTheme';

const normalizeOption = (opt) =>
  typeof opt === 'string'
    ? { value: opt, label: opt, category: '' }
    : { value: opt.value, label: opt.label || opt.value, category: opt.category || '' };

/**
 * Searchable single-select modal picker for React Native.
 * Supports string[] or { value, label, category }[] and optional `allowCustom`.
 */
export default function SearchSelect({
  label,
  value = '',
  onChange,
  options = [],
  placeholder = 'Select an option…',
  searchPlaceholder = 'Search…',
  allowCustom = false,
  customPrompt = 'Add',
  hint = '',
  required = false,
  disabled = false,
}) {
  const { colors, dark } = useThemeTokens();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const normalized = useMemo(() => options.map(normalizeOption), [options]);

  const selectedLabel = useMemo(() => {
    if (!value) return '';
    const hit = normalized.find((o) => o.value.toLowerCase() === String(value).trim().toLowerCase());
    return hit ? hit.label : value;
  }, [normalized, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalized;
    return normalized.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        o.category.toLowerCase().includes(q)
    );
  }, [normalized, query]);

  const trimmed = query.trim();
  const exactExists = normalized.some(
    (o) => o.value.toLowerCase() === trimmed.toLowerCase() || o.label.toLowerCase() === trimmed.toLowerCase()
  );
  const showCustom = allowCustom && trimmed.length >= 2 && !exactExists;

  const pick = (val) => {
    onChange?.(val);
    setOpen(false);
    setQuery('');
  };

  return (
    <View style={{ marginBottom: 14 }}>
      {!!label && (
        <Text style={{ fontSize: 13, fontWeight: '600', color: colors.body, marginBottom: 6 }}>
          {label}
          {required ? <Text style={{ color: '#EF4444' }}> *</Text> : null}
        </Text>
      )}

      <Pressable
        disabled={disabled}
        onPress={() => {
          if (disabled) return;
          setQuery('');
          setOpen(true);
        }}
        style={({ pressed }) => [
          {
            minHeight: 46,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: dark ? colors.inset : colors.surface,
            paddingHorizontal: 14,
            paddingVertical: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            opacity: disabled ? 0.55 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            fontSize: 14.5,
            fontWeight: value ? '600' : '400',
            color: value ? colors.ink : colors.muted,
          }}
        >
          {selectedLabel || placeholder}
        </Text>
        <ChevronDown size={17} color={colors.muted} />
      </Pressable>

      {!!hint && (
        <Text style={{ fontSize: 11.5, color: colors.muted, marginTop: 4 }}>{hint}</Text>
      )}

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: dark ? (colors.cardSurface || '#0F131C') : colors.surface,
                borderColor: colors.line,
              },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink, flex: 1 }}>
                {label || 'Select'}
              </Text>
              <Pressable
                onPress={() => setOpen(false)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: colors.inset,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                accessibilityLabel="Close picker"
              >
                <X size={18} color={colors.ink} />
              </Pressable>
            </View>

            <View
              style={[
                styles.searchBox,
                { backgroundColor: colors.inset, borderColor: colors.line },
              ]}
            >
              <Search size={16} color={colors.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={searchPlaceholder}
                placeholderTextColor={colors.muted}
                autoFocus
                style={{ flex: 1, fontSize: 14.5, color: colors.ink, paddingVertical: 8 }}
              />
              {!!query && (
                <Pressable onPress={() => setQuery('')} hitSlop={8}>
                  <X size={15} color={colors.muted} />
                </Pressable>
              )}
            </View>

            {showCustom && (
              <Pressable
                onPress={() => pick(trimmed)}
                style={({ pressed }) => [
                  styles.customBtn,
                  {
                    backgroundColor: dark ? 'rgba(99,102,241,0.18)' : 'rgba(99,102,241,0.10)',
                    borderColor: colors.accent,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Plus size={16} color={colors.accent} />
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.accent, flex: 1 }}>
                  {customPrompt}: &ldquo;{trimmed}&rdquo;
                </Text>
              </Pressable>
            )}

            <FlatList
              data={filtered}
              keyExtractor={(item, idx) => `${item.value}-${idx}`}
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 380 }}
              ListEmptyComponent={
                <Text style={{ textAlign: 'center', color: colors.muted, fontSize: 13.5, paddingVertical: 24 }}>
                  No matching options{allowCustom ? ' — type at least 2 characters to add it' : ''}.
                </Text>
              }
              renderItem={({ item }) => {
                const active = String(value).trim().toLowerCase() === item.value.toLowerCase();
                return (
                  <Pressable
                    onPress={() => pick(item.value)}
                    style={({ pressed }) => [
                      styles.row,
                      {
                        backgroundColor: active
                          ? dark
                            ? 'rgba(99,102,241,0.18)'
                            : 'rgba(99,102,241,0.08)'
                          : pressed
                            ? colors.hover
                            : 'transparent',
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: active ? '700' : '500',
                          color: active ? colors.accent : colors.ink,
                        }}
                      >
                        {item.label}
                      </Text>
                      {!!item.category && (
                        <Text style={{ fontSize: 11.5, color: colors.muted, marginTop: 1 }}>
                          {item.category}
                        </Text>
                      )}
                    </View>
                    {active && <Check size={17} color={colors.accent} />}
                  </Pressable>
                );
              }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    maxHeight: '82%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 8,
    marginBottom: 10,
  },
  customBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
    gap: 8,
  },
});
