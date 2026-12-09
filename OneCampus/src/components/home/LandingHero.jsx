import React from 'react';
import { Text, View } from 'react-native';
import { ArrowRight, Check, Clock, MapPin, Sparkles } from 'lucide-react-native';
import { Link } from '@/lib/router';
import { Glass, ROUTES } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

const perks = ['Works on phone and laptop', 'Holidays handled for you', 'Syncs with your CR'];

const Preview = () => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ gap: 10 }}>
      <Glass style={{ padding: 16 }}>
        <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.brandBg, paddingHorizontal: 12, paddingVertical: 5 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
          <Text style={{ fontSize: 12, fontWeight: '600', color: colors.brandFg }}>Starts in 12 min</Text>
        </View>
        <Text style={{ fontSize: 23, fontWeight: '700', color: colors.ink, marginTop: 10 }}>Operating Systems</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.inset, paddingHorizontal: 10, paddingVertical: 5 }}>
            <Clock size={13} color={colors.muted} />
            <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.ink }}>09:00 to 10:00</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.inset, paddingHorizontal: 10, paddingVertical: 5 }}>
            <MapPin size={13} color={colors.muted} />
            <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.ink }}>LH-201</Text>
          </View>
        </View>

        <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, marginTop: 14, overflow: 'hidden' }}>
          <View style={{ height: '100%', width: '33%', borderRadius: 3, backgroundColor: colors.accent }} />
        </View>

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          {[
            ['82%', 'Attendance', colors.okFg],
            ['1/4', 'Marked', colors.ink],
            ['3', 'Updates', colors.ink],
          ].map(([v, k, c]) => (
            <View key={k} style={{ flex: 1, borderRadius: 12, backgroundColor: colors.inset, paddingVertical: 10, alignItems: 'center' }}>
              <Text style={{ fontSize: 20, fontWeight: '700', color: c }}>{v}</Text>
              <Text style={{ fontSize: 11.5, fontWeight: '500', color: colors.muted, marginTop: 4 }}>{k}</Text>
            </View>
          ))}
        </View>
      </Glass>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 7 }}>
          <Check size={14} color={colors.okIcon} />
          <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.ink }}>DBMS cancelled by CR</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 7 }}>
          <Sparkles size={14} color={colors.accentSoft} />
          <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.ink }}>You can skip 4 classes</Text>
        </View>
      </View>
    </View>
  );
};

export default function LandingHero() {
  const { colors } = useThemeTokens();
  return (
    <View style={{ gap: 24, paddingTop: 10 }}>
      <View style={{ alignItems: 'center' }}>
        <View style={{ borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 6 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.accentSoft }}>Built for college timetables</Text>
        </View>
        <Text style={{ fontSize: 34, fontWeight: '700', letterSpacing: -0.8, lineHeight: 40, color: colors.ink, textAlign: 'center', marginTop: 14 }}>
          Know what's next, and whether you can skip it.
        </Text>
        <Text style={{ fontSize: 15.5, lineHeight: 23, color: colors.muted, textAlign: 'center', marginTop: 12 }}>
          Your timetable, attendance and academic calendar in one calm place, kept in sync with your class representative.
        </Text>

        <View style={{ width: '100%', gap: 10, marginTop: 22 }}>
          <Link
            to={ROUTES.register}
            style={{
              height: 46,
              borderRadius: 12,
              backgroundColor: colors.accent,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 15, fontWeight: '600', color: '#FFFFFF' }}>Get started</Text>
            <ArrowRight size={16} color="#FFFFFF" />
          </Link>
          <Link
            to={ROUTES.login}
            style={{
              height: 46,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>Log in</Text>
          </Link>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, marginTop: 16 }}>
          {perks.map((t) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Check size={14} color={colors.okIcon} />
              <Text style={{ fontSize: 12.5, color: colors.muted }}>{t}</Text>
            </View>
          ))}
        </View>
      </View>

      <Preview />
    </View>
  );
}
