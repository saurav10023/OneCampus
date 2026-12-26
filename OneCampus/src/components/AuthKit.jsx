import React, { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CheckCircle2, RefreshCw, WifiOff } from 'lucide-react-native';
import { useNavigate } from '@/lib/router';
import { useThemeTokens } from '@/styles/darkTheme';
import BrandLogo from '@/components/BrandLogo';

/** Fade + rise on mount. 240 ms ease-out, native driver. */
export const FadeIn = ({ delay = 0, children, style }) => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(v, {
      toValue: 1,
      duration: 240,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [v, delay]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

/** Returns [animatedStyle, shake]. Call shake() when a form error appears. */
export const useShake = () => {
  const x = useRef(new Animated.Value(0)).current;
  const shake = useCallback(() => {
    x.setValue(0);
    Animated.sequence(
      [-8, 8, -6, 6, 0].map((to) =>
        Animated.timing(x, { toValue: to, duration: 55, useNativeDriver: true })
      )
    ).start();
  }, [x]);
  return [{ transform: [{ translateX: x }] }, shake];
};

export const useSubmitElapsed = (startedAt) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!startedAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  return startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
};

export const AuthServerStatus = ({ status, isWarming, showReadyBanner, elapsedSec, onRetry }) => {
  const { colors } = useThemeTokens();

  if (isWarming && elapsedSec >= 2) {
    return (
      <View
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        style={[styles.statusBanner, { backgroundColor: colors.warnBg, borderColor: colors.warnLine }]}
      >
        <View style={styles.statusLeft}>
          <View style={[styles.statusDot, { backgroundColor: colors.warnSolid }]} />
          <View style={styles.statusTextWrap}>
            <Text style={[styles.statusTitle, { color: colors.warnInk }]} numberOfLines={1}>
              Waking up server...
            </Text>
            <Text style={[styles.statusSub, { color: colors.warnFg }]}>
              Free server sleeps when idle (~20–40s on first visit).
            </Text>
          </View>
        </View>
        <Text style={[styles.statusTimer, { color: colors.warnFg }]}>{elapsedSec}s</Text>
      </View>
    );
  }

  if (showReadyBanner) {
    return (
      <View
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        style={[styles.statusBanner, { backgroundColor: colors.okBg, borderColor: colors.okLine }]}
      >
        <View style={styles.statusLeft}>
          <CheckCircle2 size={16} color={colors.okIcon} />
          <Text style={[styles.statusTitle, { color: colors.okInk }]}>Server is awake and ready</Text>
        </View>
      </View>
    );
  }

  if (status === 'unreachable') {
    return (
      <View style={[styles.statusBanner, { backgroundColor: colors.inset, borderColor: colors.line }]}>
        <View style={styles.statusLeft}>
          <WifiOff size={15} color={colors.muted} />
          <Text style={[styles.statusSub, { color: colors.muted }]} numberOfLines={1}>
            Server did not respond yet.
          </Text>
        </View>
        {onRetry ? (
          <Pressable
            onPress={onRetry}
            hitSlop={8}
            accessibilityRole="button"
            style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.7 }]}
          >
            <RefreshCw size={12} color={colors.accentSoft} />
            <Text style={[styles.retryText, { color: colors.accentSoft }]}>Retry</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return null;
};

/** Log in / Create account switcher. */
export const AuthTabs = ({ active }) => {
  const { colors, dark } = useThemeTokens();
  const navigate = useNavigate();
  const items = [
    { key: 'login', label: 'Log in', to: '/login' },
    { key: 'register', label: 'Create account', to: '/register' },
  ];
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.tabs, { backgroundColor: colors.inset, borderColor: colors.line }]}
    >
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Pressable
            key={it.key}
            onPress={() => (on ? null : navigate(it.to, { replace: true }))}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [
              styles.tab,
              on
                ? {
                    backgroundColor: dark ? colors.raised : colors.surface,
                    borderColor: dark ? 'rgba(255,255,255,0.22)' : colors.line,
                  }
                : { backgroundColor: pressed ? colors.line : 'transparent', borderColor: 'transparent' },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[styles.tabText, { color: on ? colors.ink : colors.muted, fontWeight: on ? '700' : '600' }]}
            >
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

/** Tinted brand panel with decorative rings. */
export const AuthHero = ({ eyebrow, title, subtitle, children }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={[styles.hero, { backgroundColor: colors.brandBg, borderColor: colors.brandLine }]}>
      <View pointerEvents="none" style={[styles.ring, styles.ringA, { borderColor: colors.brandRing }]} />
      <View pointerEvents="none" style={[styles.ring, styles.ringB, { borderColor: colors.brandRing }]} />
      <View pointerEvents="none" style={[styles.ring, styles.ringC, { borderColor: colors.brandRing }]} />

      <View style={styles.brandRow}>
        <BrandLogo size={36} />
        <Text style={[styles.brand, { color: colors.ink }]}>BitAttend</Text>
      </View>

      {eyebrow ? <Text style={[styles.eyebrow, { color: colors.brandFg }]}>{eyebrow}</Text> : null}
      <Text style={[styles.heroTitle, { color: colors.ink }]}>{title}</Text>
      {subtitle ? <Text style={[styles.heroSub, { color: colors.body }]}>{subtitle}</Text> : null}
      {children}
    </View>
  );
};

