import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, Text, View } from 'react-native';
import { CheckCircle2 } from 'lucide-react-native';
import { Button, Modal } from './Ui';
import { semesterProgress } from '@/lib/dateui';
import { useThemeTokens } from '@/styles/darkTheme';

export const FadeIn = ({ delay = 0, style, children }) => {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(8)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 280, delay, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 280, delay, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [delay, opacity, translateY]);

  return (
    <Animated.View style={[{ opacity, transform: [{ translateY }] }, style]}>
      {children}
    </Animated.View>
  );
};

export const Skeleton = ({ height = 80, style }) => {
  const { colors } = useThemeTokens();
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        {
          height,
          borderRadius: 16,
          backgroundColor: colors.lineSoft,
          borderWidth: 1,
          borderColor: colors.line,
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

export const SkeletonList = ({ count = 4, height = 84 }) => (
  <View style={{ gap: 10 }}>
    {Array.from({ length: count }).map((_, i) => (
      <Skeleton key={i} height={height} />
    ))}
  </View>
);

export const Tabs = ({ items, value, onChange, size = 'md', style }) => {
  const { colors } = useThemeTokens();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[
        {
          borderRadius: 14,
          backgroundColor: colors.inset,
          borderWidth: 1,
          borderColor: colors.line,
          padding: size === 'sm' ? 4 : 6,
          alignSelf: 'flex-start',
          maxWidth: '100%',
        },
        style,
      ]}
      contentContainerStyle={{ gap: 4, alignItems: 'center' }}
    >
      {items.map(({ key, label: itemLabel, icon: Icon, count }) => {
        const on = value === key;
        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              height: size === 'sm' ? 34 : 40,
              paddingHorizontal: size === 'sm' ? 12 : 14,
              borderRadius: 10,
              backgroundColor: on ? colors.accent : 'transparent',
            }}
          >
            {Icon && <Icon size={15} color={on ? '#FFFFFF' : colors.body} />}
            <Text style={{ fontSize: size === 'sm' ? 12.5 : 13.5, fontWeight: '600', color: on ? '#FFFFFF' : colors.body }}>
              {itemLabel}
            </Text>
            {count != null && (
              <View
                style={{
                  minWidth: 20,
                  height: 20,
                  paddingHorizontal: 6,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: on ? 'rgba(255,255,255,0.24)' : colors.line,
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '600', color: on ? '#FFFFFF' : colors.muted }}>{count}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

export const ConfirmDialog = ({ open, title, children, confirmLabel = 'Confirm', cancelLabel = 'Cancel', tone = 'danger', busy, onConfirm, onClose }) => {
  const { colors } = useThemeTokens();
  return (
    <Modal open={open} onClose={() => !busy && onClose()} title={title}>
      <View style={{ gap: 18 }}>
        <View style={{ gap: 6 }}>
          {typeof children === 'string' ? (
            <Text style={{ fontSize: 14, lineHeight: 20, color: colors.body }}>{children}</Text>
          ) : (
            children
          )}
        </View>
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
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: colors.okLine,
          backgroundColor: colors.okBg,
          paddingHorizontal: 14,
          paddingVertical: 11,
        }}
      >
        <CheckCircle2 size={16} color={colors.okIcon} />
        <Text style={{ flex: 1, fontSize: 13.5, color: colors.okFg }}>{message}</Text>
      </View>
    </FadeIn>
  );
};

export const SemesterBar = ({ start, end, dark = false }) => {
  const { colors } = useThemeTokens();
  const p = semesterProgress(start, end);
  if (p.state === 'unknown') return null;
  return (
    <View>
      <View
        style={{
          height: 8,
          borderRadius: 999,
          overflow: 'hidden',
          backgroundColor: dark ? 'rgba(255,255,255,0.25)' : colors.track,
        }}
      >
        <View
          style={{
            height: '100%',
            width: `${p.pct}%`,
            borderRadius: 999,
            backgroundColor: dark ? '#FFFFFF' : colors.accent,
          }}
        />
      </View>
      <Text style={{ fontSize: 12.5, marginTop: 6, color: dark ? 'rgba(255,255,255,0.8)' : colors.muted }}>{p.label}</Text>
    </View>
  );
};
