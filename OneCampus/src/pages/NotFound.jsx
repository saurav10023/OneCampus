import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigate } from '@/lib/router';
import { Button, Card } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const NotFound = () => {
  const { colors } = useThemeTokens();
  const navigate = useNavigate();

  return (
    <View style={styles.page}>
      <Card style={styles.card}>
        <Text style={[styles.code, { color: colors.accent }]}>404</Text>
        <Text style={[styles.title, { color: colors.ink }]}>Page not found</Text>
        <Text style={[styles.subtitle, { color: colors.muted }]}>
          That page does not exist or has moved.
        </Text>
        <View style={styles.btnWrap}>
          <Button onPress={() => navigate('/')}>Back home</Button>
        </View>
      </Card>
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    flex: 1,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 56,
  },
  card: {
    padding: 28,
    alignItems: 'center',
  },
  code: {
    fontSize: 56,
    fontWeight: '700',
    lineHeight: 62,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 10,
  },
  subtitle: {
    fontSize: 14,
    marginTop: 6,
    textAlign: 'center',
  },
  btnWrap: {
    marginTop: 22,
  },
});

export default NotFound;
