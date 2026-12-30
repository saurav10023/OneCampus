import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUp, ExternalLink } from 'lucide-react-native';
import { Link } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { RADII, useThemeTokens } from '@/styles/darkTheme';
import { GlassCard } from '@/components/Glass';
import { useScroll } from '@/ScrollToTop';
import BrandLogo from '@/components/BrandLogo';

const PORTFOLIO_URL = 'https://portfolio-five-orpin-qp04v1u332.vercel.app/';

const LINKS = [
  { to: '/dashboard', label: 'Today', auth: true },
  { to: '/timetable', label: 'Timetable', auth: true },
  { to: '/attendance', label: 'Attendance', auth: true },
  { to: '/cr-studio', label: 'CR Studio', auth: true, bitOnly: true },
  { to: '/register', label: 'Get started', guest: true },
  { to: '/login', label: 'Log in', guest: true },
  { to: '/support', label: 'Support' },
  { to: '/privacy', label: 'Privacy' },
];

const Footer = () => {
  const { user, loading } = useAuth();
  const { colors, dark } = useThemeTokens();
  const { scrollToTop } = useScroll();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const links = LINKS.filter(
    (l) =>
      (l.auth ? user : l.guest ? !user && !loading : true) &&
      (!l.bitOnly || user?.campusMode !== 'general')
  );
  const columns = width >= 600 ? links.length : links.length % 3 === 0 && width >= 340 ? 3 : 2;
  const accent = colors.accentSoft || colors.accentInk || colors.accent;
  const line = dark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.10)';
  const surface = (pressed) => ({
    borderColor: line,
    backgroundColor: dark
      ? `rgba(255,255,255,${pressed ? 0.14 : 0.06})`
      : pressed ? '#E8ECF3' : '#FFFFFF',
  });

  return (
    <View
      style={[
        styles.wrap,
        {
          paddingBottom: Math.max(16, insets.bottom + 8),
          paddingLeft: 12 + insets.left,
          paddingRight: 12 + insets.right,
        },
      ]}
    >
      <GlassCard radius={RADII.container} style={styles.card}>
        <View style={styles.links}>
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              style={[styles.link, surface(false), { flexBasis: `${Math.floor(100 / columns) - 3}%` }]}
            >
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.linkText, { color: colors.body }]}>
                {l.label}
              </Text>
            </Link>
          ))}
        </View>

        <View style={[styles.bottom, { borderTopColor: line }]}>
          <Link to="/" style={styles.brand}>
            <BrandLogo size={26} />
            <Text maxFontSizeMultiplier={1.2} style={[styles.small, { color: colors.muted }]}>
              © {new Date().getFullYear()} BitAttend
            </Text>
          </Link>

          <View style={styles.actions}>
            {PORTFOLIO_URL ? (
              <Pressable
                onPress={() => Linking.openURL(PORTFOLIO_URL)}
                accessibilityRole="link"
                accessibilityLabel="Open developer portfolio"
                hitSlop={4}
                style={({ pressed }) => [styles.button, styles.pill, surface(pressed)]}
              >
                <Text maxFontSizeMultiplier={1.2} style={[styles.linkText, { color: accent }]}>Developer</Text>
                <ExternalLink size={16} color={accent} />
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => scrollToTop(true)}
              accessibilityRole="button"
              accessibilityLabel="Back to top"
              hitSlop={4}
              style={({ pressed }) => [styles.button, styles.top, surface(pressed)]}
            >
              <ArrowUp size={20} color={colors.body} />
            </Pressable>
          </View>
        </View>
      </GlassCard>
    </View>
  );
};

const row = { flexDirection: 'row', alignItems: 'center' };
const center = { alignItems: 'center', justifyContent: 'center' };

const styles = StyleSheet.create({
  wrap: { marginTop: 20, width: '100%', maxWidth: 760, alignSelf: 'center' },
  card: { padding: 14, gap: 14 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  link: { ...center, flexGrow: 1, minHeight: 42, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1 },
  linkText: { fontSize: 13.5, fontWeight: '600' },
  bottom: {
    ...row, flexWrap: 'wrap', justifyContent: 'space-between', gap: 10,
    paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth,
  },
  brand: { ...row, gap: 8 },
  small: { fontSize: 12.5, fontWeight: '500' },
  actions: { ...row, gap: 8, marginLeft: 'auto' },
  button: { height: 40, borderRadius: 20, borderWidth: 1 },
  pill: { ...row, gap: 6, paddingHorizontal: 14 },
  top: { ...center, width: 40 },
});

export default Footer;