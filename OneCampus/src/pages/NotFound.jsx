import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, Compass } from 'lucide-react-native';
import { useNavigate } from '@/lib/router';
import { FadeIn } from '@/components/AuthKit';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;

const NotFound = () => {
  const { colors, dark } = useThemeTokens();
  const navigate = useNavigate();
  const btnText = dark ? '#111113' : '#FFFFFF';

  return (
    <View style={styles.page}>
      <FadeIn>
        <View
          style={[
            styles.card,
            {
              backgroundColor: dark ? colors.cardSurface || '#0D1017' : colors.surface,
              borderWidth: dark ? 1 : HAIR,
              borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.line,
            },
            dark && { borderTopColor: 'rgba(255,255,255,0.18)' },
          ]}
        >
          <View style={[styles.iconWrap, { backgroundColor: dark ? colors.inset || '#0C1018' : colors.inset, borderWidth: dark ? 1 : 0, borderColor: dark ? 'rgba(255,255,255,0.08)' : 'transparent' }]}>
            <Compass size={22} color={colors.accentInk || colors.accent} />
          </View>

          <Text style={[styles.code, { color: colors.ink }]}>404</Text>
          <Text style={[styles.title, { color: colors.ink }]}>Page not found</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            That page does not exist or has moved.
          </Text>

          <Pressable
            onPress={() => navigate('/')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.btn,
              { backgroundColor: dark ? '#F4F4F5' : colors.accent, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.btnText, { color: btnText }]}>Back home</Text>
            <ArrowRight size={15} color={btnText} />
          </Pressable>
        </View>
      </FadeIn>
    </View>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', width: '100%', maxWidth: 440, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 32 },
  card: { borderRadius: 22, borderWidth: HAIR, padding: 18, alignItems: 'center' },
  iconWrap: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  code: { fontSize: 44, fontWeight: '800', letterSpacing: -1, marginTop: 8 },
  title: { fontSize: 17, fontWeight: '700' },
  subtitle: { fontSize: 13, marginTop: 4, textAlign: 'center' },
  btn: { alignSelf: 'stretch', minHeight: 42, borderRadius: 12, marginTop: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  btnText: { fontSize: 14, fontWeight: '700' },
});

export default NotFound;