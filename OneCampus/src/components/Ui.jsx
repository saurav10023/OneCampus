import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal as RNModal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertCircle,
  AlertTriangle,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Info,
  X,
} from 'lucide-react-native';
import { useThemeTokens } from '@/styles/darkTheme';
import BrandLogo from '@/components/BrandLogo';

const HAIR = StyleSheet.hairlineWidth;

export const cx = (...a) => a.filter(Boolean);

/* ---------- Glass tokens (derived from the existing theme tokens) ---------- */

const useGlass = () => {
  const { colors, dark } = useThemeTokens();
  return {
    colors,
    dark,
    // Surfaces
    fill: dark ? (colors.cardSurface || '#0D1017') : colors.surface,
    fillField: dark ? colors.inset : colors.surface,
    fillSoft: colors.inset,
    fillPressed: dark ? colors.hover : colors.hover,
    // Lines
    border: dark ? 'rgba(255,255,255,0.11)' : colors.line,
    // Top-edge light catch that gives the glass feel
    edge: dark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.95)',
    edgeOnColor: 'rgba(255,255,255,0.28)',
    shadow: dark ? '#000000' : '#1B1F3B',
  };
};

const glassStyles = StyleSheet.create({
  edge: { position: 'absolute', top: 0, left: 16, right: 16, height: HAIR },
});

/* ---------- Surfaces ---------- */

// Smoked glass card in dark mode, soft clay card in light mode (22px curve matching Frontend .oc-card).
export const Card = ({ style, children, ...rest }) => {
  const g = useGlass();
  return (
    <View
      style={[
        {
          borderRadius: 22,
          backgroundColor: g.fill,
          borderWidth: 1,
          borderColor: g.border,
          ...(g.dark ? { borderTopColor: g.edge } : {}),
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
};

export const Spinner = ({ size = 'small', color }) => {
  const { colors } = useThemeTokens();
  return <ActivityIndicator size={size} color={color || colors.accent} />;
};

/**
 * Three staggered bouncing dots (Fabric-safe native-driver animation).
 */
export const LoadingDots = ({ color, size = 6 }) => {
  const { colors } = useThemeTokens();
  const c = color || colors.accent;
  const d0 = useRef(new Animated.Value(0)).current;
  const d1 = useRef(new Animated.Value(0)).current;
  const d2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const bounce = (val, delay) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(val, { toValue: 0, duration: 320, easing: Easing.in(Easing.quad), useNativeDriver: true }),
          Animated.delay(Math.max(0, 480 - delay)),
        ])
      );
    const loops = [bounce(d0, 0), bounce(d1, 150), bounce(d2, 300)];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [d0, d1, d2]);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row', alignItems: 'center', gap: Math.max(4, Math.round(size * 0.7)) }}
    >
      {[d0, d1, d2].map((v, i) => (
        <Animated.View
          key={i}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: c,
            opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
            transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -3.5] }) }],
          }}
        />
      ))}
    </View>
  );
};

/**
 * Softly pulsing rectangular bar for designed loading states.
 */
export const ShimmerBar = ({ width = '100%', height = 12, radius = 8, delay = 0, style }) => {
  const { colors, dark } = useThemeTokens();
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(pulse, { toValue: 0.95, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [delay, pulse]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: dark ? 'rgba(255,255,255,0.10)' : colors.lineSoft,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
};

/**
 * Emblem loader: brand logo inside a ring with a spinning accent arc and a soft sonar halo.
 */
const EmblemLoader = ({ size = 76 }) => {
  const { colors, dark } = useThemeTokens();
  const halo = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, { toValue: 1, duration: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(halo, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    const spinLoop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true })
    );
    haloLoop.start();
    spinLoop.start();
    return () => {
      haloLoop.stop();
      spinLoop.stop();
    };
  }, [halo, spin]);

  const stroke = size >= 60 ? 3 : 2.5;
  const inner = size - stroke * 2 - 12; // logo tile
  const logo = Math.max(18, inner - 8);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      {/* Sonar halo */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.brandBg,
          opacity: halo.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.8, 0.2, 0] }),
          transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.45] }) }],
        }}
      />
      {/* Ring track */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: stroke,
          borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.line,
        }}
      />
      {/* Spinning arc */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: stroke,
          borderColor: 'transparent',
          borderTopColor: colors.accent,
          transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
        }}
      />
      {/* Logo tile */}
      <View
        style={{
          width: inner,
          height: inner,
          borderRadius: inner * 0.32,
          borderWidth: HAIR,
          borderColor: dark ? 'rgba(255,255,255,0.14)' : colors.line,
          backgroundColor: dark ? 'rgba(255,255,255,0.07)' : colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <BrandLogo size={logo} radius={Math.round(logo * 0.3)} border={false} />
      </View>
    </View>
  );
};

