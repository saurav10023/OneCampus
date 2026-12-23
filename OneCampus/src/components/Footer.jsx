import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUp, ExternalLink } from 'lucide-react-native';
import { Link } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { RADII, useThemeTokens } from '@/styles/darkTheme';
import { GlassCard, glassTokens } from '@/components/Glass';
import { useScroll } from '@/ScrollToTop';
import BrandLogo from '@/components/BrandLogo';

const PORTFOLIO_URL = 'https://portfolio-five-orpin-qp04v1u332.vercel.app/'

const LINKS = [
  { to: '/dashboard', label: 'Today', auth: true },
  { to: '/timetable', label: 'Timetable', auth: true },
  { to: '/attendance', label: 'Attendance', auth: true },
  { to: '/cr-studio', label: 'CR Studio', auth: true },
  { to: '/register', label: 'Get started', guest: true },
  { to: '/login', label: 'Log in', guest: true },
  { to: '/support', label: 'Support' },
  { to: '/privacy', label: 'Privacy' },
];

const Footer = () => {
  const { user, loading } = useAuth();
  const { colors, dark } = useThemeTokens();
  const g = glassTokens(dark);
  const { scrollToTop } = useScroll();
  const insets = useSafeAreaInsets();
  const links = LINKS.filter((l) => (l.auth ? user : l.guest ? !user && !loading : true));
  const dividerColor = dark ? 'rgba(255,255,255,0.08)' : colors.lineSoft;
  const accentColor = colors.accentSoft || colors.accentInk || colors.accent;

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
      <GlassCard radius={RADII.container} style={styles.card}>
        <View style={styles.links}>
          {links.map((l) => (
            <Link key={l.to} to={l.to} style={styles.link}>
              <Text style={[styles.linkText, { color: colors.body }]}>{l.label}</Text>
            </Link>
          ))}
        </View>

        <View style={[styles.bottom, { borderTopColor: dividerColor }]}>
          <Link to="/" style={styles.inline}>
            <BrandLogo size={20} />
            <Text style={[styles.small, { color: colors.muted }]}>© {new Date().getFullYear()} BitAttend</Text>
          </Link>

          <View style={styles.actions}>
            {PORTFOLIO_URL ? (
              <Pressable
                onPress={() => Linking.openURL(PORTFOLIO_URL)}
                accessibilityRole="link"
                accessibilityLabel="Open developer portfolio"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.portfolioPill,
                  {
                    backgroundColor: dark ? (pressed ? colors.hover : colors.inset) : pressed ? colors.inset : colors.surfaceSoft,
                    borderColor: dark ? g.edgeSide : colors.line,
                  },
                ]}
              >
                <Text style={[styles.linkText, { color: accentColor }]}>Developer</Text>
                <ExternalLink size={13} color={accentColor} />
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => scrollToTop(true)}
              accessibilityRole="button"
              accessibilityLabel="Back to top"
              hitSlop={8}
              style={({ pressed }) => [
                styles.top,
                {
                  backgroundColor: dark ? (pressed ? colors.hover : colors.inset) : pressed ? colors.inset : colors.surface,
                  borderTopColor: g.edgeTop,
                  borderLeftColor: g.edgeSide,
                  borderRightColor: g.edgeSide,
                  borderBottomColor: g.edgeBottom,
                },
              ]}
            >
              <ArrowUp size={14} color={colors.body} />
            </Pressable>
          </View>
        </View>
      </GlassCard>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { marginTop: 20, marginHorizontal: 12 },
  card: { padding: 14, gap: 10 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2 },
  link: { paddingVertical: 6 },
  linkText: { fontSize: 13, fontWeight: '600' },
  bottom: {
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 'auto' },
  portfolioPill: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  small: { fontSize: 12 },
  top: { width: 32, height: 32, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

export default Footer;