import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, Check, Minus, X } from 'lucide-react-native';
import { Card, CtaLink, Pill, ROUTES } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;
const PERKS = ['Phone and laptop', 'Holidays handled', 'Syncs with your CR'];
const MARKS = [
  ['present', 'Present', Check, 'okBtn'],
  ['absent', 'Absent', X, 'badBtn'],
  ['excused', 'Excused', Minus, 'infoBtn'],
];

// Same layout as a class row on the Today card, so the preview reads as the real thing.
const Preview = () => {
  const { colors } = useThemeTokens();
  const [mark, setMark] = useState('present');
  return (
    <Card style={{ padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 17, fontWeight: '800', letterSpacing: -0.3, color: colors.ink }}>Today</Text>
        <Pill dot={colors.accent} bg={colors.brandBg} fg={colors.brandFg}>Starts in 12 min</Pill>
      </View>

      <View style={{ flexDirection: 'row', borderRadius: 14, overflow: 'hidden', backgroundColor: colors.inset }}>
        <View style={{ width: 3, backgroundColor: colors.accent }} />
        <View style={{ flex: 1, padding: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>09:00</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>10:00</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '600', color: colors.ink }}>Operating Systems</Text>
              <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>Lecture, LH-201</Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 6 }}>
            {MARKS.map(([key, text, Icon, tint]) => {
              const on = mark === key;
              const fg = on ? '#FFFFFF' : colors.body;
              return (
                <Pressable
                  key={key}
                  onPress={() => setMark(on ? null : key)}
                  accessibilityRole="button"
                  accessibilityLabel={`Mark ${key}`}
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => ({
                    flex: 1,
                    height: 40,
                    borderRadius: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    borderWidth: on ? 0 : HAIR,
                    borderColor: colors.line,
                    backgroundColor: on ? colors[tint] : pressed ? colors.line : colors.surface,
                  })}
                >
                  <Icon size={15} color={fg} />
                  <Text style={{ fontSize: 12.5, fontWeight: '600', color: fg }}>{text}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted }}>
        <Text style={{ fontWeight: '700', color: colors.okFg }}>82%</Text>
        {' attendance · 1/4 marked · 3 updates · can skip 4'}
      </Text>
    </Card>
  );
};

export default function LandingHero() {
  const { colors } = useThemeTokens();
  return (
    <View style={{ gap: 22, paddingTop: 4 }}>
      <View style={{ gap: 12 }}>
        <Pill bg={colors.brandBg} fg={colors.brandFg}>Built for college timetables</Pill>
        <Text style={{ fontSize: 30, fontWeight: '800', letterSpacing: -0.9, lineHeight: 35, color: colors.ink }}>
          Know what's next, and whether you can skip it.
        </Text>
        <Text style={{ fontSize: 15, lineHeight: 22, color: colors.muted }}>
          Timetable, attendance and academic calendar in one calm place, synced with your CR.
        </Text>

        <View style={{ gap: 8, marginTop: 4 }}>
          <CtaLink primary to={ROUTES.register} icon={ArrowRight}>Get started</CtaLink>
          <CtaLink to={ROUTES.login}>Log in</CtaLink>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 }}>
          {PERKS.map((t) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Check size={14} color={colors.okIcon} />
              <Text style={{ fontSize: 12.5, color: colors.muted }}>{t}</Text>
            </View>
          ))}
        </View>
      </View>

      <Preview />
    </View>
  );
}