/**
 * Designed animated page loader: emblem, status copy, sweep line and optional preview skeletons.
 */
export const PageSpinner = ({
  label = 'Loading BitAttend',
  sub = 'Getting the latest updates ready…',
  compact = false,
  children,
}) => {
  const { colors, dark } = useThemeTokens();
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const sweepLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, { toValue: 1, duration: 1250, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    sweepLoop.start();
    return () => sweepLoop.stop();
  }, [sweep]);

  const sweepBar = (
    <View style={{ height: 3, width: '100%', backgroundColor: dark ? 'rgba(255,255,255,0.08)' : colors.inset, overflow: 'hidden' }}>
      <Animated.View
        style={{
          height: '100%',
          width: 120,
          borderRadius: 999,
          backgroundColor: colors.accent,
          transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-120, 460] }) }],
        }}
      />
    </View>
  );

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{
        width: '100%',
        maxWidth: 680,
        alignSelf: 'center',
        paddingHorizontal: compact ? 0 : 14,
        paddingVertical: compact ? 4 : 24,
        gap: 14,
      }}
    >
      <Card style={{ overflow: 'hidden' }}>
        {sweepBar}
        {compact ? (
          <View style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <EmblemLoader size={48} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: 15, fontWeight: '700', letterSpacing: -0.2, color: colors.ink }} numberOfLines={1}>
                  {label}
                </Text>
                <LoadingDots color={colors.accent} size={5} />
              </View>
              <Text style={{ fontSize: 13, lineHeight: 18, color: colors.muted }}>{sub}</Text>
            </View>
          </View>
        ) : (
          <View style={{ paddingHorizontal: 20, paddingTop: 26, paddingBottom: 24, alignItems: 'center', gap: 16 }}>
            <EmblemLoader size={76} />
            <View style={{ alignItems: 'center', gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 17, fontWeight: '700', letterSpacing: -0.3, color: colors.ink }} numberOfLines={1}>
                  {label}
                </Text>
                <LoadingDots color={colors.accent} size={5} />
              </View>
              <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.muted, textAlign: 'center', maxWidth: 300 }}>{sub}</Text>
            </View>
          </View>
        )}
      </Card>

      {children ? (
        children
      ) : !compact ? (
        <View style={{ gap: 10 }}>
          <Card style={{ padding: 16, gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <ShimmerBar width="46%" height={15} radius={8} />
              <ShimmerBar width={64} height={22} radius={999} delay={120} />
            </View>
            <ShimmerBar width="78%" height={12} delay={180} />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <ShimmerBar width="31%" height={54} radius={14} delay={80} style={{ flex: 1 }} />
              <ShimmerBar width="31%" height={54} radius={14} delay={180} style={{ flex: 1 }} />
              <ShimmerBar width="31%" height={54} radius={14} delay={280} style={{ flex: 1 }} />
            </View>
          </Card>
          <Card style={{ padding: 16, gap: 10 }}>
            <ShimmerBar width="38%" height={13} delay={100} />
            <ShimmerBar width="92%" height={42} radius={14} delay={200} />
            <ShimmerBar width="84%" height={42} radius={14} delay={300} />
          </Card>
        </View>
      ) : null}
    </View>
  );
};

/* ---------- Button ---------- */

