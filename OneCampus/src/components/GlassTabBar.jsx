import React from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeTokens } from '@/styles/darkTheme';

/* Shorter text shown in the bar only; screen readers still hear the full name */
const SHORT_LABELS = { Attendance: 'Stats' };

/* Layout that adapts to phone size, landscape and tablets */
const useTabLayout = () => {
  const { width, height } = useWindowDimensions();
  const inline = width >= 640; // icon beside label (landscape and tablets)
  const narrow = width < 380;
  return {
    inline,
    narrow,
    iconSize: narrow ? 21 : 23,
    tabHeight: inline ? (height < 500 ? 44 : 52) : 56,
  };
};

const TabButton = ({ label, accessibilityLabel, focused, onPress, onLongPress, badge, icon, layout, colors, dark }) => {
  const activeColor = dark ? '#F4F6FA' : colors.accent;
  const color = focused ? activeColor : colors.muted;
  const { inline, narrow, iconSize, tabHeight } = layout;
  const pill = focused
    ? { backgroundColor: dark ? 'rgba(255,255,255,0.14)' : colors.accentTint }
    : null;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [styles.tab, { height: tabHeight }, pressed && styles.pressed]}
    >
      <View style={[styles.content, inline ? [styles.contentInline, pill] : styles.contentStacked]}>
        {/* Stacked layout highlights only the icon; inline highlights icon and label */}
        <View style={[!inline && styles.iconWrap, !inline && narrow && styles.iconWrapNarrow, !inline && pill]}>
          {typeof icon === 'function' ? icon({ focused, color, size: iconSize }) : null}

          {badge != null ? (
            <View style={[styles.badge, { backgroundColor: colors.badSolid }]}>
              <Text allowFontScaling={false} style={styles.badgeText}>{String(badge)}</Text>
            </View>
          ) : null}
        </View>

        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={1.1}
          style={[
            styles.label,
            { color, fontWeight: focused ? '700' : '600' },
            narrow && styles.labelNarrow,
            inline ? styles.labelInline : styles.labelStacked,
          ]}
        >
          {SHORT_LABELS[label] ?? label}
        </Text>
      </View>
    </Pressable>
  );
};

const GlassTabBar = ({ state, descriptors, navigation }) => {
  const { colors, dark } = useThemeTokens();
  const insets = useSafeAreaInsets();
  const layout = useTabLayout();

  const [keyboardOpen, setKeyboardOpen] = React.useState(false);

  React.useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (!state?.routes?.length || !descriptors || !navigation) return null;

  // Lets screens that hide the tab bar keep doing so.
  const focusedRoute = state.routes[state.index];
  const focusedOptions = (focusedRoute && descriptors[focusedRoute.key]?.options) || {};
  if (focusedOptions.tabBarStyle?.display === 'none') return null;
  if (focusedOptions.tabBarHideOnKeyboard && keyboardOpen) return null;

  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(insets.bottom, 6),
          paddingLeft: Math.max(insets.left, 4),
          paddingRight: Math.max(insets.right, 4),
          backgroundColor: dark ? '#0D1017' : '#FFFFFF',
          borderTopColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.10)',
          shadowOpacity: dark ? 0.4 : 0.07,
        },
      ]}
    >
      <View style={styles.row} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const descriptor = descriptors[route.key];
          if (!descriptor) return null;
          const { options } = descriptor;
          if (options.tabBarItemStyle?.display === 'none') return null;

          const focused = state.index === index;
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : options.title ?? route.name;

          return (
            <TabButton
              key={route.key}
              label={label}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              focused={focused}
              layout={layout}
              colors={colors}
              dark={dark}
              badge={options.tabBarBadge}
              icon={options.tabBarIcon}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
              onPress={() => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
              }}
            />
          );
        })}
      </View>
    </View>
  );
};

const center = { alignItems: 'center', justifyContent: 'center' };

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    shadowColor: '#000000',
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
  row: { flexDirection: 'row', width: '100%', maxWidth: 760, alignSelf: 'center' },
  tab: { flex: 1, minWidth: 0, ...center },
  pressed: { opacity: 0.65, transform: [{ scale: 0.95 }] },
  content: { ...center },
  contentStacked: { alignSelf: 'stretch', gap: 4 },
  contentInline: { flexDirection: 'row', maxWidth: '96%', gap: 7, height: 40, paddingHorizontal: 12, borderRadius: 20 },
  iconWrap: { width: 52, height: 30, borderRadius: 15, ...center },
  iconWrapNarrow: { width: 44 },
  label: { fontSize: 11.5, includeFontPadding: false },
  labelNarrow: { fontSize: 10.5, letterSpacing: -0.1 },
  labelStacked: { alignSelf: 'stretch', textAlign: 'center', paddingHorizontal: 3 },
  labelInline: { flexShrink: 1, fontSize: 13 },
  badge: {
    position: 'absolute',
    top: -3,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    ...center,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
});

export default GlassTabBar;