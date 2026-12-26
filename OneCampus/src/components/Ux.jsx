import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CheckCircle2 } from 'lucide-react-native';
import { Button, Modal } from './Ui';
import { semesterProgress } from '@/lib/dateui';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;

let cachedReduceMotion = false;
if (!process.env.JEST_WORKER_ID && AccessibilityInfo?.isReduceMotionEnabled) {
  AccessibilityInfo.isReduceMotionEnabled()
    .then((v) => {
      cachedReduceMotion = Boolean(v);
    })
    .catch(() => {});
  AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => {
    cachedReduceMotion = Boolean(v);
  });
}

// Short ease-out entrance (190 ms). Skipped when the OS asks for reduced motion.
export const FadeIn = ({ delay = 0, style, children }) => {
  const opacity = useRef(new Animated.Value(cachedReduceMotion ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(cachedReduceMotion ? 0 : 4)).current;

  useEffect(() => {
    if (cachedReduceMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      return undefined;
    }
    const cfg = { duration: 190, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true };
    const anim = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, ...cfg }),
      Animated.timing(translateY, { toValue: 0, ...cfg }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [delay, opacity, translateY]);

  return <Animated.View style={[{ opacity, transform: [{ translateY }] }, style]}>{children}</Animated.View>;
};

// Glass placeholder: translucent fill, hairline border, soft pulse.
export const Skeleton = ({ height = 80, style }) => {
  const { colors, dark } = useThemeTokens();
  const pulse = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 780, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.48, duration: 780, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          height,
          borderRadius: 22,
          backgroundColor: dark ? (colors.cardSurface || '#0D1017') : colors.surface,
          borderWidth: 1,
          borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
          ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
          opacity: pulse,
        },
        style,
      ]}
    />
  );
};

export const SkeletonCards = ({ count = 4, height = 140 }) => (
  <View style={{ gap: 12 }}>
    {Array.from({ length: count }).map((_, i) => (
      <Skeleton key={i} height={height} />
    ))}
  </View>
);

export const SkeletonList = ({ count = 4, height = 72 }) => (
  <View style={{ gap: 8 }}>
    {Array.from({ length: count }).map((_, i) => (
      <Skeleton key={i} height={height} />
    ))}
  </View>
);

// Pull-to-refresh control themed to match the app (drop-in for RefreshControl).
// Usage: <ScrollView refreshControl={<GlassRefreshControl refreshing={refreshing} onRefresh={onRefresh} />} />
export const GlassRefreshControl = ({ refreshing = false, onRefresh, title, ...rest }) => {
  const { colors } = useThemeTokens();
  return (
    <RefreshControl
      refreshing={Boolean(refreshing)}
      onRefresh={onRefresh}
      tintColor={colors.accent}
      colors={[colors.accent]}
      progressBackgroundColor={colors.surface}
      title={title}
      titleColor={colors.muted}
      {...rest}
    />
  );
};

// Segmented tabs: glass track, accent pill for the active tab.
export const Tabs = ({ items, value, onChange, size = 'md', style }) => {
  const { colors, dark } = useThemeTokens();
  const h = size === 'sm' ? 36 : 40;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      style={[
        {
          borderRadius: 14,
          backgroundColor: colors.inset,
          borderWidth: 1,
          borderColor: colors.line,
          padding: 4,
          alignSelf: 'flex-start',
          maxWidth: '100%',
          flexGrow: 0,
        },
        style,
      ]}
      contentContainerStyle={{ gap: 4, alignItems: 'center' }}
    >
      {items.map(({ key, label, icon: Icon, count }) => {
        const on = value === key;
        const fg = on ? '#FFFFFF' : colors.body;
        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            hitSlop={size === 'sm' ? 2 : 0}
            accessibilityRole="tab"
            accessibilityLabel={count != null ? `${label}, ${count}` : label}
            accessibilityState={{ selected: on }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              height: h,
              paddingHorizontal: size === 'sm' ? 12 : 14,
              borderRadius: 10,
              backgroundColor: on ? colors.accent : pressed ? colors.hover : 'transparent',
            })}
          >
            {Icon && <Icon size={15} color={fg} />}
            <Text style={{ fontSize: size === 'sm' ? 13 : 13.5, fontWeight: on ? '700' : '600', color: fg }}>{label}</Text>
            {count != null && (
              <View
                style={{
                  minWidth: 20,
                  height: 20,
                  paddingHorizontal: 6,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: on ? 'rgba(255,255,255,0.24)' : dark ? 'rgba(255,255,255,0.10)' : colors.line,
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: on ? '#FFFFFF' : colors.muted }}>{count}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

export const ConfirmDialog = ({
  open,
  title,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy,
  onConfirm,
  onClose,
}) => {
  const { colors } = useThemeTokens();
  return (
    <Modal open={open} onClose={() => !busy && onClose()} title={title}>
      <View style={{ gap: 16 }}>
        {typeof children === 'string' ? (
          <Text style={{ fontSize: 14, lineHeight: 21, color: colors.body }}>{children}</Text>
        ) : (
          children
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button variant="glass" disabled={busy} onPress={onClose} style={{ flex: 1 }}>{cancelLabel}</Button>
          <Button variant={tone} loading={busy} onPress={onConfirm} style={{ flex: 1 }}>{confirmLabel}</Button>
        </View>
      </View>
    </Modal>
  );
};

export const useFlash = (ms = 4000) => {
  const [msg, setMsg] = useState('');
  const timer = useRef(null);
  const flash = useCallback(
    (text) => {
      setMsg(text);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setMsg(''), ms);
    },
    [ms]
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  return [msg, flash];
};

export const Flash = ({ message }) => {
  const { colors } = useThemeTokens();
  if (!message) return null;
  return (
    <FadeIn>
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          borderRadius: 16,
          borderWidth: HAIR,
          borderColor: colors.okLine,
          backgroundColor: colors.okBg,
          paddingVertical: 12,
          paddingHorizontal: 13,
        }}
      >
        <CheckCircle2 size={17} color={colors.okIcon} />
        <Text style={{ flex: 1, fontSize: 13.5, lineHeight: 19, fontWeight: '500', color: colors.okInk || colors.okFg }}>{message}</Text>
      </View>
    </FadeIn>
  );
};

export const SemesterBar = ({ start, end, dark }) => {
  const { colors, dark: themeDark } = useThemeTokens();
  const isDark = dark ?? themeDark;
  const p = semesterProgress(start, end);
  if (p.state === 'unknown') return null;
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(p.pct) }}>
      <View style={{ height: 8, borderRadius: 999, overflow: 'hidden', backgroundColor: isDark ? 'rgba(255,255,255,0.25)' : colors.track }}>
        <View style={{ height: '100%', width: `${p.pct}%`, borderRadius: 999, backgroundColor: isDark ? '#FFFFFF' : colors.accent }} />
      </View>
      <Text style={{ fontSize: 12, marginTop: 6, color: isDark ? 'rgba(255,255,255,0.8)' : colors.muted }}>{p.label}</Text>
    </View>
  );
};