export const Button = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  children,
  style,
  textStyle,
  onPress,
  onClick,
  ...rest
}) => {
  const g = useGlass();
  const { colors } = g;
  const isDisabled = Boolean(loading || disabled);
  const handlePress = onPress || onClick;

  const fg = { primary: '#FFFFFF', danger: '#FFFFFF', glass: colors.ink, ghost: colors.body }[variant] || '#FFFFFF';
  const base = { primary: colors.accent, danger: colors.badBtn, glass: g.dark ? colors.inset : colors.surface, ghost: 'transparent' }[variant] || colors.accent;
  const pressedBg =
    { primary: colors.accentHover || colors.accent, danger: colors.badBtn, glass: g.fillPressed, ghost: g.dark ? 'rgba(255,255,255,0.08)' : colors.inset }[variant] ||
    colors.accent;
  const border = { primary: colors.accent, danger: colors.badBtn, glass: colors.line, ghost: 'transparent' }[variant] || g.border;
  const solid = variant === 'primary' || variant === 'danger';

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          borderRadius: 12,
          borderWidth: variant === 'ghost' ? 0 : 1,
          borderColor: border,
          backgroundColor: pressed && !isDisabled ? pressedBg : base,
          minHeight: size === 'sm' ? 38 : 44,
          paddingHorizontal: size === 'sm' ? 14 : 18,
          paddingVertical: 8,
          opacity: isDisabled ? 0.5 : pressed && solid ? 0.9 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.985 : 1 }],
        },
        style,
      ]}
      {...rest}
    >
      {variant !== 'ghost' ? (
        <View
          pointerEvents="none"
          style={[glassStyles.edge, { left: 14, right: 14, backgroundColor: solid ? g.edgeOnColor : g.edge }]}
        />
      ) : null}
      {loading && <ActivityIndicator size="small" color={fg} />}
      {React.Children.map(children, (child) =>
        typeof child === 'string' || typeof child === 'number' ? (
          <Text style={[{ color: fg, fontSize: size === 'sm' ? 13.5 : 14.5, fontWeight: '600', textAlign: 'center' }, textStyle]}>
            {child}
          </Text>
        ) : (
          child
        )
      )}
    </Pressable>
  );
};

/* ---------- Bottom sheet modal ---------- */

export const Modal = ({ open, onClose, title, children, footer }) => {
  const g = useGlass();
  const { colors } = g;
  const insets = useSafeAreaInsets();

  return (
    <RNModal visible={Boolean(open)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={[StyleSheet.absoluteFillObject, { backgroundColor: colors.overlay }]}
        />
        <View
          style={{
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
            maxHeight: '90%',
            backgroundColor: g.fill,
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            borderWidth: 1,
            borderColor: g.border,
            ...(g.dark ? { borderTopColor: g.edge } : {}),
            overflow: 'hidden',
          }}
        >
          <View pointerEvents="none" style={[glassStyles.edge, { left: 28, right: 28, backgroundColor: g.edge }]} />
          <View style={{ alignSelf: 'center', marginTop: 9, width: 40, height: 5, borderRadius: 3, backgroundColor: colors.grabber }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 8 }}>
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 19, fontWeight: '700', letterSpacing: -0.4, color: colors.ink }}>
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={({ pressed }) => ({
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? g.fillPressed : g.fillSoft,
              })}
            >
              <X size={19} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18 }}>
            {children}
          </ScrollView>
          {footer ? (
            <View
              style={{
                borderTopWidth: HAIR,
                borderTopColor: colors.lineSoft,
                backgroundColor: colors.surface,
                paddingHorizontal: 18,
                paddingTop: 12,
                paddingBottom: Math.max(12, insets.bottom),
              }}
            >
              {footer}
            </View>
          ) : (
            <View style={{ height: Math.max(8, insets.bottom) }} />
          )}
        </View>
      </KeyboardAvoidingView>
    </RNModal>
  );
};

/* ---------- Date and time pickers ---------- */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT_DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const pad2 = (n) => String(n).padStart(2, '0');
const ymdStr = (y, m, d) => `${y}-${pad2(m + 1)}-${pad2(d)}`;

const NavBtn = ({ label, onPress, children }) => {
  const g = useGlass();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: pressed ? g.fillPressed : g.fillSoft,
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      {children}
    </Pressable>
  );
};

const SectionLabel = ({ children }) => {
  const { colors } = useThemeTokens();
  return (
    <Text style={{ fontSize: 11.5, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.muted, marginBottom: 8 }}>
      {children}
    </Text>
  );
};

