import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeTokens } from '@/styles/darkTheme';
import * as GlassModule from '@/components/Glass';

export const rgba = (c, a, fb = 'transparent') => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fb;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
export const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: pressed ? colors.hover : colors.inset,
  borderColor: colors.line,
});
export const tint = (c, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: rgba(c, (dark ? 0.12 : 0.08) + (pressed ? 0.06 : 0), '#F1F5F9'),
  borderColor: rgba(c, dark ? 0.30 : 0.24, '#CBD5E1'),
});

const GlassCard = GlassModule.default || GlassModule.GlassCard;
export const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  const body = (
    <View
      style={[
        !GlassCard && {
          borderWidth: 1,
          backgroundColor: dark ? (colors.cardSurface || '#0D1017') : colors.surface,
          borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
          ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
        },
        kit.panel,
        style,
      ]}
    >
      {children}
    </View>
  );
  return GlassCard ? <GlassCard radius={22}>{body}</GlassCard> : body;
};

// Small button: pass `color` for a tinted one, `solid` for the main action
export const Btn = ({ icon: Icon, label, onPress, color, solid, disabled, loading, style }) => {
  const { colors, dark } = useThemeTokens();
  const c = color || colors.accent;
  const fg = solid ? '#FFFFFF' : colors.ink;
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} hitSlop={4} accessibilityRole="button"
      style={({ pressed }) => [
        kit.btn,
        solid ? { backgroundColor: c, borderColor: c, opacity: pressed ? 0.88 : 1 }
          : color ? tint(c, dark, pressed) : surface(colors, dark, pressed),
        disabled && { opacity: 0.5 },
        style,
      ]}>
      {loading ? <ActivityIndicator size="small" color={fg} /> : Icon ? <Icon size={14} color={fg} /> : null}
      <Text style={[kit.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

const kit = StyleSheet.create({
  panel: { borderRadius: 22, overflow: 'hidden', padding: 14, gap: 10 },
  btn: { minHeight: 36, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  btnText: { fontSize: 12.5, fontWeight: '600' },
});