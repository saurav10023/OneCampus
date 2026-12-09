import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronRight, Bug, LifeBuoy, MessageCircle, Megaphone } from 'lucide-react-native';
import { useNavigate } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';
import { ENV } from '@/config/env';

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

const Card = ({ children, style }) => {
  const { colors } = useThemeTokens();
  return (
    <View
      style={[
        {
          borderRadius: 18,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.line,
          backgroundColor: colors.surface,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
};

const ActionCard = ({ icon, title, subtitle, onPress, tone }) => {
  const { colors } = useThemeTokens();
  const primary = tone === 'primary';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        padding: 14,
        borderRadius: 18,
        backgroundColor: primary ? '#16A34A' : colors.surface,
        borderWidth: primary ? 0 : StyleSheet.hairlineWidth,
        borderColor: colors.line,
        opacity: pressed ? 0.92 : 1,
      })}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: primary ? 'rgba(255,255,255,0.2)' : colors.brandBg,
        }}
      >
        {React.cloneElement(icon, { size: 20, color: primary ? '#FFFFFF' : colors.brandFg })}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15.5, fontWeight: '700', color: primary ? '#FFFFFF' : colors.ink }}>{title}</Text>
        <Text style={{ fontSize: 12.5, marginTop: 2, color: primary ? 'rgba(255,255,255,0.85)' : colors.muted }}>
          {subtitle}
        </Text>
      </View>
      <ChevronRight size={18} color={primary ? '#FFFFFF' : colors.faint} />
    </Pressable>
  );
};

const FaqItem = ({ item, isOpen, onToggle, last }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.line }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 15 }}
      >
        <Text style={{ flex: 1, fontSize: 14.5, fontWeight: '600', color: colors.ink }}>{item.q}</Text>
        <View style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}>
          <ChevronDown size={18} color={colors.muted} />
        </View>
      </Pressable>
      {isOpen && (
        <Text style={{ fontSize: 13.5, lineHeight: 20, color: colors.muted, paddingHorizontal: 16, paddingBottom: 16 }}>
          {item.a}
        </Text>
      )}
    </View>
  );
};

const Support = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const [openIdx, setOpenIdx] = useState(0);

  const name = user?.displayName || user?.fullName || user?.username;

  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 20, gap: 22 }}>
      {/* Header */}
      <View style={{ gap: 6 }}>
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 16,
            backgroundColor: colors.brandBg,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 6,
          }}
        >
          <LifeBuoy size={24} color={colors.brandFg} />
        </View>
        <Text style={{ fontSize: 26, fontWeight: '800', letterSpacing: -0.6, color: colors.ink }}>
          Help & support
        </Text>
        <Text style={{ fontSize: 14.5, lineHeight: 21, color: colors.muted }}>
          {name ? `Hi ${name.split(' ')[0]}, how` : 'How'} can we help? Reach us on WhatsApp or browse quick answers below.
        </Text>
      </View>

      {/* Contact actions */}
      <View style={{ gap: 10 }}>
        <ActionCard
          tone="primary"
          icon={<MessageCircle />}
          title="Chat on WhatsApp"
          subtitle={WHATSAPP_DISPLAY}
          onPress={() => open(waLink('Hi OneCampus, I need some help.'))}
        />
        <ActionCard
          icon={<Bug />}
          title="Report a problem"
          subtitle="Opens a pre-filled message"
          onPress={() =>
            open(waLink('Hi OneCampus, I want to report a problem.\n\nWhat happened:\nPage / screen:\nDevice:'))
          }
        />
        {user && (
          <ActionCard
            icon={<Megaphone />}
            title="Request CR role"
            subtitle="Publish your class timetable"
            onPress={() => navigate('/cr-studio')}
          />
        )}
      </View>

      {/* FAQ */}
      <View style={{ gap: 10 }}>
        <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.muted, paddingHorizontal: 4 }}>
          Quick answers
        </Text>
        <Card style={{ overflow: 'hidden' }}>
          {FAQS.map((item, i) => (
            <FaqItem
              key={item.q}
              item={item}
              isOpen={openIdx === i}
              onToggle={() => setOpenIdx(openIdx === i ? -1 : i)}
              last={i === FAQS.length - 1}
            />
          ))}
        </Card>
      </View>

    </View>
  );
};

export default Support;