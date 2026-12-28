import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react-native';
import { useThemeTokens } from '@/styles/darkTheme';
import { navigationRef } from '@/lib/router';

function ErrorFallback({ error, compact, title = 'Something went wrong', showHome = true, onRetry, onHome }) {
  const { colors, dark } = useThemeTokens();
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.timing(enter, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [enter]);

  // Dark mode uses a light primary button with dark text so it stays readable.
  const primaryBg = dark ? '#F4F4F5' : colors.accent;
  const primaryFg = dark ? '#0B0B0F' : '#FFFFFF';

  const card = (
    <Animated.View
      accessibilityRole="alert"
      style={[
        styles.card,
        compact && styles.cardCompact,
        !dark && styles.shadow,
        {
          backgroundColor: dark ? colors.cardSurface || '#0D1017' : colors.surface,
          borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        },
        dark && { borderTopColor: 'rgba(255,255,255,0.18)' },
      ]}
    >
      <View style={[styles.iconHalo, compact && styles.iconHaloCompact, { backgroundColor: colors.badBg }]}>
        <View style={[styles.iconBox, compact && styles.iconBoxCompact, { borderColor: colors.badLine }]}>
          <AlertTriangle size={compact ? 18 : 24} color={colors.badIcon} />
        </View>
      </View>

      <Text maxFontSizeMultiplier={1.4} style={[styles.title, compact && styles.titleCompact, { color: colors.ink }]}>
        {title}
      </Text>
      <Text maxFontSizeMultiplier={1.4} style={[styles.sub, { color: colors.muted }]}>
        This screen couldn’t load. Try again{showHome ? ' or head back to Home' : ''}.
      </Text>

      {/* Technical details are for development builds only. */}
      {__DEV__ && error?.message ? (
        <View style={[styles.details, { backgroundColor: colors.inset, borderColor: colors.line }]}>
          <Text numberOfLines={3} selectable style={[styles.detailsText, { color: colors.muted }]}>
            {error.message}
          </Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.btn,
            { backgroundColor: primaryBg, borderColor: primaryBg },
            pressed && styles.pressed,
          ]}
        >
          <RotateCcw size={16} color={primaryFg} />
          <Text maxFontSizeMultiplier={1.3} style={[styles.btnText, { color: primaryFg }]}>
            Try again
          </Text>
        </Pressable>
        {showHome ? (
          <Pressable
            onPress={onHome}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.btn,
              { backgroundColor: pressed ? colors.hover : colors.inset, borderColor: colors.line },
              pressed && styles.pressed,
            ]}
          >
            <Home size={16} color={colors.ink} />
            <Text maxFontSizeMultiplier={1.3} style={[styles.btnText, { color: colors.ink }]}>
              Home
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );

  // Compact errors sit inside a section; full errors take the screen and centre.
  if (compact) return <View style={styles.inline}>{card}</View>;

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.page }]}
      contentContainerStyle={styles.screenContent}
      alwaysBounceVertical={false}
    >
      {card}
    </ScrollView>
  );
}

export default class ErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    this.props.onError?.(error, info);
  }

  reset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  goHome = () => {
    this.setState({ error: null });
    try {
      if (navigationRef.isReady()) {
        navigationRef.navigate('Home', { __pathname: '/', __search: '', __state: null });
      }
    } catch {
      /* ignore */
    }
  };

  render() {
    const { error } = this.state;
    const { children, compact, title, showHome } = this.props;
    if (!error) return children;

    return (
      <ErrorFallback
        error={error}
        compact={compact}
        title={title}
        showHome={showHome}
        onRetry={this.reset}
        onHome={this.goHome}
      />
    );
  }
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, flexShrink: 1, alignSelf: 'stretch' },
  screenContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  inline: { alignSelf: 'stretch', alignItems: 'center', marginVertical: 8 },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  cardCompact: { padding: 16, borderRadius: 20, gap: 8 },
  shadow: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  iconHalo: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  iconHaloCompact: { width: 52, height: 52, borderRadius: 26, marginBottom: 0 },
  iconBox: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  iconBoxCompact: { width: 38, height: 38, borderRadius: 19 },
  title: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3, textAlign: 'center' },
  titleCompact: { fontSize: 15.5 },
  sub: { fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 300 },
  details: { alignSelf: 'stretch', borderRadius: 12, borderWidth: 1, padding: 10 },
  detailsText: { fontSize: 11.5, lineHeight: 16, textAlign: 'center' },
  actions: { alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  btn: {
    flexGrow: 1,
    flexBasis: 130,
    minHeight: 46,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  btnText: { fontSize: 14, fontWeight: '700' },
});