import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUp } from 'lucide-react-native';
import { Link } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';
import { GlassDivider, glassTokens } from '@/components/Glass';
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
  const { colors, dark } = useThemeTokens();
  const g = glassTokens(dark);
  const { scrollToTop } = useScroll();
  const insets = useSafeAreaInsets();

  const links = LINKS.filter((l) => (l.auth ? user : l.guest ? !user && !loading : true));

  return (
    <View style={[styles.footer, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
      {/* Fading hairline replaces the solid top border (DESIGN.md: no hard lines). */}
      <GlassDivider dark={dark} absolute style={styles.divider} />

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
          accessibilityState={{ selected: false }}
          hitSlop={8}
          style={({ pressed }) => [
            styles.top,
            {
              // Round glass button: low fill + per-side lit edge. No separate rim strip.
              backgroundColor: pressed ? g.fillPress : g.fill,
              borderTopColor: g.edgeTop,
              borderLeftColor: g.edgeSide,
              borderRightColor: g.edgeSide,
              borderBottomColor: g.edgeBottom,
            },
            pressed && { transform: [{ scale: 0.94 }] },
          ]}
        >
          <ArrowUp size={14} color={colors.muted} strokeWidth={2} />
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
  },
  divider: { top: 0, bottom: undefined, left: 0, right: 0 },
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