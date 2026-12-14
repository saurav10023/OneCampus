import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Card as UiCard } from '@/components/Ui';
import { Link } from '@/lib/router';
import { useThemeTokens } from '@/styles/darkTheme';

export const ROUTES = {
  home: '/',
  dashboard: '/dashboard',
  attendance: '/attendance',
  timetable: '/timetable',
  calendar: '/calendar',
  official: '/official',
  setup: '/onboarding/setup',
  crStudio: '/cr-studio',
  crRequest: '/cr-studio',
  register: '/register',
  login: '/login',
};

/* ---------- surfaces ---------- */

export const Card = ({ style, ...p }) => <UiCard style={[{ borderRadius: 22 }, style]} {...p} />;
export const Glass = Card;

export const Title = ({ children, sub, right }) => {
  const { colors } = useThemeTokens();
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        columnGap: 10,
        rowGap: 6,
        marginBottom: 10,
      }}
    >
      <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 140 }}>
        {typeof children === 'string' || typeof children === 'number' ? (
          <Text style={{ fontSize: 16.5, fontWeight: '700', letterSpacing: -0.2, color: colors.ink }}>{children}</Text>
        ) : (
          children
        )}
        {sub ? <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }}>{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
};

export const Eyebrow = ({ children }) => {
  const { colors } = useThemeTokens();
  return (
    <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.accentInk || colors.accentSoft }}>
      {children}
    </Text>
  );
};

/* ---------- small controls ---------- */

export const Pill = ({ icon: Icon, iconColor, dot, bg, fg, borderColor, children, style }) => {
  const { colors } = useThemeTokens();
  const color = fg || colors.ink;
  return (
    <View
      style={[
        {
          alignSelf: 'flex-start',
          maxWidth: '100%',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          minHeight: 28,
          paddingVertical: 4,
          paddingHorizontal: 10,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: borderColor || colors.lineSoft,
          backgroundColor: bg || colors.inset,
        },
        style,
      ]}
    >
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} /> : null}
      {Icon ? <Icon size={13} color={iconColor || color} /> : null}
      <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 12.5, fontWeight: '600', color }}>{children}</Text>
    </View>
  );
};

export const IconButton = ({ onPress, label, disabled, children, size = 36, style }) => {
  const { colors } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: colors.line,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? colors.hover : colors.inset,
          opacity: disabled ? 0.4 : 1,
        },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
};

export const SeeAll = ({ to, children }) => {
  const { colors } = useThemeTokens();
  const fg = colors.accentSoft || colors.accentInk;
  return (
    <Link to={to} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      <Text style={{ fontSize: 12.5, fontWeight: '600', color: fg }}>{children}</Text>
      <ChevronRight size={14} color={fg} />
    </Link>
  );
};

export const CtaLink = ({ to, primary, onPress, icon: Icon, children, style }) => {
  const { colors } = useThemeTokens();
  const fg = primary ? '#FFFFFF' : colors.ink;
  return (
    <Link
      to={to}
      onPress={onPress}
      style={[
        {
          minHeight: 44,
          paddingHorizontal: 20,
          borderRadius: 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor: primary ? colors.accent : colors.inset,
          borderWidth: 1,
          borderColor: primary ? colors.accent : colors.line,
        },
        style,
      ]}
    >
      <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, fontWeight: '600', color: fg }}>{children}</Text>
      {Icon ? <Icon size={16} color={fg} /> : null}
    </Link>
  );
};

/* ---------- data display ---------- */

export const StatRow = ({ items }) => {
  const { colors } = useThemeTokens();
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.lineSoft,
        backgroundColor: colors.inset,
        paddingVertical: 12,
        rowGap: 10,
      }}
    >
      {items.map((it, i) => (
        <View
          key={it.k}
          style={{
            flex: 1,
            minWidth: 92,
            alignItems: 'center',
            paddingHorizontal: 8,
            borderLeftWidth: i ? StyleSheet.hairlineWidth : 0,
            borderLeftColor: colors.line,
          }}
        >
          <Text numberOfLines={1} style={{ fontSize: 20, fontWeight: '700', letterSpacing: -0.3, color: it.color || colors.ink }}>{it.v}</Text>
          <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: colors.body, marginTop: 3 }}>{it.k}</Text>
          {it.s ? (
            <Text numberOfLines={1} style={{ fontSize: 11.5, color: colors.muted, marginTop: 1 }}>
              {it.s}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
};

export const Meter = ({ value, color, marker, height = 6 }) => {
  const { colors } = useThemeTokens();
  const w = Math.max(0, Math.min(100, value ?? 0));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: colors.track }}>
      <View style={{ height: '100%', width: `${w}%`, borderRadius: height / 2, backgroundColor: color }} />
      {marker != null && (
        <View style={{ position: 'absolute', top: -2, bottom: -2, left: `${marker}%`, width: 2, backgroundColor: colors.tick }} />
      )}
    </View>
  );
};

/* ---------- helpers ---------- */

export const pad = (n) => String(n).padStart(2, '0');
export const local = (s) => new Date(`${String(s).slice(0, 10)}T00:00:00`);
export const toIso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LONG_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const fmtLong = (s) => {
  const d = local(s);
  if (Number.isNaN(d.getTime())) return String(s || '');
  return `${LONG_DAYS[d.getDay()]}, ${d.getDate()} ${LONG_MONTHS[d.getMonth()]}`;
};

export const fmtShort = (s) => {
  const d = local(s);
  if (Number.isNaN(d.getTime())) return String(s || '');
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
};

export const dayName = (d, f = 'short') => {
  const dt = local(d);
  if (Number.isNaN(dt.getTime())) return '';
  return f === 'long' ? LONG_DAYS[dt.getDay()] : SHORT_DAYS[dt.getDay()];
};

export const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export const mins = (t) => {
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + m;
};

export const tone = { holiday: 'red', exam: 'brand', quiz: 'brand', event: 'green' };

export const MAX_OFF = 60;
export const LOOKAHEAD = 14;