import React from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUp, ArrowUpRight, GraduationCap, MessageCircle } from 'lucide-react-native';
import { Link } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';
import { useScroll } from '@/ScrollToTop';

const WHATSAPP_NUMBER = '919801733223';
const WHATSAPP_DISPLAY = '+91 98017 33223';
const waLink = (text) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { to: '/', label: 'Home' },
      { to: '/dashboard', label: 'Today', auth: true },
      { to: '/timetable', label: 'Timetable', auth: true },
      { to: '/attendance', label: 'Attendance', auth: true },
      { to: '/setups', label: 'Setups', auth: true },
      { to: '/register', label: 'Get started', guest: true },
    ],
  },
  {
    title: 'For class reps',
    links: [
      { to: '/cr-studio', label: 'CR Studio', auth: true },
      { to: '/cr-studio', label: 'Request CR role', auth: true },
      { to: '/login', label: 'Log in to publish', guest: true },
    ],
  },
  {
    title: 'Account',
    links: [
      { to: '/profile', label: 'Your profile', auth: true },
      { to: '/login', label: 'Log in', guest: true },
      { to: '/register', label: 'Create account', guest: true },
    ],
  },
];

const supportLinks = [
  { href: waLink('Hi OneCampus, I need some help.'), label: 'Chat on WhatsApp', external: true },
  {
    href: waLink('Hi OneCampus, I want to report a problem.\n\nWhat happened:\nPage / screen:\nDevice:'),
    label: 'Report a problem',
    external: true,
  },
];

const Footer = () => {
  const { user, loading } = useAuth();
  const { colors } = useThemeTokens();
  const { scrollToTop } = useScroll();
  const insets = useSafeAreaInsets();

  const columns = COLUMNS.map((c) => ({
    ...c,
    links: c.links.filter((l) => (l.auth ? user : l.guest ? !user && !loading : true)),
  })).filter((c) => c.links.length > 0);

  const year = new Date().getFullYear();

  return (
    <View style={{ marginTop: 48, paddingHorizontal: 12, paddingBottom: Math.max(16, insets.bottom + 12) }}>
      <View
        style={{
          borderRadius: 20,
          borderWidth: 1,
          borderColor: colors.line,
          backgroundColor: colors.surface,
          paddingHorizontal: 20,
          paddingTop: 26,
          paddingBottom: 20,
        }}
      >
        <View style={{ gap: 28 }}>
          <View>
            <Link to="/" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                <GraduationCap size={20} color="#FFFFFF" strokeWidth={2.2} />
              </View>
              <Text style={{ fontSize: 20, fontWeight: '700', letterSpacing: -0.3, color: colors.ink }}>OneCampus</Text>
            </Link>

            <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 14 }}>
              Timetables, attendance and academic calendars for your class, in one clean place. Your CR publishes, everyone stays in sync.
            </Text>

            <Pressable
              onPress={() => Linking.openURL(waLink('Hi OneCampus, I need some help.')).catch(() => {})}
              style={{
                marginTop: 16,
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                height: 40,
                paddingHorizontal: 16,
                borderRadius: 12,
                backgroundColor: '#16A34A',
              }}
            >
              <MessageCircle size={16} color="#FFFFFF" />
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#FFFFFF' }}>{WHATSAPP_DISPLAY}</Text>
            </Pressable>
            <Text style={{ fontSize: 12, color: colors.muted, marginTop: 10 }}>
              Found a bug? Message us on WhatsApp and we will look into it.
            </Text>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
            {columns.map((c) => (
              <View key={c.title} style={{ minWidth: 120, gap: 10 }}>
                <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.ink }}>{c.title}</Text>
                <View style={{ gap: 8 }}>
                  {c.links.map((l) => (
                    <Link key={`${c.title}-${l.label}`} to={l.to}>
                      <Text style={{ fontSize: 14, color: colors.muted }}>{l.label}</Text>
                    </Link>
                  ))}
                </View>
              </View>
            ))}

            <View style={{ minWidth: 120, gap: 10 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.ink }}>Support</Text>
              <View style={{ gap: 8 }}>
                {supportLinks.map((l) => (
                  <Pressable
                    key={l.label}
                    onPress={() => Linking.openURL(l.href).catch(() => {})}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                  >
                    <Text style={{ fontSize: 14, color: colors.muted }}>{l.label}</Text>
                    <ArrowUpRight size={12} color={colors.faint} />
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        </View>

        <View
          style={{
            marginTop: 28,
            paddingTop: 18,
            borderTopWidth: 1,
            borderTopColor: colors.lineSoft,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <Text style={{ fontSize: 12.5, color: colors.muted }}>© {year} OneCampus. Built for students, by students.</Text>
          <Pressable
            onPress={() => scrollToTop(true)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              height: 36,
              paddingHorizontal: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.inset,
            }}
          >
            <ArrowUp size={14} color={colors.ink} />
            <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.ink }}>Back to top</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
};

export default Footer;
