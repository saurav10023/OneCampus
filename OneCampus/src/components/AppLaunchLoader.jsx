import React, { useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { AuthContext } from '@/context/AuthContext';
import { LoadingDots } from '@/components/Ui';
import BrandLogo from '@/components/BrandLogo';
import LaunchCharacter from '@/components/LaunchCharacter';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;

/**
 * Full-screen animated startup splash rendered over the root navigator while
 * session hydration and initial UI mount settle. Pairs the animated BitAttend
 * character with a staggered brand wordmark and live progress ribbon.
 */
const AppLaunchLoader = ({ minDuration = 2200, maxDuration = 3600, onFinish }) => {
  const { colors } = useThemeTokens();
  const auth = useContext(AuthContext);
  const authLoading = Boolean(auth?.loading);
  const hasUser = Boolean(auth?.user);

  const [minDone, setMinDone] = useState(false);
  const [maxDone, setMaxDone] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [hidden, setHidden] = useState(false);

  const aliveRef = useRef(true);
  const exitStartedRef = useRef(false);
  const exitFinishedRef = useRef(false);
  const exitAnimRef = useRef(null);
  const exitTimerRef = useRef(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  // Entrance & ambient native-driver animated values (all constant-shape transforms)
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const overlayScale = useRef(new Animated.Value(1)).current;

  const wordmarkOpacity = useRef(new Animated.Value(0)).current;
  const wordmarkY = useRef(new Animated.Value(18)).current;

  const metaOpacity = useRef(new Animated.Value(0)).current;
  const metaY = useRef(new Animated.Value(14)).current;

  const sweep = useRef(new Animated.Value(0)).current;
  const orbFloat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    aliveRef.current = true;

    const minTimer = setTimeout(() => {
      if (aliveRef.current) setMinDone(true);
    }, minDuration);

    const maxTimer = setTimeout(() => {
      if (aliveRef.current) setMaxDone(true);
    }, maxDuration);

    const smoothOut = Easing.bezier(0.22, 1, 0.36, 1);
    const entrance = Animated.parallel([
      Animated.sequence([
        Animated.delay(220),
        Animated.parallel([
          Animated.timing(wordmarkOpacity, {
            toValue: 1,
            duration: 580,
            easing: smoothOut,
            useNativeDriver: true,
          }),
          Animated.timing(wordmarkY, {
            toValue: 0,
            duration: 600,
            easing: smoothOut,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(420),
        Animated.parallel([
          Animated.timing(metaOpacity, {
            toValue: 1,
            duration: 560,
            easing: smoothOut,
            useNativeDriver: true,
          }),
          Animated.timing(metaY, {
            toValue: 0,
            duration: 580,
            easing: smoothOut,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);

    const sweepLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, {
          toValue: 1,
          duration: 1750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );

    const orbLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(orbFloat, {
          toValue: 1,
          duration: 2800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(orbFloat, {
          toValue: 0,
          duration: 2800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    entrance.start();
    sweepLoop.start();
    orbLoop.start();

    return () => {
      aliveRef.current = false;
      clearTimeout(minTimer);
      clearTimeout(maxTimer);
      clearTimeout(exitTimerRef.current);
      entrance.stop();
      sweepLoop.stop();
      orbLoop.stop();
      exitAnimRef.current?.stop();
    };
  }, [maxDuration, metaOpacity, metaY, minDuration, orbFloat, sweep, wordmarkOpacity, wordmarkY]);

  useEffect(() => {
    if (exitStartedRef.current) return undefined;
    if (!(minDone && (!authLoading || maxDone))) return undefined;

    exitStartedRef.current = true;
    setExiting(true);

    const completeExit = () => {
      if (!aliveRef.current || exitFinishedRef.current) return;
      exitFinishedRef.current = true;
      clearTimeout(exitTimerRef.current);
      setHidden(true);
      onFinishRef.current?.();
    };

    const exitAnim = Animated.parallel([
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 460,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(overlayScale, {
        toValue: 1.04,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    exitAnimRef.current = exitAnim;
    exitTimerRef.current = setTimeout(completeExit, 520);
    exitAnim.start(({ finished }) => {
      if (finished) completeExit();
    });

    return undefined;
  }, [authLoading, maxDone, minDone, overlayOpacity, overlayScale]);

  if (hidden) return null;

  const statusText = authLoading
    ? 'Restoring your BitAttend workspace…'
    : hasUser
      ? 'Welcome back'
      : 'Ready to get started';

  return (
    <Animated.View
      pointerEvents={exiting ? 'none' : 'auto'}
      accessibilityRole="progressbar"
      accessibilityLabel="Starting BitAttend"
      style={[
        styles.overlay,
        {
          backgroundColor: colors.page,
          opacity: overlayOpacity,
          transform: [{ scale: overlayScale }],
        },
      ]}
    >
      {/* Full-page atmospheric backdrop rings and floating gradient orbs */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbTop,
          {
            backgroundColor: colors.brandBg,
            borderColor: colors.brandLine,
            transform: [{ translateY: orbFloat.interpolate({ inputRange: [0, 1], outputRange: [0, 14] }) }],
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbBottom,
          {
            backgroundColor: colors.brandBg,
            borderColor: colors.brandLine,
            transform: [{ translateY: orbFloat.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) }],
          },
        ]}
      />
      <View
        pointerEvents="none"
        style={[styles.bgRingOuter, { borderColor: colors.brandLine || colors.lineSoft }]}
      />
      <View
        pointerEvents="none"
        style={[styles.bgRingInner, { borderColor: colors.lineSoft }]}
      />

      {/* Main hero stage: animated character + BitAttend wordmark */}
      <View style={styles.center}>
        <LaunchCharacter />

        <Animated.View
          style={[
            styles.wordmarkBlock,
            {
              opacity: wordmarkOpacity,
              transform: [{ translateY: wordmarkY }],
            },
          ]}
        >
          <View style={styles.brandLockup}>
            <BrandLogo size={42} radius={13} />
            <Text style={[styles.brandName, { color: colors.ink }]}>BitAttend</Text>
          </View>
          <View style={[styles.tagPill, { backgroundColor: colors.brandBg, borderColor: colors.brandLine }]}>
            <View style={[styles.tagDot, { backgroundColor: colors.okSolid }]} />
            <Text style={[styles.tagText, { color: colors.brandFg }]}>CAMPUS COMPANION</Text>
          </View>
        </Animated.View>

        <Animated.View
          style={[
            styles.metaBlock,
            {
              opacity: metaOpacity,
              transform: [{ translateY: metaY }],
            },
          ]}
        >
          <Text style={[styles.tagline, { color: colors.muted }]}>
            Classes · Attendance · CR Updates
          </Text>
        </Animated.View>
      </View>

      {/* Bottom full-width sleek progress ribbon + status card */}
      <Animated.View
        style={[
          styles.bottomBlock,
          {
            opacity: metaOpacity,
            transform: [{ translateY: metaY }],
          },
        ]}
      >
        <View style={[styles.track, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]}>
          <Animated.View
            style={[
              styles.sweepBar,
              {
                backgroundColor: colors.accent,
                transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-110, 220] }) }],
              },
            ]}
          />
        </View>
        <View style={styles.statusRow}>
          <LoadingDots color={colors.accent} size={4.5} />
          <Text style={[styles.statusText, { color: colors.muted }]}>{statusText}</Text>
        </View>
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
    paddingHorizontal: 24,
    paddingBottom: 48,
  },
  orbTop: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
    borderWidth: HAIR,
    top: -120,
    right: -100,
    opacity: 0.72,
  },
  orbBottom: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    borderWidth: HAIR,
    bottom: -100,
    left: -95,
    opacity: 0.62,
  },
  bgRingOuter: {
    position: 'absolute',
    width: 440,
    height: 440,
    borderRadius: 220,
    borderWidth: HAIR,
    opacity: 0.35,
  },
  bgRingInner: {
    position: 'absolute',
    width: 330,
    height: 330,
    borderRadius: 165,
    borderWidth: HAIR,
    opacity: 0.5,
  },
  center: {
    alignItems: 'center',
    gap: 14,
  },
  wordmarkBlock: {
    alignItems: 'center',
    gap: 10,
  },
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  brandName: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: 999,
    borderWidth: HAIR,
  },
  tagDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  tagText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  metaBlock: {
    alignItems: 'center',
  },
  tagline: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  bottomBlock: {
    position: 'absolute',
    bottom: 52,
    alignItems: 'center',
    gap: 12,
  },
  track: {
    width: 210,
    height: 5,
    borderRadius: 999,
    borderWidth: HAIR,
    overflow: 'hidden',
  },
  sweepBar: {
    width: 110,
    height: '100%',
    borderRadius: 999,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
});

export default AppLaunchLoader;
