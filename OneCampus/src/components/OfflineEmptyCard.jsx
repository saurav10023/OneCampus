import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { RefreshCw, WifiOff } from 'lucide-react-native';
import { useThemeTokens } from '@/styles/darkTheme';

const alpha = (hex, a, fb) => {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#') || (hex.length !== 7 && hex.length !== 4)) return fb;
  const h = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
  const r = parseInt(h.slice(1, 3), 16);
  const g = parseInt(h.slice(3, 5), 16);
  const b = parseInt(h.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
};

export default function OfflineEmptyCard({
  title = "You're offline",
  text = 'Connect to the internet once to load this, then it stays available offline.',
  onRetry,
  retryLabel = 'Try again',
  style,
}) {
  const { colors, dark } = useThemeTokens();
  const wide = useWindowDimensions().width >= 520;
  const [busy, setBusy] = useState(false);
  const warnColor = colors.warnIcon || colors.warnSolid || '#F59E0B';
  const btnInk = dark ? colors.ink : colors.accent;

  const handleRetry = async () => {
    if (!onRetry || busy) return;
    setBusy(true);
    try {
      await onRetry();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      style={[
        styles.card,
        wide && styles.cardWide,
        {
          backgroundColor: dark ? 'rgba(255,255,255,0.035)' : colors.surface,
          borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.line,
        },
        style,
      ]}
    >
      <View style={[styles.info, wide && styles.infoWide]}>
        <View style={[styles.iconBox, { backgroundColor: alpha(warnColor, dark ? 0.16 : 0.12, colors.inset) }]}>
          <WifiOff size={17} color={warnColor} />
        </View>
        <View style={styles.body}>
          <Text style={[styles.title, { color: colors.ink }]} numberOfLines={2}>
            {title}
          </Text>
          <Text style={[styles.text, { color: colors.muted }]}>{text}</Text>
        </View>
      </View>

      {onRetry ? (
        <Pressable
          onPress={handleRetry}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={retryLabel}
          accessibilityState={{ disabled: busy, busy }}
          hitSlop={6}
          style={({ pressed }) => [
            styles.btn,
            {
              backgroundColor: alpha(colors.accent, pressed ? 0.22 : 0.12, colors.inset),
              borderColor: alpha(colors.accent, 0.3, colors.line),
              opacity: busy ? 0.65 : 1,
            },
          ]}
        >
          {busy ? (
            <ActivityIndicator size="small" color={btnInk} />
          ) : (
            <RefreshCw size={13} color={btnInk} />
          )}
          <Text style={[styles.btnText, { color: btnInk }]} numberOfLines={1}>
            {busy ? 'Checking…' : retryLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 18, padding: 12, gap: 10 },
  cardWide: { flexDirection: 'row', alignItems: 'center' },
  info: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  infoWide: { flex: 1, minWidth: 0 },
  iconBox: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontSize: 14, fontWeight: '700', lineHeight: 18 },
  text: { fontSize: 12, lineHeight: 17 },
  btn: {
    minHeight: 36,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnText: { fontSize: 12.5, fontWeight: '700' },
});