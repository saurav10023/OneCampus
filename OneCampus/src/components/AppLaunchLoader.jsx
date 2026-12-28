import React, { useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { AuthContext } from '@/context/AuthContext';
import BrandLogo from '@/components/BrandLogo';
import { useThemeTokens } from '@/styles/darkTheme';

const LINE = 'rgba(255,255,255,0.12)';
const SOLID = '#F4F4F5';
const FEATURES = ['Classes', 'Attendance', 'CR updates'];

// Fades in while sliding up a few points.
const rise = (value, distance = 10) => ({
  opacity: value,
  transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
});

/**
 * Full-screen startup splash shown while the session is restored.
 * Render it as a sibling of the root navigator, outside any SafeAreaView.
 */
const AppLaunchLoader = ({ minDuration = 1500, maxDuration = 2000, onFinish }) => {
  const { colors, dark } = useThemeTokens();
  const { width, height } = useWindowDimensions();
  const auth = useContext(AuthContext);
  const authLoading = Boolean(auth?.loading);

  const [minDone, setMinDone] = useState(false);
  const [maxDone, setMaxDone] = useState(false);
  const [hidden, setHidden] = useState(false);

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const mark = useRef(new Animated.Value(0)).current;
  const title = useRef(new Animated.Value(0)).current;
  const chips = useRef(FEATURES.map(() => new Animated.Value(0))).current;
  const foot = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;
  const exit = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const minTimer = setTimeout(() => setMinDone(true), minDuration);
    const maxTimer = setTimeout(() => setMaxDone(true), maxDuration);
    return () => {
      clearTimeout(minTimer);
      clearTimeout(maxTimer);
    };
  }, [minDuration, maxDuration]);

  useEffect(() => {
    let alive = true;
    const appear = (value, delay) =>
      Animated.timing(value, { toValue: 1, delay, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true });

    const enter = Animated.parallel([
      appear(mark, 0),
      appear(title, 120),
      ...chips.map((chip, i) => appear(chip, 260 + i * 130)),
      appear(foot, 300),
    ]);
    const orbit = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true })
    );

    enter.start();
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.())
      .catch(() => false)
      .then((reduce) => {
        if (alive && !reduce) orbit.start();
      });

    return () => {
      alive = false;
      enter.stop();
      orbit.stop();
    };
  }, [mark, title, chips, foot, spin]);

  const ready = minDone && (!authLoading || maxDone);

  useEffect(() => {
    if (!ready) return undefined;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      setHidden(true);
      onFinishRef.current?.();
    };
    const leave = Animated.timing(exit, {
      toValue: 1,
      duration: 320,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    // Fallback in case the animation callback never fires.
    const fallback = setTimeout(finish, 600);
    leave.start(({ finished }) => {
      if (finished) finish();
    });
    return () => {
      done = true;
      clearTimeout(fallback);
      leave.stop();
    };
  }, [ready, exit]);

  if (hidden) return null;

  // Scales with the shorter side: small phones, tablets, landscape, foldables.
  const ring = Math.round(Math.min(Math.max(Math.min(width, height) * 0.32, 108), 168));
  const disc = Math.round(ring * 0.76);
  const logo = Math.round(ring * 0.46);
  const stroke = ring >= 150 ? 3.5 : 3;

  const accent = dark ? SOLID : colors.accent;
  const hair = dark ? LINE : colors.line;
  const circle = (size) => ({ width: size, height: size, borderRadius: size / 2 });

  const status = authLoading ? 'Restoring your session…' : auth?.user ? 'Welcome back' : 'Getting things ready…';

  const springTo = (toValue) =>
    Animated.spring(press, { toValue, speed: 28, bounciness: 9, useNativeDriver: true }).start();

  return (
    <Animated.View
      pointerEvents={ready ? 'none' : 'auto'}
      accessible
      accessibilityViewIsModal
      accessibilityRole="progressbar"
      accessibilityLabel={`Starting BitAttend. Your college day in one place. ${status}`}
      style={[
        styles.overlay,
        { backgroundColor: colors.page, opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
      ]}
    >
      <Animated.View
        style={[styles.content, { transform: [{ scale: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] }]}
      >
        <Animated.View
          style={{
            opacity: mark,
            transform: [{ scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }],
          }}
        >
          <Pressable onPressIn={() => springTo(0.92)} onPressOut={() => springTo(1)}>
            <Animated.View style={[styles.center, circle(ring), { transform: [{ scale: press }] }]}>
              <View style={[styles.layer, circle(ring), { borderWidth: stroke, borderColor: hair }]} />
              <Animated.View
                style={[
                  styles.layer,
                  circle(ring),
                  {
                    borderWidth: stroke,
                    borderColor: 'transparent',
                    borderTopColor: accent,
                    transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
                  },
                ]}
              />
              <View
                style={[
                  styles.center,
                  circle(disc),
                  { backgroundColor: colors.surface, borderColor: hair, borderWidth: StyleSheet.hairlineWidth },
                ]}
              >
                <BrandLogo size={logo} radius={Math.round(logo * 0.3)} border={false} />
              </View>
            </Animated.View>
          </Pressable>
        </Animated.View>

        <Animated.View style={[styles.titles, rise(title)]}>
          <Text maxFontSizeMultiplier={1.3} style={[styles.name, { color: colors.ink }]}>
            BitAttend
          </Text>
          <Text maxFontSizeMultiplier={1.3} style={[styles.tagline, { color: colors.muted }]}>
            Your college day, in one place
          </Text>
        </Animated.View>

        <View style={styles.chips}>
          {FEATURES.map((label, i) => (
            <Animated.View key={label} style={[styles.chip, { borderColor: hair, backgroundColor: colors.surface }, rise(chips[i])]}>
              <Text maxFontSizeMultiplier={1.2} style={[styles.chipText, { color: colors.ink }]}>
                {label}
              </Text>
            </Animated.View>
          ))}
        </View>

        <Animated.Text maxFontSizeMultiplier={1.2} style={[styles.status, { color: colors.muted, opacity: foot }]}>
          {status}
        </Animated.Text>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    elevation: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { alignItems: 'center', gap: 18, paddingHorizontal: 24 },
  center: { alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute' },
  titles: { alignItems: 'center', gap: 4 },
  name: { fontSize: 28, fontWeight: '800', letterSpacing: -0.8 },
  tagline: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  chipText: { fontSize: 12, fontWeight: '600' },
  status: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.2 },
});

export default AppLaunchLoader;