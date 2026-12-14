import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react-native';
import { useThemeTokens } from '@/styles/darkTheme';
import { navigationRef } from '@/lib/router';

const HAIR = StyleSheet.hairlineWidth;

class ErrorBoundaryInner extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    if (typeof this.props.onError === 'function') {
      this.props.onError(error, info);
    }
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
    if (!this.state.error) return this.props.children;
    const { colors, dark, compact, title = 'Something went wrong', showHome = true } = this.props;
    const fg = dark ? '#111113' : '#FFFFFF';
    const bgBtn = dark ? '#F4F4F5' : colors.accent;

    return (
      <View
        style={[
          styles.card,
          compact && styles.compact,
          {
            backgroundColor: dark ? 'rgba(255,255,255,0.065)' : colors.surface,
            borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
          },
        ]}
      >
        <View style={[styles.iconBox, { backgroundColor: colors.badBg, borderColor: colors.badLine }]}>
          <AlertTriangle size={18} color={colors.badIcon} />
        </View>
        <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
        <Text style={[styles.sub, { color: colors.muted }]} numberOfLines={3}>
          {this.state.error?.message || 'An unexpected display error occurred.'}
        </Text>
        <View style={styles.actions}>
          <Pressable
            onPress={this.reset}
            accessibilityRole="button"
            style={({ pressed }) => [styles.btn, { backgroundColor: bgBtn, opacity: pressed ? 0.85 : 1 }]}
          >
            <RotateCcw size={14} color={fg} />
            <Text style={[styles.btnText, { color: fg }]}>Try again</Text>
          </Pressable>
          {showHome ? (
            <Pressable
              onPress={this.goHome}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.btn,
                {
                  backgroundColor: dark ? 'rgba(255,255,255,0.08)' : colors.inset,
                  borderWidth: HAIR,
                  borderColor: colors.line,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Home size={14} color={colors.ink} />
              <Text style={[styles.btnText, { color: colors.ink }]}>Home</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }
}

export default function ErrorBoundary({ children, ...props }) {
  const { colors, dark } = useThemeTokens();
  return (
    <ErrorBoundaryInner colors={colors} dark={dark} {...props}>
      {children}
    </ErrorBoundaryInner>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: HAIR,
    padding: 18,
    alignItems: 'center',
    gap: 8,
    marginVertical: 8,
  },
  compact: { padding: 14 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: HAIR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15.5, fontWeight: '700', textAlign: 'center' },
  sub: { fontSize: 12.5, lineHeight: 18, textAlign: 'center', maxWidth: 320 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  btn: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnText: { fontSize: 13, fontWeight: '700' },
});
