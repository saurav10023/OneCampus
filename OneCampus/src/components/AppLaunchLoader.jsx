import React, { useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { AuthContext } from '@/context/AuthContext';
import BrandLogo from '@/components/BrandLogo';
import { useThemeTokens } from '@/styles/darkTheme';

/* ---------- theme (same language as Setups) ---------- */

const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.11)';
const SOLID = '#F4F4F5';

const RING = 132;
const DISC = 100;

const turn = (value) => value.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

// Fades in while sliding up a few points.
const rise = (value, distance = 10) => ({
  opacity: value,
  transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
});

/**
 * Full-screen startup splash shown over the root navigator while the session
 * is restored: the app mark inside a thin orbiting arc.
 */
const AppLaunchLoader = ({ minDuration = 2000, maxDuration = 2600, onFinish }) => {
  const { colors, dark } = useThemeTokens();
  const { width } = useWindowDimensions();
  const auth = useContext(AuthContext);
  const authLoading = Boolean(auth?.loading);
  const hasUser = Boolean(auth?.user);

  const [minDone, setMinDone] = useState(false);
  const [maxDone, setMaxDone] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [hidden, setHidden] = useState(false);

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const exitTimerRef = useRef(null);
  const exitAnimRef = useRef(null);

  const mark = useRef(new Animated.Value(0)).current;
  const name = useRef(new Animated.Value(0)).current;
  const foot = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const minTimer = setTimeout(() => setMinDone(true), minDuration);
    const maxTimer = setTimeout(() => setMaxDone(true), maxDuration);
    return () => {
      clearTimeout(minTimer);
      clearTimeout(maxTimer);
      clearTimeout(exitTimerRef.current);
      exitAnimRef.current?.stop();
    };
  }, [minDuration, maxDuration]);

  useEffect(() => {
    let alive = true;
    const appear = (value, delay) =>
      Animated.timing(value, { toValue: 1, delay, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true });

    const enter = Animated.parallel([appear(mark, 0), appear(name, 140), appear(foot, 260)]);
    // Stops at 85% until the app is actually ready.
    const fill = Animated.timing(progress, {
      toValue: 0.85, duration: minDuration, easing: Easing.bezier(0.3, 0.6, 0.3, 1), useNativeDriver: true,
    });
    const orbit = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true })
    );
    const halo = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );

    enter.start();
    fill.start();
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.())
      .catch(() => false)
      .then((reduce) => {
        if (!alive || reduce) return;
        orbit.start();
        halo.start();
      });

    return () => {
      alive = false;
      enter.stop();
      fill.stop();
      orbit.stop();
      halo.stop();
    };
  }, [mark, name, foot, progress, spin, pulse, minDuration]);

  const ready = minDone && (!authLoading || maxDone);

  useEffect(() => {
    if (!ready) return;
    setExiting(true);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(exitTimerRef.current);
      setHidden(true);
      onFinishRef.current?.();
    };
    exitAnimRef.current = Animated.sequence([
      Animated.timing(progress, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(exit, { toValue: 1, duration: 360, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
    ]);
    // Fallback in case the animation callback never fires.
    exitTimerRef.current = setTimeout(finish, 800);
    exitAnimRef.current.start(({ finished }) => { if (finished) finish(); });
  }, [ready, exit, progress]);

  if (hidden) return null;

  const accent = dark ? SOLID : colors.accent;
  const hair = dark ? LINE : colors.line;
  const barWidth = Math.min(width * 0.42, 180);
  const status = authLoading ? 'Restoring your session' : hasUser ? 'Welcome back' : 'Getting things ready';

  return (
    <Animated.View
      pointerEvents={exiting ? 'none' : 'auto'}
      accessibilityRole="progressbar"
      accessibilityLabel={`Starting BitAttend. ${status}`}
      style={[
        styles.overlay,
        { backgroundColor: colors.page, opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
      ]}
    >
      <Animated.View
        style={[styles.center, { transform: [{ scale: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }] }]}
      >
        <Animated.View
          style={[
            styles.stage,
            { opacity: mark, transform: [{ scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] },
          ]}
        >
          <Animated.View
            pointerEvents="none"
            style={[
              styles.halo,
              {
                backgroundColor: accent,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.025, 0.06] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }],
              },
            ]}
          />
          <View style={[styles.ring, { borderColor: hair }]} />
          <Animated.View
            style={[styles.ring, styles.arc, { borderTopColor: accent, transform: [{ rotate: turn(spin) }] }]}
          />
          <View
            style={[
              styles.disc,
              {
                backgroundColor: dark ? 'rgba(255,255,255,0.065)' : colors.surface,
                borderColor: hair,
              },
              dark && { borderTopColor: 'rgba(255,255,255,0.20)' },
            ]}
          >
            <BrandLogo size={60} radius={18} border={false} />
          </View>
        </Animated.View>

        <Animated.View style={[styles.titles, rise(name)]}>
          <Text style={[styles.name, { color: colors.ink }]}>BitAttend</Text>
          <Text style={[styles.tagline, { color: colors.muted }]}>Classes, attendance and CR updates</Text>
        </Animated.View>
      </Animated.View>

      <Animated.View style={[styles.footer, rise(foot)]}>
        <View style={[styles.track, { width: barWidth, backgroundColor: dark ? LINE : colors.line }]}>
          <Animated.View
            style={[
              styles.fill,
              {
                backgroundColor: accent,
                transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-barWidth, 0] }) }],
              },
            ]}
          />
        </View>
        <Text style={[styles.status, { color: colors.muted }]}>{status}</Text>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
    elevation: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { alignItems: 'center', gap: 24, paddingHorizontal: 24 },
  stage: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 176, height: 176, borderRadius: 88 },
  ring: { position: 'absolute', width: RING, height: RING, borderRadius: RING / 2, borderWidth: 2 },
  arc: { borderColor: 'transparent' },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    borderWidth: HAIR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: { alignItems: 'center', gap: 6 },
  name: { fontSize: 28, fontWeight: '800', letterSpacing: -0.8 },
  tagline: { fontSize: 12.5, lineHeight: 18, textAlign: 'center' },
  footer: { position: 'absolute', bottom: 56, alignItems: 'center', gap: 12 },
  track: { height: 3, borderRadius: 2, overflow: 'hidden' },
  fill: { width: '100%', height: '100%', borderRadius: 2 },
  status: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.2 },
});

export default AppLaunchLoader;