import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useThemeTokens, RADII } from '@/styles/darkTheme';

/**
 * React Native CLI native helpers (both recommended):
 *   npm i @react-native-community/blur react-native-linear-gradient
 *   cd ios && pod install && cd ..
 *   then rebuild the app (npx react-native run-android / run-ios)
 * Without them everything still renders: solid fallback, no sheen.
 */
let BlurView = null;
let LinearGradient = null;
try { BlurView = require('@react-native-community/blur').BlurView; } catch (e) { BlurView = null; }
try { LinearGradient = require('react-native-linear-gradient').default; } catch (e) { LinearGradient = null; }

// Android @react-native-community/blur wraps decorView.findViewById(android.R.id.content)
// which can crash Fabric / NativeStack transitions (e.g. navigating to Home) when cards unmount or scroll.
// Keep native BlurView on iOS and use the crisp smoked-glass / clay fallback on Android.
const NATIVE_BLUR = Platform.OS === 'ios' && !!BlurView;
export const HAS_BLUR = NATIVE_BLUR;

/* ------------------------------------------------------------------ */
/* Apple-style liquid glass tokens: almost no tint, a lit top edge,    */
/* fading side edges, a soft gradient sheen and a strong blur.         */
/* ------------------------------------------------------------------ */
export const GLASS = {
  dark: {
    fill: 'rgba(255,255,255,0.055)',
    fillStrong: 'rgba(255,255,255,0.12)',
    fillPress: 'rgba(255,255,255,0.16)',
    edgeTop: 'rgba(255,255,255,0.18)',
    edgeSide: 'rgba(255,255,255,0.11)',
    edgeBottom: 'rgba(255,255,255,0.11)',
    sheen: 'rgba(255,255,255,0.055)',
    tint: 'rgba(10,14,24,0.68)', // smoked liquid glass matching Frontend .oc-card
    solid: '#0D1017',
    hairline: 'rgba(255,255,255,0.10)',
    shadow: '#000000',
  },
  light: {
    fill: 'rgba(255,255,255,0.42)',
    fillStrong: 'rgba(255,255,255,0.80)',
    fillPress: 'rgba(255,255,255,0.92)',
    edgeTop: 'rgba(255,255,255,0.95)',
    edgeSide: 'rgba(226,232,240,0.95)',
    edgeBottom: 'rgba(226,232,240,0.95)',
    sheen: 'rgba(255,255,255,0.55)',
    tint: 'rgba(255,255,255,0.30)',
    solid: '#FFFFFF',
    hairline: 'rgba(15,23,42,0.08)',
    shadow: '#1E293B',
  },
};

export const glassTokens = (dark) => (dark ? GLASS.dark : GLASS.light);

/** Light-catching border: bright top, softer sides, faint bottom. No separate rim line. */
export const glassEdge = (dark) => {
  const g = glassTokens(dark);
  return {
    borderWidth: 1,
    borderTopColor: g.edgeTop,
    borderLeftColor: g.edgeSide,
    borderRightColor: g.edgeSide,
    borderBottomColor: g.edgeBottom,
  };
};

/** Glass surface style for buttons, pills, active rows. */
export const glassSurface = (dark, { strong = false, pressed = false, shadow = true } = {}) => {
  const g = glassTokens(dark);
  return {
    backgroundColor: pressed ? g.fillPress : strong ? g.fillStrong : g.fill,
    ...glassEdge(dark),
    ...(shadow
      ? Platform.select({
          android: { elevation: 0 },
          default: {
            shadowColor: g.shadow,
            shadowOpacity: dark ? 0.35 : 0.12,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 6 },
          },
        })
      : null),
  };
};

/** Soft top-down highlight. Clipped by the parent's radius, so it never shows as a line. */
export const GlassSheen = ({ dark, height = '55%' }) => {
  if (!LinearGradient) return null;
  const g = glassTokens(dark);
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[g.sheen, 'rgba(255,255,255,0)']}
      style={[styles.sheen, { height }]}
    />
  );
};

/**
 * Hairline separator that fades out at both ends, with a faint glow under it.
 * `absolute` pins it to the bottom of the parent.
 */
export const GlassDivider = ({ dark, absolute = false, style }) => {
  const line = dark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.12)';
  const glow = dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.9)';
  const clear = 'rgba(255,255,255,0)';
  const pos = absolute ? styles.dividerAbs : null;
  if (!LinearGradient) {
    return <View pointerEvents="none" style={[styles.divider, pos, { backgroundColor: line }, style]} />;
  }
  return (
    <View pointerEvents="none" style={[pos, style]}>
      <LinearGradient
        colors={[clear, line, line, clear]}
        locations={[0, 0.2, 0.8, 1]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.divider}
      />
      <LinearGradient
        colors={[clear, glow, glow, clear]}
        locations={[0, 0.25, 0.75, 1]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.dividerGlow}
      />
    </View>
  );
};

const blurType = (dark) =>
  Platform.OS === 'ios'
    ? dark ? 'ultraThinMaterialDark' : 'ultraThinMaterialLight'
    : dark ? 'dark' : 'light';

// expo-style 0–100 intensity → community blurAmount (~0–25)
const blurAmount = (intensity) => Math.max(1, Math.min(25, Math.round(intensity / 4)));

/**
 * Fills its parent with frosted glass. Parent needs overflow: 'hidden'.
 * Dark mode by default; pass `light` to also use glass in light mode (navbar, drawer).
 */
export const GlassBackdrop = ({ intensity = 45, light = false }) => {
  const { colors } = useThemeTokens();
  const dark = !!colors.dark;
  if (!dark && !light) return null;
  const g = glassTokens(dark);
  return (
    <>
      {NATIVE_BLUR ? (
        <>
          <BlurView
            blurType={blurType(dark)}
            blurAmount={blurAmount(intensity)}
            reducedTransparencyFallbackColor={g.solid}
            overlayColor="transparent"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: g.tint }]} />
        </>
      ) : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: g.solid }]} />
      )}
      <GlassSheen dark={dark} height="45%" />
    </>
  );
};

/** Clay card in light mode, liquid glass card in dark mode. `style` styles the inner content. */
export const GlassCard = ({ children, style, radius = RADII.container, level = 1 }) => {
  const { colors, card } = useThemeTokens();
  const dark = !!colors.dark;
  const blurred = dark && HAS_BLUR;
  return (
    <View
      style={[
        card(level),
        { borderRadius: radius },
        blurred && { backgroundColor: 'transparent' },
        dark && glassEdge(true),
      ]}
    >
      <View style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
        <GlassBackdrop />
        {children}
      </View>
    </View>
  );
};

/** Back-compat: same signature as before, now Apple-style glass in both modes. */
export const glassButtonStyle = (c, pressed = false) => glassSurface(!!c.dark, { pressed });

/** Clear liquid-glass button. `round` makes a perfect circle/pill. */
export const GlassButton = ({ onPress, children, style, radius = RADII.control, label, round, strong }) => {
  const { colors } = useThemeTokens();
  const dark = !!colors.dark;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [
        glassSurface(dark, { pressed, strong }),
        {
          borderRadius: round ? RADII.pill : radius,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        },
        pressed && { transform: [{ scale: 0.95 }] },
        style,
      ]}
    >
      <GlassSheen dark={dark} />
      {children}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  sheen: { position: 'absolute', top: 0, left: 0, right: 0 },
  divider: { height: StyleSheet.hairlineWidth * 2, width: '100%' },
  dividerGlow: { height: 1, width: '100%' },
  dividerAbs: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});