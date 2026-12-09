import React from 'react';
import { Text, View } from 'react-native';
import { Card as UiCard } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

export const ROUTES = {
  dashboard: '/dashboard',
  attendance: '/attendance',
  calendar: '/calendar',
  official: '/official',
  setup: '/onboarding/setup',
  crStudio: '/cr-studio',
  crRequest: '/cr-studio',
  register: '/register',
  login: '/login',
};

export const Card = ({ style, ...p }) => <UiCard style={[{ borderRadius: 16 }, style]} {...p} />;
export const Glass = ({ style, ...p }) => <UiCard style={[{ borderRadius: 16 }, style]} {...p} />;

export const Title = ({ children, right }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
      <Text style={{ fontSize: 16.5, fontWeight: '600', letterSpacing: -0.2, color: colors.ink }}>{children}</Text>
      {right}
    </View>
  );
};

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
