import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowLeft, Bell, Check, Clock, TrendingUp } from 'lucide-react-native';
import { Link } from '@/lib/router';
import { surface } from './LiquidKit';
import { useThemeTokens } from '@/styles/darkTheme';

const STEPS = ['Semester details', 'Add classes'];
const CHIPS = [
  { icon: Clock, label: 'Timetable' },
  { icon: TrendingUp, label: 'Attendance' },
  { icon: Bell, label: 'CR updates' },
];
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

const OnboardingHeader = ({ title, created, showBack }) => {
  const { colors, dark } = useThemeTokens();
  const step = created ? 1 : 0;
  const muted = { color: colors.muted };
  const iconColor = colors.accentSoft;
  const onSolid = dark ? '#111113' : '#FFFFFF';
  const cardBg = {
    borderWidth: 1,
    backgroundColor: dark ? (colors.cardSurface || '#0D1017') : colors.surface,
    borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
    ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
  };

  return (
    <View style={[st.card, cardBg]}>
      <View style={st.row}>
        {showBack ? (
          <Link to="/setups" style={StyleSheet.flatten([st.back, surface(colors, dark)])}>
            <ArrowLeft size={18} color={colors.ink} />
          </Link>
        ) : null}
        <View style={st.flex}>
          <Text style={[st.small, muted]}>{created ? 'Setup created' : greeting()}</Text>
          <Text style={[st.title, { color: colors.ink }]} numberOfLines={2}>{title}</Text>
          <Text style={[st.meta, muted]}>
            {created ? 'One last step: add your classes.' : 'Takes about a minute. Change anything later.'}
          </Text>
        </View>
      </View>

      {!created ? (
        <View style={st.chips}>
          {CHIPS.map(({ icon: Icon, label }) => (
            <View key={label} style={[st.chip, surface(colors, dark)]}>
              <Icon size={13} color={iconColor} />
              <Text style={[st.small, { color: colors.body }]}>{label}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={[st.segment, surface(colors, dark)]} accessibilityRole="progressbar"
        accessibilityLabel={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
        {STEPS.map((label, i) => {
          const on = i === step;
          const fg = on ? onSolid : colors.muted;
          return (
            <View key={label} style={[st.segItem, on && { backgroundColor: dark ? '#F4F4F5' : colors.accent }]}>
              {i < step ? <Check size={14} color={iconColor} /> : <Text style={[st.segNum, { color: fg }]}>{i + 1}</Text>}
              <Text numberOfLines={1} style={[st.segText, { color: fg }]}>
                {label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const st = StyleSheet.create({
  card: { borderRadius: 22, padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  back: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  small: { fontSize: 11.5, fontWeight: '700' },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  meta: { fontSize: 12.5, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: 28, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10 },
  segment: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 12 },
  segItem: { flex: 1, minWidth: 0, minHeight: 36, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  segNum: { fontSize: 12.5, fontWeight: '700' },
  segText: { flexShrink: 1, fontSize: 12.5, fontWeight: '700' },
});

export default OnboardingHeader;