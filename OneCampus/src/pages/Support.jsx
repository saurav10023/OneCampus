import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronRight, ChevronUp, Bug, LifeBuoy, Mail, MessageCircle, Megaphone, ShieldCheck, Trash2 } from 'lucide-react-native';
import { useNavigate } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';
import { ENV } from '@/config/env';

const SUPPORT_EMAIL = 'sauravsonu216@gmail.com';
const WHATSAPP_NUMBER = ENV.WHATSAPP_NUMBER || '919801733223';
const WHATSAPP_DISPLAY = ENV.WHATSAPP_DISPLAY || '+91 98017 33223';
const waLink = (text) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
const open = (url) => Linking.openURL(url).catch(() => {});

const FAQS = [
  {
    q: 'How does my timetable get here?',
    a: 'Your class representative (CR) publishes the class timetable in CR Studio. Once published, it syncs to everyone in the class.',
  },
  {
    q: 'How do I become a CR?',
    a: 'Open CR Studio after logging in and send a CR role request. We will review it and get back to you.',
  },
  {
    q: 'My attendance numbers look wrong.',
    a: 'Check that today’s classes are marked on the Today screen and that your subjects are set up correctly in Setups. If it still looks off, report it and include a screenshot.',
  },
  {
    q: 'I can’t log in.',
    a: 'Double-check your email and password. If you still can’t get in, message us on WhatsApp with the email you registered with.',
  },
];

const HAIR = StyleSheet.hairlineWidth;

/* Same neutral glass as the home, onboarding and form screens */
const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: dark ? (pressed ? colors.hover || '#141A28' : colors.cardSurface || '#0D1017') : pressed ? colors.inset : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});

const IconTile = ({ icon: Icon, color, background }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[s.icon, { backgroundColor: background || (dark ? colors.inset || '#0C1018' : colors.inset), borderWidth: dark && !background ? 1 : 0, borderColor: dark ? 'rgba(255,255,255,0.08)' : 'transparent' }]}>
      <Icon size={17} color={color || colors.ink} />
    </View>
  );
};

const ActionCard = ({ icon, title, subtitle, onPress, primary }) => {
  const { colors, dark } = useThemeTokens();
  const solid = primary && !dark;
  const fg = solid ? '#FFFFFF' : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      style={({ pressed }) => [
        s.action,
        surface(colors, dark, pressed),
        solid && { backgroundColor: colors.okFg, borderColor: colors.okFg, opacity: pressed ? 0.9 : 1 },
        primary && dark && { borderColor: colors.okLine, borderTopColor: colors.okFg },
      ]}
    >
      <IconTile
        icon={icon}
        color={solid ? '#FFFFFF' : primary ? colors.okFg : undefined}
        background={solid ? 'rgba(255,255,255,0.2)' : primary ? colors.okBg : undefined}
      />
      <View style={s.flex}>
        <Text style={[s.title, { color: fg }]}>{title}</Text>
        <Text style={[s.meta, { color: solid ? '#FFFFFF' : colors.muted }]}>{subtitle}</Text>
      </View>
      <ChevronRight size={16} color={solid ? '#FFFFFF' : colors.muted} />
    </Pressable>
  );
};

const FaqItem = ({ item, isOpen, onToggle }) => {
  const { colors, dark } = useThemeTokens();
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View style={[s.faq, surface(colors, dark)]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        style={({ pressed }) => [s.faqHead, pressed && { opacity: 0.7 }]}
      >
        <Text style={[s.title, s.flex, { color: colors.ink }]}>{item.q}</Text>
        <Chevron size={16} color={colors.muted} />
      </Pressable>
      {isOpen && (
        <View style={[s.answerWrap, { borderTopColor: dark ? 'rgba(255,255,255,0.11)' : colors.line }]}>
          <Text style={[s.answer, { color: colors.body }]}>{item.a}</Text>
        </View>
      )}
    </View>
  );
};

const Support = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { colors, dark } = useThemeTokens();
  const [openIdx, setOpenIdx] = useState(0);

  const name = user?.displayName || user?.fullName || user?.username;

  return (
    <View style={s.page}>
      <View style={[s.header, surface(colors, dark)]}>
        <IconTile icon={LifeBuoy} />
        <View style={s.flex}>
          <Text style={[s.heading, { color: colors.ink }]}>Help and support</Text>
          <Text style={[s.sub, { color: colors.muted }]}>
            {name ? `Hi ${name.split(' ')[0]}, how` : 'How'} can we help? Message us or check the quick answers.
          </Text>
        </View>
      </View>

      <View style={s.group}>
        <ActionCard
          primary
          icon={MessageCircle}
          title="Chat on WhatsApp"
          subtitle={WHATSAPP_DISPLAY}
          onPress={() => open(waLink('Hi BitAttend, I need some help.'))}
        />
        <ActionCard
          icon={Mail}
          title="Email support"
          subtitle={SUPPORT_EMAIL}
          onPress={() => open(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('BitAttend Support')}`)}
        />
        <ActionCard
          icon={Bug}
          title="Report a problem"
          subtitle="Opens a pre-filled WhatsApp message"
          onPress={() =>
            open(waLink('Hi BitAttend, I want to report a problem.\n\nWhat happened:\nPage / screen:\nDevice:'))
          }
        />
        {user && (
          <ActionCard
            icon={Megaphone}
            title="Request CR role"
            subtitle="Publish your class timetable"
            onPress={() => navigate('/cr-studio')}
          />
        )}
        <ActionCard
          icon={ShieldCheck}
          title="Privacy policy"
          subtitle="How BitAttend handles your data"
          onPress={() => navigate('/privacy')}
        />
        <ActionCard
          icon={Trash2}
          title="Account deletion"
          subtitle={user ? 'Manage or delete your account in Profile' : 'Delete your account online'}
          onPress={() => (user ? navigate('/profile') : open('https://one-campus-snowy.vercel.app/delete-account'))}
        />
      </View>

      <View style={s.group}>
        <Text style={[s.section, { color: colors.ink }]}>Quick answers</Text>
        {FAQS.map((item, i) => (
          <FaqItem key={item.q} item={item} isOpen={openIdx === i} onToggle={() => setOpenIdx(openIdx === i ? -1 : i)} />
        ))}
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 10, paddingBottom: 32, gap: 14 },
  group: { gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 22, padding: 14 },
  heading: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  sub: { fontSize: 12.5, lineHeight: 18, marginTop: 2 },
  section: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2, paddingHorizontal: 2 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, padding: 12, borderRadius: 18 },
  title: { fontSize: 13, fontWeight: '700' },
  meta: { fontSize: 11.5, lineHeight: 16, marginTop: 1 },
  faq: { borderRadius: 18, overflow: 'hidden' },
  faqHead: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 14, paddingVertical: 10 },
  answerWrap: { padding: 12, borderTopWidth: HAIR },
  answer: { fontSize: 12.5, lineHeight: 19 },
});

export default Support;