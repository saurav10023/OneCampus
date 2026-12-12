import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useThemeTokens } from '@/styles/darkTheme';
import { ShimmerBar } from '@/components/Ui';
import { FadeIn } from '@/components/Ux';
import BrandLogo from '@/components/BrandLogo';

/* ---------- glass helpers (same as Setups) ---------- */

const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.11)';
const SOLID = '#F4F4F5';
const SWEEP_W = 96;

const surface = (colors, dark) => ({
  borderWidth: HAIR,
  backgroundColor: dark ? 'rgba(255,255,255,0.065)' : colors.surface,
  borderColor: dark ? LINE : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.20)' } : {}),
});

const phaseLabel = () => {
  const h = new Date().getHours();
  if (h < 5) return 'Preparing your late-night view';
  if (h < 12) return 'Preparing your morning';
  if (h < 17) return 'Preparing your afternoon';
  return 'Preparing your evening';
};

const loop = (value, duration, easing) =>
  Animated.loop(Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: true }));

/* ---------- header: spinning arc + indeterminate line ---------- */

const Header = ({ title, subtitle }) => {
  const { colors, dark } = useThemeTokens();
  const accent = dark ? SOLID : colors.accent;
  const spin = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const [trackW, setTrackW] = useState(0);

  useEffect(() => {
    const a = loop(spin, 900, Easing.linear);
    const b = loop(sweep, 1300, Easing.inOut(Easing.cubic));
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [spin, sweep]);

  return (
    <View style={[s.card, surface(colors, dark)]}>
      <View style={s.header}>
        <View style={s.emblem}>
          <View style={[s.ring, { borderColor: dark ? LINE : colors.line }]} />
          <Animated.View
            style={[
              s.ring,
              s.arc,
              {
                borderTopColor: accent,
                transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
              },
            ]}
          />
          <BrandLogo size={30} radius={15} border={false} />
        </View>
        <View style={s.flex1}>
          <Text numberOfLines={1} style={[s.title, { color: colors.ink }]}>{title}</Text>
          <Text numberOfLines={2} style={[s.subtitle, { color: colors.muted }]}>{subtitle}</Text>
        </View>
      </View>

      <View
        onLayout={(e) => setTrackW(e.nativeEvent.layout.width)}
        style={[s.track, { backgroundColor: dark ? 'rgba(255,255,255,0.06)' : colors.inset }]}
      >
        <Animated.View
          style={[
            s.sweep,
            {
              backgroundColor: accent,
              transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-SWEEP_W, trackW] }) }],
            },
          ]}
        />
      </View>
    </View>
  );
};

/* ---------- skeleton blocks ---------- */

const NextClass = () => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[s.card, surface(colors, dark)]}>
      <View style={[s.edge, { backgroundColor: dark ? 'rgba(255,255,255,0.45)' : colors.accent }]} />
      <View style={s.body}>
        <View style={s.between}>
          <ShimmerBar width={64} height={20} radius={999} />
          <ShimmerBar width={48} height={11} delay={80} />
        </View>
        <ShimmerBar width="68%" height={18} delay={120} />
        <ShimmerBar width="46%" height={11} delay={160} />
        <View style={s.actions}>
          <ShimmerBar width={126} height={36} radius={10} delay={200} />
          <ShimmerBar width={82} height={36} radius={10} delay={240} />
        </View>
      </View>
    </View>
  );
};

const Stats = () => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={s.statRow}>
      {[0, 100, 200].map((d) => (
        <View key={d} style={[s.stat, surface(colors, dark)]}>
          <ShimmerBar width={36} height={18} radius={6} delay={d} />
          <ShimmerBar width="72%" height={9} delay={d + 60} />
        </View>
      ))}
    </View>
  );
};

const Schedule = () => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[s.card, surface(colors, dark)]}>
      <View style={[s.between, s.listHeader]}>
        <ShimmerBar width={108} height={13} />
        <ShimmerBar width={44} height={11} delay={100} />
      </View>
      {['70%', '56%', '64%'].map((width, i) => (
        <View key={width} style={[s.row, { borderTopColor: dark ? LINE : colors.line }]}>
          <ShimmerBar width={32} height={32} radius={10} delay={i * 110} />
          <View style={[s.flex1, s.lines]}>
            <ShimmerBar width={width} height={12} delay={i * 110 + 50} />
            <ShimmerBar width="38%" height={9} delay={i * 110 + 100} />
          </View>
          <ShimmerBar width={46} height={20} radius={999} delay={i * 110 + 150} />
        </View>
      ))}
    </View>
  );
};

/* ---------- loader ---------- */

const HomeLoader = ({ mode = 'home' }) => {
  const session = mode === 'session';
  const title = session ? 'Restoring your BitAttend session' : phaseLabel();
  const subtitle = session
    ? 'Verifying credentials and semester setup…'
    : 'Syncing timetable, attendance and CR updates…';

  return (
    <View accessibilityRole="progressbar" accessibilityLabel={title} style={s.wrap}>
      <FadeIn>
        <Header title={title} subtitle={subtitle} />
      </FadeIn>
      {[NextClass, Stats, Schedule].map((Block, i) => (
        <FadeIn key={i} delay={(i + 1) * 70}>
          <Block />
        </FadeIn>
      ))}
    </View>
  );
};

export default HomeLoader;

const s = StyleSheet.create({
  wrap: { width: '100%', gap: 8 },
  flex1: { flex: 1, minWidth: 0 },
  card: { borderRadius: 14, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  emblem: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 44, height: 44, borderRadius: 22, borderWidth: 1.5 },
  arc: { borderColor: 'transparent' },
  title: { fontSize: 15, fontWeight: '800', letterSpacing: -0.3 },
  subtitle: { fontSize: 11.5, lineHeight: 16, marginTop: 2 },
  track: { height: 2, overflow: 'hidden' },
  sweep: { width: SWEEP_W, height: 2, borderRadius: 2 },
  edge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  body: { paddingLeft: 15, paddingRight: 12, paddingVertical: 12, gap: 9 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 3 },
  statRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 14, padding: 11, gap: 7 },
  listHeader: { paddingHorizontal: 12, paddingVertical: 11 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: HAIR, paddingHorizontal: 12, paddingVertical: 10 },
  lines: { gap: 6 },
});