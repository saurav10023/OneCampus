import React from 'react';
import { Animated, Keyboard, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeTokens } from '@/styles/darkTheme';

/* Shorter text shown in the bar only; screen readers still hear the full name */
const SHORT_LABELS = { Attendance: 'Stats' };

const NATIVE = Platform.OS !== 'web';
const spring = (value, toValue) =>
  Animated.spring(value, { toValue, useNativeDriver: NATIVE, speed: 30, bounciness: 2 });

/* Layout that adapts to phone size, landscape and tablets */
const useTabLayout = () => {
  const { width, height } = useWindowDimensions();
  const inline = width >= 640; // icon beside label
  const narrow = width < 380;
  return {
    inline,
    narrow,
    iconSize: narrow ? 20 : 22,
    tabHeight: inline ? (height < 500 ? 40 : 48) : 50,
  };
};

/* Flat line that glides to the selected tab */
const Indicator = ({ index, width, color }) => {
  const x = React.useRef(new Animated.Value(index * width)).current;
  const lastWidth = React.useRef(width);

  React.useEffect(() => {
    if (lastWidth.current !== width) {
      // Resize or rotation: jump without animating
      lastWidth.current = width;
      x.setValue(index * width);
      return undefined;
    }
    const anim = spring(x, index * width);
    anim.start();
    return () => anim.stop();
  }, [index, width, x]);

  return (
    <Animated.View pointerEvents="none" style={[styles.indicator, { width, transform: [{ translateX: x }] }]}>
      <View style={[styles.indicatorLine, { backgroundColor: color }]} />
    </Animated.View>
  );
};

const TabButton = React.memo(function TabButton({ label, accessibilityLabel, focused, onPress, onLongPress, badge, icon, layout, colors, dark }) {
  const color = focused ? (dark ? '#F4F6FA' : colors.accent) : colors.muted;
  const { inline, narrow, iconSize, tabHeight } = layout;
  const focus = React.useRef(new Animated.Value(focused ? 1 : 0)).current;
  const press = React.useRef(new Animated.Value(1)).current;

  React.useEffect(() => {
    spring(focus, focused ? 1 : 0).start();
  }, [focused, focus]);

  const iconScale = focus.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] });

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => spring(press, 0.92).start()}
      onPressOut={() => spring(press, 1).start()}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={accessibilityLabel ?? label}
      style={[styles.tab, { height: tabHeight }]}
    >
      <Animated.View style={[styles.content, inline && styles.contentInline, { transform: [{ scale: press }] }]}>
        <Animated.View style={{ transform: [{ scale: iconScale }] }}>
          {typeof icon === 'function' ? icon({ focused, color, size: iconSize }) : null}

          {badge != null ? (
            <View
              style={[styles.badge, { backgroundColor: colors.badSolid, borderColor: colors.bg || (dark ? '#05070B' : '#FFFFFF') }]}
            >
              <Text allowFontScaling={false} style={styles.badgeText}>{String(badge)}</Text>
            </View>
          ) : null}
        </Animated.View>

        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={1.1}
          style={[
            styles.label,
            { color, fontWeight: focused ? '700' : '500' },
            narrow && styles.labelNarrow,
            inline && styles.labelInline,
          ]}
        >
          {SHORT_LABELS[label] ?? label}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

const GlassTabBar = ({ state, descriptors, navigation }) => {
  const { colors, dark } = useThemeTokens();
  const insets = useSafeAreaInsets();
  const layout = useTabLayout();
  const [rowWidth, setRowWidth] = React.useState(0);
  const [keyboardOpen, setKeyboardOpen] = React.useState(false);

  React.useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEv, () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(hideEv, () => setKeyboardOpen(false));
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

  const routes = state.routes.filter((route) => {
    const options = descriptors[route.key]?.options;
    return options && options.tabBarItemStyle?.display !== 'none';
  });
  const activeIndex = routes.findIndex((route) => route.key === focusedRoute?.key);
  const tabWidth = routes.length ? rowWidth / routes.length : 0;

  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(insets.bottom, 4),
          paddingLeft: insets.left,
          paddingRight: insets.right,
          backgroundColor: colors.bg || (dark ? '#05070B' : '#FFFFFF'),
          borderTopColor: dark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.09)',
        },
      ]}
    >
      <View style={styles.row} accessibilityRole="tablist" onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
        {tabWidth > 0 && activeIndex >= 0 ? (
          <Indicator index={activeIndex} width={tabWidth} color={dark ? '#F4F6FA' : colors.accent} />
        ) : null}

        {routes.map((route) => {
          const { options } = descriptors[route.key];
          const focused = route.key === focusedRoute?.key;
          const label =
            typeof options.tabBarLabel === 'string' ? options.tabBarLabel : options.title ?? route.name;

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
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', width: '100%', maxWidth: 760, alignSelf: 'center', paddingTop: 7 },
  indicator: { position: 'absolute', top: 0, left: 0, alignItems: 'center' },
  indicatorLine: { width: 32, height: 2.5 },
  tab: { flex: 1, minWidth: 0, ...center },
  content: { alignSelf: 'stretch', gap: 3, paddingHorizontal: 3, ...center },
  contentInline: { flexDirection: 'row', gap: 8 },
  label: { maxWidth: '100%', fontSize: 11, textAlign: 'center', includeFontPadding: false },
  labelNarrow: { fontSize: 10, letterSpacing: -0.1 },
  labelInline: { flexShrink: 1, fontSize: 13 },
  badge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 1.5,
    paddingHorizontal: 3,
    ...center,
  },
  badgeText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' },
});

export default React.memo(GlassTabBar);