/** Text field with icon, focus ring, hint and error. Forwards its ref to the TextInput. */
export const AuthInput = forwardRef(function AuthInput(
  { label, optional, icon: Icon, trailing, hint, error, onFocus, onBlur, style, ...props },
  ref
) {
  const { colors } = useThemeTokens();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.badSolid : focused ? colors.accent : colors.line;
  return (
    <View style={styles.fieldWrap}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.body }]}>{label}</Text>
        {optional ? <Text style={[styles.optional, { color: colors.muted }]}>Optional</Text> : null}
      </View>
      <View
        style={[
          styles.inputBox,
          {
            backgroundColor: colors.inset,
            borderColor,
            borderWidth: focused || error ? 1.5 : 1,
          },
        ]}
      >
        {Icon ? (
          <View style={[styles.iconTile, { backgroundColor: focused ? colors.brandBg : colors.surface }]}>
            <Icon size={16} color={focused ? colors.accentSoft : colors.muted} />
          </View>
        ) : null}
        <TextInput
          ref={ref}
          placeholderTextColor={colors.faint}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, { color: colors.ink }, trailing ? styles.inputTrailing : null, style]}
          {...props}
        />
        {trailing}
      </View>
      {error ? (
        <Text style={[styles.errHint, { color: colors.badFg }]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hintText, { color: colors.muted }]}>{hint}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: 14,
    borderWidth: 1,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 42,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: { fontSize: 14, flexShrink: 1 },

  hero: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    overflow: 'hidden',
  },
  ring: { position: 'absolute', borderWidth: 1.5, borderRadius: 999 },
  ringA: { width: 190, height: 190, top: -70, right: -60, opacity: 0.36 },
  ringB: { width: 120, height: 120, top: -35, right: -25, opacity: 0.24 },
  ringC: { width: 90, height: 90, bottom: -40, right: 70, opacity: 0.20 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  brand: { fontSize: 18, fontWeight: '700', letterSpacing: -0.4 },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  heroTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  heroSub: { fontSize: 14.5, lineHeight: 21, marginTop: 6 },

  fieldWrap: { gap: 6 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  label: { flexShrink: 1, fontSize: 13, fontWeight: '600' },
  optional: { fontSize: 12 },
  inputBox: {
    minHeight: 50,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  iconTile: {
    width: 32,
    height: 32,
    borderRadius: 10,
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15 },
  inputTrailing: { paddingRight: 48 },
  hintText: { fontSize: 12, marginTop: 2 },
  errHint: { fontSize: 12, marginTop: 2 },

  statusBanner: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  statusLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusTextWrap: { flex: 1, minWidth: 0, gap: 1 },
  statusTitle: { fontSize: 12.5, fontWeight: '700' },
  statusSub: { fontSize: 11.5, lineHeight: 15 },
  statusTimer: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  retryBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 },
  retryText: { fontSize: 12, fontWeight: '700' },
});