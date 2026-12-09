import React from 'react';
import { Text, View } from 'react-native';
import { useThemeTokens } from '@/styles/darkTheme';

const SemesterMeter = ({ start, end, style }) => {
  const { colors } = useThemeTokens();
  const s = Date.parse(start);
  const e = Date.parse(end);
  if (!s || !e || e <= s) return null;

  const now = Date.now();
  const pct = Math.round(Math.min(1, Math.max(0, (now - s) / (e - s))) * 100);
  const label =
    now < s
      ? "The semester hasn't started yet"
      : now > e
        ? 'The semester has ended'
        : `${pct}% of the semester is done`;

  return (
    <View style={style}>
      <View style={{ height: 6, borderRadius: 999, backgroundColor: colors.track, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${pct}%`, borderRadius: 999, backgroundColor: colors.accent }} />
      </View>
      <Text style={{ fontSize: 12, color: colors.muted, marginTop: 6 }}>{label}</Text>
    </View>
  );
};

export default SemesterMeter;
