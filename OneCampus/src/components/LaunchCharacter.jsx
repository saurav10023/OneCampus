import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Check } from 'lucide-react-native';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;

/**
 * Animated BitAttend mascot character with levitation bob, pulsing floor shadow,
 * waving hand, realistic periodic eye blinks, graduation cap, and twinkling gold sparkles.
 * Uses constant-shape native-driver transforms on Animated.View for Android Fabric safety.
 */
const LaunchCharacter = () => {
  const { colors } = useThemeTokens();

  const enter = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0)).current;
  const blink = useRef(new Animated.Value(1)).current;
  const sparkle = useRef(new Animated.Value(0)).current;
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const chipFloat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const enterAnim = Animated.spring(enter, {
      toValue: 1,
      tension: 36,
      friction: 9,
      useNativeDriver: true,
    });

    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: 1,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const waveLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(wave, {
          toValue: 1,
          duration: 580,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(wave, {
          toValue: -0.4,
          duration: 640,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(wave, {
          toValue: 0.85,
          duration: 540,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(wave, {
          toValue: 0,
          duration: 620,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.delay(1100),
      ])
    );

    const blinkLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(2600),
        Animated.timing(blink, {
          toValue: 0.08,
          duration: 125,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(blink, {
          toValue: 1,
          duration: 145,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.delay(500),
      ])
    );

    const sparkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparkle, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(sparkle, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const chipLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(chipFloat, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(chipFloat, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const makeSonar = (val, delay) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 2500,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(val, { toValue: 0, duration: 0, useNativeDriver: true }),
        ])
      );

    const sonar1 = makeSonar(ring1, 150);
    const sonar2 = makeSonar(ring2, 1350);

    enterAnim.start();
    bobLoop.start();
    waveLoop.start();
    blinkLoop.start();
    sparkleLoop.start();
    chipLoop.start();
    sonar1.start();
    sonar2.start();

    return () => {
      enterAnim.stop();
      bobLoop.stop();
      waveLoop.stop();
      blinkLoop.stop();
      sparkleLoop.stop();
      chipLoop.stop();
      sonar1.stop();
      sonar2.stop();
    };
  }, [blink, bob, chipFloat, enter, ring1, ring2, sparkle, wave]);

  return (
    <Animated.View
      style={[
        styles.stage,
        {
          opacity: enter.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1] }),
          transform: [
            { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.68, 1] }) },
            { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) },
          ],
        },
      ]}
    >
      {/* Back glowing halo & concentric sonar rings */}
      <View
        pointerEvents="none"
        style={[styles.backDisc, { backgroundColor: colors.brandBg, borderColor: colors.brandLine }]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.sonarRing,
          {
            borderColor: colors.accent,
            opacity: ring1.interpolate({ inputRange: [0, 0.72, 1], outputRange: [0.42, 0.12, 0] }),
            transform: [{ scale: ring1.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.48] }) }],
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.sonarRing,
          {
            borderColor: colors.accentSoft || colors.accent,
            opacity: ring2.interpolate({ inputRange: [0, 0.72, 1], outputRange: [0.35, 0.1, 0] }),
            transform: [{ scale: ring2.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.46] }) }],
          },
        ]}
      />

      {/* Reactive ground shadow */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.shadow,
          {
            backgroundColor: colors.accent,
            opacity: bob.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0.1] }),
            transform: [{ scaleX: bob.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }) }],
          },
        ]}
      />

      {/* Gold 4-point sparkles inspired by the BitAttend emblem */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.sparkleTop,
          {
            transform: [
              { scale: sparkle.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.18] }) },
              { rotate: sparkle.interpolate({ inputRange: [0, 1], outputRange: ['-8deg', '12deg'] }) },
            ],
          },
        ]}
      >
        <Svg width={28} height={28} viewBox="0 0 28 28">
          <Defs>
            <LinearGradient id="baStarA" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FDE047" />
              <Stop offset="1" stopColor="#F59E0B" />
            </LinearGradient>
          </Defs>
          <Path
            d="M14 1 L17.4 10.6 L27 14 L17.4 17.4 L14 27 L10.6 17.4 L1 14 L10.6 10.6 Z"
            fill="url(#baStarA)"
          />
          <Circle cx="14" cy="14" r="3" fill="#FFFBEB" />
        </Svg>
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.sparkleLeft,
          {
            transform: [
              { scale: sparkle.interpolate({ inputRange: [0, 1], outputRange: [1.1, 0.78] }) },
              { rotate: sparkle.interpolate({ inputRange: [0, 1], outputRange: ['10deg', '-10deg'] }) },
            ],
          },
        ]}
      >
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <Path
            d="M12 1 L14.8 9.2 L23 12 L14.8 14.8 L12 23 L9.2 14.8 L1 12 L9.2 9.2 Z"
            fill="#38BDF8"
          />
        </Svg>
      </Animated.View>

      {/* Levitating BitAttend mascot buddy */}
      <Animated.View
        style={[
          styles.buddyWrap,
          {
            transform: [
              { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [2, -10] }) },
              { rotate: bob.interpolate({ inputRange: [0, 1], outputRange: ['-1.5deg', '1.8deg'] }) },
            ],
          },
        ]}
      >
        {/* Waving hand rotating around shoulder pivot */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.waveArm,
            {
              transform: [
                {
                  rotate: wave.interpolate({
                    inputRange: [-0.45, 0, 1],
                    outputRange: ['-12deg', '0deg', '22deg'],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width={44} height={44} viewBox="0 0 44 44">
            <Defs>
              <LinearGradient id="baArmGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#38BDF8" />
                <Stop offset="1" stopColor="#4F46E5" />
              </LinearGradient>
            </Defs>
            <Path
              d="M6 34 C14 33, 24 23, 29 12 C31 7, 37 10, 35 15 C30 27, 19 37, 8 39 Z"
              fill="url(#baArmGrad)"
            />
            <Circle cx="32.5" cy="11.5" r="5.5" fill="#FDE68A" />
          </Svg>
        </Animated.View>

        {/* Main SVG character body + graduation cap + chest check badge */}
        <Svg width={144} height={154} viewBox="0 0 144 154">
          <Defs>
            <LinearGradient id="baBodyGrad" x1="0.15" y1="0" x2="0.85" y2="1">
              <Stop offset="0" stopColor="#38BDF8" />
              <Stop offset="0.52" stopColor="#4F46E5" />
              <Stop offset="1" stopColor="#6D28D9" />
            </LinearGradient>
            <LinearGradient id="baCapGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#0EA5E9" />
              <Stop offset="1" stopColor="#4F46E5" />
            </LinearGradient>
            <LinearGradient id="baCheckGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#34D399" />
              <Stop offset="1" stopColor="#10B981" />
            </LinearGradient>
          </Defs>

          {/* Left resting arm */}
          <Path d="M34 86 C20 92, 18 108, 28 112 C34 114, 38 106, 38 96 Z" fill="#0EA5E9" />

          {/* Sneakers / feet */}
          <Rect x="44" y="130" width="22" height="12" rx="6" fill="#1E1B4B" />
          <Rect x="78" y="130" width="22" height="12" rx="6" fill="#1E1B4B" />
          <Rect x="46" y="137" width="18" height="4" rx="2" fill="#38BDF8" />
          <Rect x="80" y="137" width="18" height="4" rx="2" fill="#38BDF8" />

          {/* Rounded body */}
          <Rect x="32" y="42" width="80" height="92" rx="38" fill="url(#baBodyGrad)" />
          {/* Soft belly highlight */}
          <Rect x="42" y="90" width="60" height="38" rx="19" fill="rgba(255,255,255,0.16)" />

          {/* Medallion attendance badge on chest */}
          <Circle cx="72" cy="109" r="13.5" fill="#FFFFFF" />
          <Path
            d="M65.5 109.5 L70 114 L79 104.5"
            fill="none"
            stroke="url(#baCheckGrad)"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Face visor */}
          <Rect x="41" y="51" width="62" height="33" rx="16.5" fill="#0F172A" />
          {/* Rosy cheeks + happy smile */}
          <Circle cx="50" cy="72" r="3" fill="#FB7185" opacity="0.72" />
          <Circle cx="94" cy="72" r="3" fill="#FB7185" opacity="0.72" />
          <Path
            d="M64 73 Q72 79 80 73"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Graduation cap perched on head */}
          <Path d="M48 34 L48 45 Q72 52 96 45 L96 34 Z" fill="#4338CA" />
          <Path d="M72 10 L114 26 L72 41 L30 26 Z" fill="url(#baCapGrad)" />
          <Path d="M72 10 L114 26 L72 41 Z" fill="rgba(15,23,42,0.12)" />
          <Circle cx="72" cy="25" r="3.2" fill="#FBBF24" />
          {/* Golden tassel hanging down left brim */}
          <Path d="M72 25 L40 28 L37 48" fill="none" stroke="#F59E0B" strokeWidth="2.6" strokeLinecap="round" />
          <Circle cx="37" cy="48" r="3" fill="#FBBF24" />
          <Path d="M35 50 L39 50 L41 59 L33 59 Z" fill="#F59E0B" />
        </Svg>

        {/* Expressive blinking eyes synced over the SVG face visor */}
        <View pointerEvents="none" style={styles.eyesRow}>
          <Animated.View style={[styles.eye, { transform: [{ scaleY: blink }] }]}>
            <View style={styles.eyeGlint} />
          </Animated.View>
          <Animated.View style={[styles.eye, { transform: [{ scaleY: blink }] }]}>
            <View style={styles.eyeGlint} />
          </Animated.View>
        </View>
      </Animated.View>

      {/* Floating student status chip */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.statusChip,
          {
            backgroundColor: colors.surface,
            borderColor: colors.okLine || colors.line,
            transform: [
              { translateY: chipFloat.interpolate({ inputRange: [0, 1], outputRange: [3, -5] }) },
            ],
          },
        ]}
      >
        <View style={[styles.chipCheck, { backgroundColor: colors.okSolid }]}>
          <Check size={10} color="#FFFFFF" strokeWidth={3} />
        </View>
        <Text style={[styles.chipText, { color: colors.ink }]}>On track</Text>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  stage: {
    width: 214,
    height: 196,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backDisc: {
    position: 'absolute',
    width: 148,
    height: 148,
    borderRadius: 74,
    borderWidth: HAIR,
  },
  sonarRing: {
    position: 'absolute',
    width: 144,
    height: 144,
    borderRadius: 72,
    borderWidth: 1.5,
  },
  shadow: {
    position: 'absolute',
    bottom: 12,
    width: 86,
    height: 14,
    borderRadius: 999,
  },
  sparkleTop: {
    position: 'absolute',
    top: 12,
    right: 22,
  },
  sparkleLeft: {
    position: 'absolute',
    bottom: 44,
    left: 20,
  },
  buddyWrap: {
    width: 144,
    height: 154,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveArm: {
    position: 'absolute',
    top: 66,
    right: -12,
    width: 44,
    height: 44,
  },
  eyesRow: {
    position: 'absolute',
    top: 58,
    left: 48,
    width: 48,
    height: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 5,
  },
  eye: {
    width: 11,
    height: 13,
    borderRadius: 5.5,
    backgroundColor: '#38BDF8',
    alignItems: 'flex-end',
    paddingTop: 2.5,
    paddingRight: 2.5,
  },
  eyeGlint: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  statusChip: {
    position: 'absolute',
    bottom: 20,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 999,
    borderWidth: HAIR,
  },
  chipCheck: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
});

export default LaunchCharacter;