const DatePickerModal = ({ open, value, min, max, onSelect, onClose }) => {
  const { colors } = useThemeTokens();
  const init = useMemo(() => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value || '')) {
      const [y, m] = value.split('-').map(Number);
      return { y, m: m - 1 };
    }
    const now = new Date();
    return { y: now.getFullYear(), m: now.getMonth() };
  }, [value]);

  const [view, setView] = useState(init);
  useEffect(() => {
    if (open) setView(init);
  }, [open, init]);

  const now = new Date();
  const todayIso = ymdStr(now.getFullYear(), now.getMonth(), now.getDate());
  const firstDow = (new Date(Date.UTC(view.y, view.m, 1)).getUTCDay() + 6) % 7;
  const dim = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const cells = [...Array(firstDow).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];

  const stepMonth = (delta) => {
    const d = new Date(Date.UTC(view.y, view.m + delta, 1));
    setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
  };

  return (
    <Modal open={open} onClose={onClose} title="Pick a date">
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <NavBtn label="Previous month" onPress={() => stepMonth(-1)}>
            <ChevronLeft size={18} color={colors.ink} />
          </NavBtn>
          <Text style={{ fontSize: 16, fontWeight: '700', letterSpacing: -0.2, color: colors.ink }}>{MONTHS[view.m]} {view.y}</Text>
          <NavBtn label="Next month" onPress={() => stepMonth(1)}>
            <ChevronRight size={18} color={colors.ink} />
          </NavBtn>
        </View>

        <View style={{ flexDirection: 'row' }}>
          {SHORT_DAYS.map((w, i) => (
            <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: colors.muted }}>{w}</Text>
          ))}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((d, i) => {
            if (d == null) return <View key={`b-${i}`} style={{ width: '14.285%', height: 44 }} />;
            const iso = ymdStr(view.y, view.m, d);
            const disabled = Boolean((min && iso < min) || (max && iso > max));
            const selected = iso === value;
            return (
              <View key={iso} style={{ width: '14.285%', height: 44, padding: 2 }}>
                <Pressable
                  disabled={disabled}
                  onPress={() => {
                    onSelect(iso);
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${d} ${MONTHS[view.m]} ${view.y}`}
                  accessibilityState={{ selected, disabled }}
                  style={({ pressed }) => ({
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 14,
                    borderWidth: iso === todayIso && !selected ? 1.5 : 0,
                    borderColor: colors.brandRing,
                    backgroundColor: selected ? colors.accent : pressed ? colors.inset : 'transparent',
                    opacity: disabled ? 0.3 : 1,
                  })}
                >
                  <Text style={{ fontSize: 14, fontWeight: selected ? '700' : '500', color: selected ? '#FFFFFF' : colors.ink }}>{d}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        <Button
          variant="glass"
          size="sm"
          onPress={() => {
            if ((!min || todayIso >= min) && (!max || todayIso <= max)) {
              onSelect(todayIso);
              onClose();
            } else {
              setView({ y: now.getFullYear(), m: now.getMonth() });
            }
          }}
        >
          Today
        </Button>
      </View>
    </Modal>
  );
};

const Chip = ({ on, label, width, onPress, a11y }) => {
  const g = useGlass();
  const { colors } = g;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected: on }}
      style={({ pressed }) => ({
        width,
        height: 40,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? colors.accent : pressed ? g.fillPressed : g.fillSoft,
        borderWidth: on ? 0 : HAIR,
        borderColor: g.border,
      })}
    >
      <Text style={{ fontSize: 13.5, fontWeight: '600', color: on ? '#FFFFFF' : colors.ink }}>{label}</Text>
    </Pressable>
  );
};

const TimePickerModal = ({ open, value, onSelect, onClose }) => {
  const [h, m] = useMemo(() => {
    const parts = String(value || '09:00').split(':').map(Number);
    return [Number.isFinite(parts[0]) ? parts[0] : 9, Number.isFinite(parts[1]) ? parts[1] : 0];
  }, [value]);

  const [hour, setHour] = useState(h);
  const [minute, setMinute] = useState(m);
  useEffect(() => {
    if (open) {
      setHour(h);
      setMinute(m);
    }
  }, [open, h, m]);

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pick a time"
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button variant="glass" onPress={onClose} style={{ flex: 1 }}>Cancel</Button>
          <Button
            onPress={() => {
              onSelect(`${pad2(hour)}:${pad2(minute)}`);
              onClose();
            }}
            style={{ flex: 1 }}
          >
            {`Set ${pad2(hour)}:${pad2(minute)}`}
          </Button>
        </View>
      }
    >
      <View style={{ gap: 16 }}>
        <View>
          <SectionLabel>Hour (24h)</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {hours.map((hr) => (
              <Chip key={hr} on={hour === hr} label={pad2(hr)} width="15%" a11y={`${pad2(hr)} hours`} onPress={() => setHour(hr)} />
            ))}
          </View>
        </View>
        <View>
          <SectionLabel>Minute</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {minutes.map((mn) => (
              <Chip key={mn} on={minute === mn} label={pad2(mn)} width="23%" a11y={`${pad2(mn)} minutes`} onPress={() => setMinute(mn)} />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
};

/* ---------- Field (text, textarea, password, select, date, time) ---------- */

function extractSelectOptions(children) {
  const out = [];
  React.Children.forEach(children, (child) => {
    if (Array.isArray(child)) {
      out.push(...extractSelectOptions(child));
      return;
    }
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      out.push(...extractSelectOptions(child.props?.children));
      return;
    }
    const val = child.props?.value ?? '';
    const lbl = React.Children.toArray(child.props?.children)
      .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : ''))
      .join('');
    out.push({ value: String(val), label: lbl || String(val), disabled: Boolean(child.props?.disabled) });
  });
  return out;
}

export const Field = ({
  label,
  hint,
  error,
  as = 'input',
  type = 'text',
  value,
  onChange,
  onChangeText,
  placeholder,
  disabled,
  readOnly,
  min,
  max,
  rows,
  style,
  containerStyle,
  children,
  ...props
}) => {
  const g = useGlass();
  const { colors } = g;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);

  const emit = (nextVal) => {
    if (onChangeText) onChangeText(nextVal);
    if (onChange) onChange({ target: { value: nextVal } });
  };

  const isDisabled = Boolean(disabled || readOnly);
  const borderColor = error ? colors.badLine : focused ? colors.accent : g.border;
  const borderWidth = error || focused ? 1.5 : HAIR;
  const bgColor = isDisabled ? g.fillSoft : g.fillField;

  const selectOptions = useMemo(() => (as === 'select' ? extractSelectOptions(children) : []), [as, children]);
  const selectedLabel = useMemo(() => {
    if (as !== 'select') return '';
    const match = selectOptions.find((o) => String(o.value) === String(value ?? ''));
    return match ? match.label : placeholder || 'Select...';
  }, [as, selectOptions, value, placeholder]);

  const keyboardType = type === 'number' ? 'numeric' : type === 'tel' ? 'phone-pad' : type === 'email' ? 'email-address' : 'default';
  const isTextarea = as === 'textarea';
  const isPassword = type === 'password';
  const isPicker = as === 'select' || type === 'date' || type === 'time';
  const shell = { minHeight: 48, paddingHorizontal: 14, borderRadius: 16, borderWidth, borderColor, backgroundColor: bgColor };

  return (
    <View style={[{ minWidth: 0 }, containerStyle]}>
      {label ? (
        <Text style={{ fontSize: 12.5, fontWeight: '600', letterSpacing: 0.1, color: colors.body, marginBottom: 6 }}>{label}</Text>
      ) : null}

      {isPicker ? (
        <>
          <Pressable
            disabled={isDisabled}
            onPress={() => setPickerOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={label || placeholder}
            style={({ pressed }) => [
              shell,
              {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                opacity: isDisabled ? 0.6 : 1,
                backgroundColor: pressed && !isDisabled ? g.fillSoft : bgColor,
              },
              style,
            ]}
          >
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, color: value ? colors.ink : colors.muted }}>
              {as === 'select' ? selectedLabel : value || placeholder || (type === 'date' ? 'YYYY-MM-DD' : 'HH:mm')}
            </Text>
            {type === 'date' ? <CalendarIcon size={17} color={colors.muted} /> : type === 'time' ? <Clock size={17} color={colors.muted} /> : <ChevronDown size={17} color={colors.muted} />}
          </Pressable>

          {as === 'select' && (
            <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title={label || 'Select'}>
              <View style={{ gap: 6 }}>
                {selectOptions.map((opt) => {
                  const on = String(opt.value) === String(value ?? '');
                  return (
                    <Pressable
                      key={`${opt.value}-${opt.label}`}
                      disabled={opt.disabled}
                      onPress={() => {
                        emit(opt.value);
                        setPickerOpen(false);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on, disabled: opt.disabled }}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        minHeight: 50,
                        paddingHorizontal: 14,
                        borderRadius: 16,
                        backgroundColor: on ? colors.brandBg : pressed ? g.fillPressed : g.fillSoft,
                        borderWidth: on ? HAIR : 0,
                        borderColor: colors.brandLine,
                        opacity: opt.disabled ? 0.45 : 1,
                      })}
                    >
                      <Text style={{ fontSize: 15, fontWeight: on ? '700' : '500', color: on ? colors.brandFg : colors.ink }}>{opt.label}</Text>
                      {on && <Check size={17} color={colors.accent} />}
                    </Pressable>
                  );
                })}
              </View>
            </Modal>
          )}

          {type === 'date' && <DatePickerModal open={pickerOpen} value={value} min={min} max={max} onSelect={emit} onClose={() => setPickerOpen(false)} />}
          {type === 'time' && <TimePickerModal open={pickerOpen} value={value} onSelect={emit} onClose={() => setPickerOpen(false)} />}
        </>
      ) : (
        <View>
          <TextInput
            value={value == null ? '' : String(value)}
            onChangeText={emit}
            onFocus={(e) => {
              setFocused(true);
              props.onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              props.onBlur?.(e);
            }}
            placeholder={placeholder}
            placeholderTextColor={colors.faint}
            editable={!isDisabled}
            multiline={isTextarea}
            numberOfLines={isTextarea ? rows || 3 : 1}
            secureTextEntry={isPassword && !reveal}
            keyboardType={keyboardType}
            autoCapitalize={props.autoCapitalize || (type === 'email' || isPassword ? 'none' : 'sentences')}
            autoCorrect={props.autoCorrect}
            maxLength={props.maxLength}
            autoFocus={props.autoFocus}
            returnKeyType={props.returnKeyType}
            onSubmitEditing={props.onSubmitEditing}
            testID={props.testID}
            accessibilityLabel={props.accessibilityLabel || label}
            textAlignVertical={isTextarea ? 'top' : 'center'}
            style={[
              shell,
              {
                minHeight: isTextarea ? (rows ? rows * 24 + 24 : 96) : 48,
                paddingVertical: isTextarea ? 12 : 10,
                paddingRight: isPassword ? 48 : 14,
                color: colors.ink,
                fontSize: 15,
                opacity: isDisabled ? 0.6 : 1,
              },
              style,
            ]}
          />
          {isPassword ? (
            <Pressable
              onPress={() => setReveal((v) => !v)}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={reveal ? 'Hide password' : 'Show password'}
              style={{ position: 'absolute', right: 4, top: 4, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
            >
              {reveal ? <EyeOff size={18} color={colors.muted} /> : <Eye size={18} color={colors.muted} />}
            </Pressable>
          ) : null}
        </View>
      )}

      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ fontSize: 12.5, color: colors.badFg, marginTop: 4 }}>{error}</Text>
      ) : hint ? (
        <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 4 }}>{hint}</Text>
      ) : null}
    </View>
  );
};

/* ---------- Feedback ---------- */

export const Alert = ({ type = 'info', children, style }) => {
  const { colors } = useThemeTokens();
  if (!children) return null;

  const map = {
    error: { bg: colors.badBg, bd: colors.badLine, fg: colors.badInk || colors.badFg, icon: colors.badIcon, Icon: AlertCircle },
    success: { bg: colors.okBg, bd: colors.okLine, fg: colors.okInk || colors.okFg, icon: colors.okIcon, Icon: CheckCircle2 },
    warning: { bg: colors.warnBg, bd: colors.warnLine, fg: colors.warnInk || colors.warnFg, icon: colors.warnIcon, Icon: AlertTriangle },
    info: { bg: colors.brandBg, bd: colors.brandLine, fg: colors.brandFg, icon: colors.brandFg, Icon: Info },
  };
  const s = map[type] || map.info;

  return (
    <View
      accessibilityRole="alert"
      style={[
        { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 16, borderWidth: HAIR, borderColor: s.bd, backgroundColor: s.bg, padding: 13 },
        style,
      ]}
    >
      <s.Icon size={17} color={s.icon} style={{ marginTop: 1.5 }} />
      <View style={{ flex: 1 }}>
        {typeof children === 'string' ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: s.fg }}>{children}</Text> : children}
      </View>
    </View>
  );
};

export const Warnings = ({ data }) => {
  const { colors } = useThemeTokens();
  const list = Array.isArray(data?.warnings) ? data.warnings : [];
  if (!list.length) return null;
  return (
    <Alert type="warning">
      <View style={{ gap: 4 }}>
        {list.map((w, i) => (
          <Text key={i} style={{ fontSize: 13.5, lineHeight: 19, color: colors.warnInk || colors.warnFg }}>
            {typeof w === 'string' ? w : w.message || JSON.stringify(w)}
          </Text>
        ))}
      </View>
    </Alert>
  );
};

export const Badge = ({ tone = 'neutral', children, style }) => {
  const { colors } = useThemeTokens();
  const tones = {
    neutral: { bg: colors.inset, fg: colors.body, bd: colors.line },
    brand: { bg: colors.brandBg, fg: colors.brandFg, bd: colors.brandLine },
    green: { bg: colors.okBg, fg: colors.okFg, bd: colors.okLine },
    amber: { bg: colors.warnBg, fg: colors.warnFg, bd: colors.warnLine },
    red: { bg: colors.badBg, fg: colors.badFg, bd: colors.badLine },
    info: { bg: colors.infoBg, fg: colors.infoFg, bd: colors.infoLine },
    violet: { bg: colors.violetBg, fg: colors.violetFg, bd: colors.violetLine },
  };
  const t = tones[tone] || tones.neutral;

  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-start',
          gap: 4,
          height: 22,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: t.bd,
          backgroundColor: t.bg,
          paddingHorizontal: 9,
        },
        style,
      ]}
    >
      {React.Children.map(children, (c) =>
        typeof c === 'string' || typeof c === 'number' ? (
          <Text style={{ fontSize: 11.5, fontWeight: '600', letterSpacing: 0.1, color: t.fg }}>{c}</Text>
        ) : (
          c
        )
      )}
    </View>
  );
};

/* ---------- Page chrome ---------- */

export const PageHeader = ({ title, subtitle, status, action }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginBottom: 18 }}>
      <View style={{ flex: 1, minWidth: 180 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Text accessibilityRole="header" style={{ fontSize: 27, fontWeight: '800', letterSpacing: -0.7, color: colors.ink }}>{title}</Text>
          {status}
        </View>
        {subtitle ? <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 4 }}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
};

export const EmptyState = ({ icon: Icon, title, text, action }) => {
  const { colors } = useThemeTokens();
  return (
    <Card style={{ padding: 26, alignItems: 'center' }}>
      {Icon && (
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 18,
            borderWidth: HAIR,
            borderColor: colors.brandLine,
            backgroundColor: colors.brandBg,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 14,
          }}
        >
          <Icon size={23} color={colors.accentSoft} />
        </View>
      )}
      <Text style={{ fontSize: 16.5, fontWeight: '700', letterSpacing: -0.2, color: colors.ink, textAlign: 'center' }}>{title}</Text>
      {text ? <Text style={{ fontSize: 13.5, lineHeight: 20, color: colors.muted, marginTop: 4, textAlign: 'center' }}>{text}</Text> : null}
      {action ? <View style={{ marginTop: 16 }}>{action}</View> : null}
    </Card>
  );
};

export const fmtDate = (d) => {
  if (!d) return '-';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '-';
  try {
    return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  } catch {
    return String(d).slice(0, 10);
  }
};

export const ProgressBar = ({ value = 0, target }) => {
  const { colors } = useThemeTokens();
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const ok = target == null || v >= Number(target);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v) }}
      style={{ height: 8, borderRadius: 999, backgroundColor: colors.track, justifyContent: 'center' }}
    >
      <View style={{ height: '100%', width: `${v}%`, borderRadius: 999, backgroundColor: ok ? colors.okSolid : colors.warnSolid }} />
      {target != null && (
        <View
          style={{ position: 'absolute', top: -3, bottom: -3, left: `${Math.min(100, Number(target))}%`, width: 2, borderRadius: 1, backgroundColor: colors.tickStrong }}
        />
      )}
    </View>
  );
};

/* ---------- Summary ---------- */

const isPrim = (v) => ['string', 'number', 'boolean'].includes(typeof v);
const prettyKey = (k) => k.replace(/([A-Z])/g, ' $1').replace(/[_.]/g, ' ').replace(/^./, (c) => c.toUpperCase());
const showVal = (v) => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v));
const itemLabel = (it) => it?.name || it?.title || it?.label || it?.subjectName || it?.code;
const MAX_CHIPS = 12;

export const Summary = ({ data }) => {
  const g = useGlass();
  const { colors } = g;
  if (!data || typeof data !== 'object') return null;
  const rows = [];
  Object.entries(data).forEach(([k, v]) => {
    if (k.startsWith('_') || k === '__v' || k === 'warnings') return;
    if (isPrim(v)) rows.push({ k: prettyKey(k), v: showVal(v) });
    else if (Array.isArray(v)) {
      const labels = v.map(itemLabel).filter(Boolean);
      rows.push({ k: prettyKey(k), v: `${v.length}`, chips: labels.slice(0, MAX_CHIPS), more: Math.max(0, labels.length - MAX_CHIPS) });
    } else if (v && typeof v === 'object') {
      Object.entries(v).forEach(([ck, cv]) => {
        if (isPrim(cv) && !ck.startsWith('_')) rows.push({ k: `${prettyKey(k)} - ${prettyKey(ck)}`, v: showVal(cv) });
      });
    }
  });
  if (!rows.length) return null;

  return (
    <View style={{ gap: 8 }}>
      {rows.map((r, i) => (
        <View
          key={i}
          style={{
            borderRadius: 16,
            backgroundColor: g.fillSoft,
            borderWidth: HAIR,
            borderColor: g.border,
            paddingHorizontal: 14,
            paddingVertical: 10,
          }}
        >
          <Text style={{ fontSize: 12, color: colors.muted }}>{r.k}</Text>
          <Text style={{ fontSize: 14.5, fontWeight: '600', color: colors.ink, marginTop: 2 }}>{r.v}</Text>
          {r.chips?.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
              {r.chips.map((c, i2) => (
                <Badge key={i2}>{c}</Badge>
              ))}
              {r.more > 0 && <Badge tone="brand">{`+${r.more} more`}</Badge>}
            </View>
          )}
        </View>
      ))}
    </View>
  );
};

/* ---------- Controls ---------- */

export const Checkbox = ({ checked, onChange, label, disabled, compact = false }) => {
  const g = useGlass();
  const { colors } = g;
  return (
    <Pressable
      disabled={disabled}
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: Boolean(checked), disabled: Boolean(disabled) }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: compact ? 6 : 12,
        minHeight: compact ? 28 : 40,
        paddingHorizontal: compact ? 8 : 4,
        borderRadius: compact ? 999 : 12,
        ...(compact
          ? {
              borderWidth: HAIR,
              borderColor: checked ? colors.accent : g.border,
              backgroundColor: pressed ? g.fillSoft : checked ? colors.brandBg : g.fillField,
              flexShrink: 0,
            }
          : {
              backgroundColor: pressed ? g.fillSoft : 'transparent',
            }),
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <View
        style={{
          width: compact ? 15 : 22,
          height: compact ? 15 : 22,
          borderRadius: compact ? 4.5 : 7,
          borderWidth: 1.5,
          borderColor: checked ? colors.accent : colors.lineStrong,
          backgroundColor: checked ? colors.accent : g.fillField,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked && <Check size={compact ? 10 : 14} color="#FFFFFF" strokeWidth={3} />}
      </View>
      {label ? (
        <Text
          style={{
            ...(compact ? { flexShrink: 0, fontSize: 12, fontWeight: '600' } : { flex: 1, fontSize: 14 }),
            color: colors.ink,
          }}
        >
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
};

export const RangeSlider = ({ min = 0, max = 10, step = 1, value = 0, onChange, disabled }) => {
  const { colors, dark } = useThemeTokens();
  const trackWidth = useRef(0);
  const clamped = Math.max(min, Math.min(max, value));
  const ratio = max > min ? (clamped - min) / (max - min) : 0;

  // Latest props live in a ref so the PanResponder (created once) never calls a stale onChange.
  const latest = useRef({});
  latest.current = { min, max, step, onChange, disabled };

  const updateFromX = (x) => {
    const p = latest.current;
    if (p.disabled || trackWidth.current <= 0 || p.max <= p.min) return;
    const r = Math.max(0, Math.min(1, x / trackWidth.current));
    const raw = p.min + r * (p.max - p.min);
    const snapped = Math.round((raw - p.min) / p.step) * p.step + p.min;
    p.onChange(Math.max(p.min, Math.min(p.max, snapped)));
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.current.disabled,
      onMoveShouldSetPanResponder: () => !latest.current.disabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => updateFromX(evt.nativeEvent.locationX),
      onPanResponderMove: (evt) => updateFromX(evt.nativeEvent.locationX),
    })
  ).current;

  const nudge = (dir) => onChange(Math.max(min, Math.min(max, clamped + dir * step)));

  return (
    <View
      onLayout={(e) => {
        trackWidth.current = e.nativeEvent.layout.width;
      }}
      {...pan.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityValue={{ min, max, now: clamped }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (disabled) return;
        nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1);
      }}
      style={{ height: 40, justifyContent: 'center', opacity: disabled ? 0.45 : 1 }}
    >
      <View style={{ height: 8, borderRadius: 999, backgroundColor: colors.track }}>
        <View style={{ height: '100%', width: `${ratio * 100}%`, borderRadius: 999, backgroundColor: colors.accent }} />
      </View>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: `${ratio * 100}%`,
          marginLeft: -13,
          width: 26,
          height: 26,
          borderRadius: 13,
          backgroundColor: colors.surface,
          borderWidth: 2.5,
          borderColor: colors.accent,
          shadowColor: dark ? '#000000' : '#1B1F33',
          shadowOpacity: 0.2,
          shadowRadius: 4,
          shadowOffset: { width: 0, height: 2 },
          elevation: 3,
        }}
      />
    </View>
  );
};