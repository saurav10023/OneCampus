import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Database, ExternalLink, Lock, ShieldCheck, Smartphone, Trash2 } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from '@/lib/router';
import { useThemeTokens } from '@/styles/darkTheme';
import { ENV } from '@/config/env';

const LAST_UPDATED = 'December 23, 2026';
const SUPPORT_EMAIL = 'sauravsonu216@gmail.com';
const WEB_PRIVACY_URL = 'https://one-campus-snowy.vercel.app/privacy';
const WEB_DELETE_URL = 'https://one-campus-snowy.vercel.app/delete-account';
const WHATSAPP_NUMBER = ENV.WHATSAPP_NUMBER || '919801733223';
const WHATSAPP_DISPLAY = ENV.WHATSAPP_DISPLAY || '+91 98017 33223';

const openUrl = (url) => Linking.openURL(url).catch(() => {});

const SECTIONS = [
  {
    icon: Database,
    title: '1. Information we collect',
    items: [
      'Account details: full name, username, mobile number, hashed password, college, branch, section, and optional email, roll number, and profile photo.',
      'Academic data: semester setups, subjects, timetables, attendance marks, skip planner targets, calendar events, and CR Studio items.',
      'Uploaded images: profile photos you pick (stored via Cloudinary) and timetable/holiday photos you choose to import.',
    ],
  },
  {
    icon: Smartphone,
    title: '2. Permissions & optional features',
    items: [
      'Internet access: required to sync schedules and attendance over HTTPS.',
      'Photo library: used only when you pick an avatar or import a timetable/holiday image.',
      'Optional Gemini Vision import: sends the selected image to Google Gemini only when you trigger image extraction with an API key.',
      'Local storage: keeps your session token, cached schedules, and optional saved accounts on your device.',
    ],
  },
  {
    icon: Lock,
    title: '3. How we use & share data',
    items: [
      'Used strictly to run BitAttend: sign-in, attendance tracking, skip planning, and CR timetable sync.',
      'We never sell your personal data or show third-party advertising.',
    ],
  },
  {
    icon: Trash2,
    title: '4. Account deletion & retention',
    items: [
      'Delete your account anytime from Profile -> Delete account inside the app or online at onecampus/delete-account.',
      'Deletion deactivates your account immediately with a 10-day grace period to restore by logging back in.',
    ],
  },
  {
    icon: ShieldCheck,
    title: '5. Security & contact',
    items: [
      'Release traffic uses HTTPS in transit and hashed credentials on the server.',
      `Questions? Email ${SUPPORT_EMAIL} or reach BitAttend support on WhatsApp (${WHATSAPP_DISPLAY}).`,
    ],
  },
];

const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: dark
    ? pressed
      ? colors.hover || '#141A28'
      : colors.cardSurface || '#0D1017'
    : pressed
    ? colors.inset
    : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});

const PrivacyPolicy = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { colors, dark } = useThemeTokens();
  const accent = colors.accentSoft || colors.accentInk || colors.accent;

  return (
    <View style={s.page}>
      <View style={[s.card, surface(colors, dark)]}>
        <View style={s.headRow}>
          <View
            style={[
              s.iconTile,
              {
                backgroundColor: dark ? colors.inset || '#0C1018' : colors.inset,
                borderWidth: dark ? 1 : 0,
                borderColor: dark ? 'rgba(255,255,255,0.08)' : 'transparent',
              },
            ]}
          >
            <ShieldCheck size={18} color={accent} />
          </View>
          <View style={s.flex}>
            <Text style={[s.heading, { color: colors.ink }]}>Privacy Policy</Text>
            <Text style={[s.sub, { color: colors.muted }]}>Updated {LAST_UPDATED} · com.bitattend.app</Text>
          </View>
        </View>
        <Text style={[s.body, { color: colors.body }]}>
          BitAttend respects your privacy. Below is a clear summary of what data the app collects and how you control
          your account.
        </Text>
        <View style={s.btnRow}>
          <Pressable
            onPress={() => openUrl(WEB_PRIVACY_URL)}
            accessibilityRole="link"
            style={({ pressed }) => [s.pillBtn, surface(colors, dark, pressed)]}
          >
            <Text style={[s.pillText, { color: accent }]}>Web policy</Text>
            <ExternalLink size={13} color={accent} />
          </Pressable>
          <Pressable
            onPress={() => (user ? navigate('/profile') : openUrl(WEB_DELETE_URL))}
            accessibilityRole="button"
            style={({ pressed }) => [s.pillBtn, surface(colors, dark, pressed)]}
          >
            <Trash2 size={13} color={colors.badIcon || colors.badSolid} />
            <Text style={[s.pillText, { color: colors.badFg || colors.ink }]}>Delete account</Text>
          </Pressable>
          <Pressable
            onPress={() => openUrl(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('Hi BitAttend, I have a privacy question.')}`)}
            accessibilityRole="link"
            style={({ pressed }) => [s.pillBtn, surface(colors, dark, pressed)]}
          >
            <Text style={[s.pillText, { color: colors.ink }]}>Contact support</Text>
          </Pressable>
        </View>
      </View>

      {SECTIONS.map((sec) => {
        const Icon = sec.icon;
        return (
          <View key={sec.title} style={[s.card, surface(colors, dark)]}>
            <View style={s.secHead}>
              <Icon size={16} color={accent} />
              <Text style={[s.secTitle, { color: colors.ink }]}>{sec.title}</Text>
            </View>
            <View style={s.list}>
              {sec.items.map((item) => (
                <Text key={item} style={[s.body, { color: colors.body }]}>
                  • {item}
                </Text>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 10, paddingBottom: 32, gap: 10 },
  card: { borderRadius: 22, padding: 14, gap: 10 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconTile: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  heading: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  sub: { fontSize: 12, marginTop: 2 },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  secTitle: { fontSize: 14.5, fontWeight: '700', letterSpacing: -0.2 },
  list: { gap: 6 },
  body: { fontSize: 12.5, lineHeight: 19 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 2 },
  pillBtn: { height: 34, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pillText: { fontSize: 12.5, fontWeight: '700' },
});

export default PrivacyPolicy;
