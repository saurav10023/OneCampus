import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUp } from 'lucide-react-native';
import { Link } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';
import { useScroll } from '@/ScrollToTop';
import BrandLogo from '@/components/BrandLogo';

const LINKS = [
  { to: '/dashboard', label: 'Today', auth: true },
  { to: '/timetable', label: 'Timetable', auth: true },
  { to: '/attendance', label: 'Attendance', auth: true },
  { to: '/cr-studio', label: 'CR Studio', auth: true },
  { to: '/register', label: 'Get started', guest: true },
  { to: '/login', label: 'Log in', guest: true },
  { to: '/support', label: 'Support' },
];

const Footer = () => {
  const { user, loading } = useAuth();
  const { colors } = useThemeTokens();
  const { scrollToTop } = useScroll();
  const insets = useSafeAreaInsets();

  const links = LINKS.filter((l) => (l.auth ? user : l.guest ? !user && !loading : true));

  return (
    <View
      style={[
        styles.footer,
        { borderTopColor: colors.line, paddingBottom: Math.max(16, insets.bottom + 8) },
      ]}
    >
      <View style={styles.links}>
        {links.map((l) => (
          <Link key={l.to} to={l.to} style={styles.link}>
            <Text style={[styles.linkText, { color: colors.body }]}>{l.label}</Text>
          </Link>
        ))}
      </View>

      <View style={styles.bottom}>
        <Link to="/" style={styles.brand}>
          <BrandLogo size={20} />
          <Text style={[styles.copy, { color: colors.muted }]}>
            © {new Date().getFullYear()} BitAttend
          </Text>
        </Link>

        <Pressable
          onPress={() => scrollToTop(true)}
          accessibilityRole="button"
          accessibilityLabel="Back to top"
          hitSlop={8}
          style={({ pressed }) => [
            styles.top,
            { borderColor: colors.line, backgroundColor: pressed ? colors.inset : 'transparent' },
          ]}
        >
          <ArrowUp size={14} color={colors.muted} />
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  footer: {
    marginTop: 32,
    marginHorizontal: 16,
    paddingTop: 8,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 },
  link: { paddingVertical: 9 },
  linkText: { fontSize: 13, fontWeight: '600' },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  copy: { fontSize: 12 },
  top: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default Footer;