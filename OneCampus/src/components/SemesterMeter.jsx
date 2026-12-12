import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useThemeTokens } from '@/styles/darkTheme';

/* The theme accent is too dim on dark glass, so lift it there (same as Login). */
const accentText = (colors, dark) => {
  const m = dark && /^#([0-9a-f]{6})$/i.exec(colors.accent || '');
  if (!m) return colors.accent;
  const n = parseInt(m[1], 16);
  const up = (v) => Math.round(v + (255 - v) * 0.5);
  return `rgb(${up((n >> 16) & 255)},${up((n >> 8) & 255)},${up(n & 255)})`;
};

const SemesterMeter = ({ start, end, style }) => {
  const { colors, dark } = useThemeTokens();
  const s = Date.parse(start);
  const e = Date.parse(end);
  if (!s || !e || e <= s) return null;

  const now = Date.now();
  const pct = Math.round(Math.min(1, Math.max(0, (now - s) / (e - s))) * 100);
  const daysLeft = Math.ceil((e - now) / 86400000);
  const status =
    now < s
      ? "Hasn't started yet"
      : now > e
        ? 'Ended'
        : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`;

  return (
    <View
      style={[styles.wrap, style]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Semester ${pct}% done. ${status}`}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
    >
      <View style={styles.row}>
        <Text style={[styles.label, { color: colors.muted }]}>Semester</Text>
        <Text style={[styles.pct, { color: colors.ink }]}>{pct}%</Text>
        <Text style={[styles.status, { color: colors.muted }]}>{status}</Text>
      </View>
      <View style={[styles.track, { backgroundColor: dark ? 'rgba(255,255,255,0.11)' : colors.track }]}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: accentText(colors, dark) }]} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  label: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  pct: { fontSize: 14, fontWeight: '700' },
  status: { fontSize: 12, marginLeft: 'auto' },
  track: { height: 4, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },
});

export default SemesterMeter;