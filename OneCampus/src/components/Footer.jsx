import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUp, GraduationCap, LifeBuoy } from 'lucide-react-native';
import { Link } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';
import { useScroll } from '@/ScrollToTop';

const LINKS = [
  { to: '/dashboard', label: 'Today', auth: true },
  { to: '/timetable', label: 'Timetable', auth: true },
  { to: '/attendance', label: 'Attendance', auth: true },
  { to: '/cr-studio', label: 'CR Studio', auth: true },
  { to: '/register', label: 'Get started', guest: true },
  { to: '/login', label: 'Log in', guest: true },
  { to: '/support', label: 'Help & support' },
];

const Footer = () => {
  const { user, loading } = useAuth();
  const { colors } = useThemeTokens();
  const { scrollToTop } = useScroll();
  const insets = useSafeAreaInsets();

  const links = LINKS.filter((l) => (l.auth ? user : l.guest ? !user && !loading : true));

  return (
    <View style={{ marginTop: 40, paddingHorizontal: 12, paddingBottom: Math.max(16, insets.bottom + 8) }}>
      <View
        style={{
          borderRadius: 20,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.line,
          backgroundColor: colors.surface,
          padding: 18,
          gap: 16,
        }}
      >
        {/* Brand + back to top */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link to="/" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <GraduationCap size={16} color="#FFFFFF" strokeWidth={2.2} />
            </View>
            <Text style={{ fontSize: 16, fontWeight: '700', letterSpacing: -0.3, color: colors.ink }}>OneCampus</Text>
          </Link>

          <Pressable
            onPress={() => scrollToTop(true)}
            accessibilityRole="button"
            accessibilityLabel="Back to top"
            hitSlop={6}
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? colors.line : colors.inset,
            })}
          >
            <ArrowUp size={16} color={colors.ink} />
          </Pressable>
        </View>

        <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.muted }}>
          Timetables, attendance and calendars for your class, in one place.
        </Text>

        {/* Link chips */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {links.map((l) => {
            const support = l.to === '/support';
            return (
              <Link
                key={l.to}
                to={l.to}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  height: 34,
                  paddingHorizontal: 12,
                  borderRadius: 17,
                  backgroundColor: support ? colors.brandBg : colors.inset,
                }}
              >
                {support && <LifeBuoy size={14} color={colors.brandFg} />}
                <Text style={{ fontSize: 13, fontWeight: '600', color: support ? colors.brandFg : colors.body }}>
                  {l.label}
                </Text>
              </Link>
            );
          })}
        </View>

        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.line }} />

        <Text style={{ fontSize: 12, color: colors.muted }}>
          © {new Date().getFullYear()} OneCampus · Built for students, by students
        </Text>
      </View>
    </View>
  );
};

export default Footer;