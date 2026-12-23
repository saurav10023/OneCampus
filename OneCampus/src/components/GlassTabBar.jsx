import React from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeTokens } from '@/styles/darkTheme';

const GlassTabBar = ({ state, descriptors, navigation }) => {
  const { colors, dark } = useThemeTokens();
  const insets = useSafeAreaInsets();

  const [keyboardOpen, setKeyboardOpen] = React.useState(false);

  React.useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Lets screens that hide the tab bar keep doing so.
  const focusedRoute = state.routes[state.index];
  const focusedOptions = (focusedRoute && descriptors[focusedRoute.key]?.options) || {};
  if (focusedOptions.tabBarStyle?.display === 'none') return null;
  if (focusedOptions.tabBarHideOnKeyboard && keyboardOpen) return null;

  const activeColor = dark ? '#F4F6FA' : colors.accent;

  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(insets.bottom, 8),
          backgroundColor: dark ? 'rgba(13,16,23,0.94)' : 'rgba(255,255,255,0.94)',
          borderTopColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
        },
      ]}
    >
      {/* Soft top-edge highlight for the glass feel */}
      <View
        pointerEvents="none"
        style={[
          styles.highlight,
          { backgroundColor: dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.95)' },
        ]}
      />

      <View style={styles.row}>
        {state.routes.map((route, index) => {
          const descriptor = descriptors[route.key];
          if (!descriptor) return null;
          const { options } = descriptor;
          // Skip routes that were hidden from the tab bar.
          if (options.tabBarItemStyle?.display === 'none') return null;

          const focused = state.index === index;
          const color = focused ? activeColor : colors.muted;
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : options.title ?? route.name;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              style={styles.tab}
            >
              {focused ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.pill,
                    dark
                      ? { backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }
                      : { backgroundColor: colors.accentTint },
                  ]}
                />
              ) : null}

              {typeof options.tabBarIcon === 'function'
                ? options.tabBarIcon({ focused, color, size: 20 })
                : null}

              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                maxFontSizeMultiplier={1.1}
                style={[styles.label, { color, fontWeight: focused ? '700' : '600' }]}
              >
                {label}
              </Text>

              {options.tabBarBadge != null ? (
                <View style={[styles.badge, { backgroundColor: colors.badSolid }]}>
                  <Text style={styles.badgeText}>{String(options.tabBarBadge)}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  highlight: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center' },
  tab: {
    flex: 1,
    minWidth: 0,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 2,
  },
  pill: { ...StyleSheet.absoluteFillObject, marginHorizontal: 4, borderRadius: 16 },
  label: { fontSize: 11, letterSpacing: 0.2, includeFontPadding: false },
  badge: {
    position: 'absolute',
    top: 4,
    right: 14,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
});

export default GlassTabBar;