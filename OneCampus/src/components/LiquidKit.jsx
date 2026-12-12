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
  borderWidth: StyleSheet.hairlineWidth,
  backgroundColor: dark ? `rgba(255,255,255,${pressed ? 0.1 : 0.065})` : pressed ? colors.inset : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.20)' } : {}),
});
export const tint = (c, dark, pressed) => ({
  borderWidth: StyleSheet.hairlineWidth,
  backgroundColor: rgba(c, (dark ? 0.14 : 0.08) + (pressed ? 0.07 : 0), '#F1F5F9'),
  borderColor: rgba(c, dark ? 0.38 : 0.24, '#CBD5E1'),
  ...(dark ? { borderTopColor: rgba(c, 0.55, '#CBD5E1') } : {}),
});

const GlassCard = GlassModule.default || GlassModule.GlassCard;
export const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  const body = (
    <View style={[!GlassCard && surface(colors, dark), kit.panel, style,
      GlassCard && { backgroundColor: dark ? 'rgba(0,0,0,0.38)' : rgba(colors.accent, 0.025) }]}>
      {children}
    </View>
  );
  return GlassCard ? <GlassCard radius={18}>{body}</GlassCard> : body;
};

// Small button: pass `color` for a tinted one, `solid` for the main action
export const Btn = ({ icon: Icon, label, onPress, color, solid, disabled, loading, style }) => {
  const { colors, dark } = useThemeTokens();
  const c = color || colors.accent;
  const fg = solid && !dark ? '#FFFFFF' : colors.ink;
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} hitSlop={4} accessibilityRole="button"
      style={({ pressed }) => [
        kit.btn,
        solid && !dark ? { backgroundColor: c, opacity: pressed ? 0.85 : 1 }
          : solid || color ? tint(c, dark, pressed) : surface(colors, dark, pressed),
        disabled && { opacity: 0.5 },
        style,
      ]}>
      {loading ? <ActivityIndicator size="small" color={fg} /> : Icon ? <Icon size={14} color={fg} /> : null}
      <Text style={[kit.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

const kit = StyleSheet.create({
  panel: { borderRadius: 18, overflow: 'hidden', padding: 10, gap: 8 },
  btn: { minHeight: 34, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  btnText: { fontSize: 12.5, fontWeight: '700' },
});