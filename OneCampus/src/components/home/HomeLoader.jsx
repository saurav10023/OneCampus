import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { CalendarClock, Sparkles } from 'lucide-react-native';
import { useThemeTokens } from '@/styles/darkTheme';
import { LoadingDots, ShimmerBar } from '@/components/Ui';
import BrandLogo from '@/components/BrandLogo';
import { Card } from './Shared';

const HAIR = StyleSheet.hairlineWidth;

const phaseLabel = () => {
  const h = new Date().getHours();
  if (h < 5) return 'Preparing your late-night view';
  if (h < 12) return 'Preparing your morning';
  if (h < 17) return 'Preparing your afternoon';
  return 'Preparing your evening';
};

/**
 * Special animated Home screen loader with dual-ring campus emblem,
 * sweeping progress accent, and layout-matched card placeholders.
 */
const HomeLoader = ({ mode = 'home' }) => {
  const { colors } = useThemeTokens();
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const sonar = (val, delay) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, { toValue: 1, duration: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.timing(val, { toValue: 0, duration: 0, useNativeDriver: true }),
        ])
      );

    const sweepLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );

    const breatheLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );

    const l1 = sonar(ring1, 0);
    const l2 = sonar(ring2, 550);
    l1.start();
    l2.start();
    sweepLoop.start();
    breatheLoop.start();

    return () => {
      l1.stop();
      l2.stop();
      sweepLoop.stop();
      breatheLoop.stop();
    };
  }, [breathe, ring1, ring2, sweep]);

  const title = mode === 'session' ? 'Restoring your BitAttend session' : phaseLabel();
  const subtitle =
    mode === 'session'
      ? 'Verifying credentials and active semester setup…'
      : "Syncing today's timetable, attendance stats, and CR updates…";

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={title}
      style={s.wrap}
    >
      {/* Animated branded status banner */}
      <Card style={[s.heroCard, { borderColor: colors.brandLine || colors.line }]}>
        <View style={[s.sweepTrack, { backgroundColor: colors.inset }]}>
          <Animated.View
            style={[
              s.sweepFill,
              {
                backgroundColor: colors.accent,
                transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-130, 440] }) }],
              },
            ]}
          />
        </View>

        <View style={s.heroBody}>
          <View style={s.emblemStage}>
            <Animated.View
              pointerEvents="none"
              style={[
                s.haloRing,
                {
                  borderColor: colors.accent,
                  opacity: ring1.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0.55, 0.16, 0] }),
                  transform: [{ scale: ring1.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.5] }) }],
                },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                s.haloRing,
                {
                  borderColor: colors.accentSoft || colors.accent,
                  opacity: ring2.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0.45, 0.12, 0] }),
                  transform: [{ scale: ring2.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.48] }) }],
                },
              ]}
            />
            <Animated.View
              style={[
                s.emblem,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.brandLine || colors.line,
                  transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.05] }) }],
                },
              ]}
            >
              <BrandLogo size={46} radius={14} border={false} />
            </Animated.View>
          </View>

          <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
            <View style={[s.livePill, { backgroundColor: colors.brandBg }]}>
              <Sparkles size={11} color={colors.accent} />
              <Text style={[s.liveText, { color: colors.brandFg }]}>BITATTEND LIVE</Text>
            </View>
            <View style={s.titleRow}>
              <Text style={[s.title, { color: colors.ink }]} numberOfLines={1}>
                {title}
              </Text>
              <LoadingDots color={colors.accent} size={5} />
            </View>
            <Text style={[s.subtitle, { color: colors.muted }]}>{subtitle}</Text>
          </View>
        </View>
      </Card>

      {/* Quick-action pill skeletons */}
      <View style={s.rowGap}>
        <Card style={s.actionPlaceholder}>
          <ShimmerBar width={18} height={18} radius={6} />
          <ShimmerBar width="54%" height={13} delay={100} />
        </Card>
        <Card style={s.actionPlaceholder}>
          <ShimmerBar width={18} height={18} radius={6} delay={120} />
          <ShimmerBar width="56%" height={13} delay={220} />
        </Card>
      </View>

      {/* Featured Next-Class / Overview preview */}
      <Card style={s.nextCard}>
        <View style={[s.nextAccentBar, { backgroundColor: colors.accent }]} />
        <View style={{ flex: 1, padding: 16, gap: 12 }}>
          <View style={s.nextTop}>
            <View style={[s.miniIcon, { backgroundColor: colors.brandBg }]}>
              <CalendarClock size={15} color={colors.accent} />
            </View>
            <ShimmerBar width="44%" height={15} radius={8} />
            <ShimmerBar width={68} height={22} radius={999} delay={140} />
          </View>
          <ShimmerBar width="74%" height={12} delay={180} />
          <View style={s.statRow}>
            {[0, 120, 240].map((d, idx) => (
              <View key={idx} style={[s.statTile, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]}>
                <ShimmerBar width={34} height={18} radius={6} delay={d} />
                <ShimmerBar width="70%" height={10} delay={d + 80} />
              </View>
            ))}
          </View>
        </View>
      </Card>

      {/* Schedule rows + Attendance ring split placeholders */}
      <Card style={{ padding: 16, gap: 11 }}>
        <View style={s.cardHdr}>
          <ShimmerBar width={118} height={14} />
          <ShimmerBar width={56} height={12} delay={160} />
        </View>
        {[0, 140, 280].map((d, idx) => (
          <View key={idx} style={[s.classRow, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]}>
            <ShimmerBar width={44} height={32} radius={9} delay={d} />
            <View style={{ flex: 1, gap: 6 }}>
              <ShimmerBar width={idx === 1 ? '62%' : '76%'} height={13} delay={d + 60} />
              <ShimmerBar width="42%" height={10} delay={d + 120} />
            </View>
            <ShimmerBar width={54} height={22} radius={999} delay={d + 160} />
          </View>
        ))}
      </Card>

      <Card style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Animated.View
          style={{
            width: 60,
            height: 60,
            borderRadius: 30,
            borderWidth: 5,
            borderColor: colors.lineSoft,
            opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.9] }),
          }}
        />
        <View style={{ flex: 1, gap: 8 }}>
          <ShimmerBar width="48%" height={14} delay={80} />
          <ShimmerBar width="88%" height={11} delay={180} />
          <ShimmerBar width="64%" height={8} radius={999} delay={260} />
        </View>
      </Card>
    </View>
  );
};

export default HomeLoader;

const s = StyleSheet.create({
  wrap: { gap: 14 },
  heroCard: { padding: 0, overflow: 'hidden' },
  sweepTrack: { height: 3, width: '100%', overflow: 'hidden' },
  sweepFill: { height: '100%', width: 130, borderRadius: 999 },
  heroBody: { padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  emblemStage: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center' },
  haloRing: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  emblem: {
    width: 50,
    height: 50,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  livePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  liveText: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.7 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  subtitle: { fontSize: 12.5, lineHeight: 18 },
  rowGap: { flexDirection: 'row', gap: 8 },
  actionPlaceholder: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nextCard: { padding: 0, overflow: 'hidden', flexDirection: 'row' },
  nextAccentBar: { width: 4 },
  nextTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  statRow: { flexDirection: 'row', gap: 8 },
  statTile: {
    flex: 1,
    borderRadius: 12,
    borderWidth: HAIR,
    paddingVertical: 10,
    paddingHorizontal: 10,
    gap: 6,
  },
  cardHdr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  classRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: HAIR,
    padding: 10,
  },
});
