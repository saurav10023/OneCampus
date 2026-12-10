import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3, CalendarDays, CalendarRange, ChevronRight, Home, Layers, LayoutDashboard,
  LogOut, Megaphone, Menu, Moon, Smartphone, Sun, X,
} from 'lucide-react-native';
import { Link, useLocation, useNavigate } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';
import BrandLogo from '@/components/BrandLogo';
import { useTheme } from './ThemeToggle';

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/dashboard', label: 'Today', icon: LayoutDashboard, auth: true },
  { to: '/attendance', label: 'Attendance', icon: BarChart3, auth: true },
  { to: '/calendar', label: 'Calendar', icon: CalendarRange, auth: true },
  { to: '/timetable', label: 'Timetable', icon: CalendarDays, auth: true },
  { to: '/setups', label: 'Setups', icon: Layers, auth: true },
  { to: '/cr-studio', label: 'CR Studio', icon: Megaphone, auth: true },
];

const MODES = [
  { key: 'light', label: 'Light', icon: Sun },
  { key: 'dark', label: 'Dark', icon: Moon },
  { key: 'system', label: 'Auto', icon: Smartphone },
];

const MODE_KEY = 'bitattend.themeMode';
const WIDTH = 304;

/** Follows the device theme until the user picks Light or Dark. */
const useThemeMode = () => {
  const system = useColorScheme();
  const { dark, toggle } = useTheme();
  const [mode, setMode] = useState(null); // null while loading

  useEffect(() => {
    AsyncStorage.getItem(MODE_KEY)
      .then((saved) => setMode(saved || 'system'))
      .catch(() => setMode('system'));
  }, []);

  useEffect(() => {
    if (!mode) return;
    const wantDark = mode === 'system' ? system === 'dark' : mode === 'dark';
    if (wantDark !== !!dark) toggle();
    // toggle is left out on purpose: it may change on every render
  }, [mode, system, dark]);

  const choose = (next) => {
    setMode(next);
    AsyncStorage.setItem(MODE_KEY, next).catch(() => {});
  };

  return { mode, choose, dark: !!dark };
};

const IconButton = ({ onPress, label, colors, children }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
    hitSlop={4}
    style={({ pressed }) => [styles.iconBtn, pressed && { backgroundColor: colors.inset }]}
  >
    {children}
  </Pressable>
);

const Avatar = ({ name, colors, size }) => (
  <View style={[styles.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.brandBg }]}>
    <Text style={{ fontSize: size * 0.42, fontWeight: '700', color: colors.brandFg }}>
      {(name?.charAt(0) || 'U').toUpperCase()}
    </Text>
  </View>
);

const Navbar = () => {
  const { user, logout, loading } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const { mode, choose, dark } = useThemeMode();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  const animate = useCallback(
    (toValue, done) =>
      Animated.timing(progress, { toValue, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true })
        .start(done),
    [progress],
  );
  const openMenu = () => {
    setOpen(true);
    animate(1);
  };
  const closeMenu = useCallback(() => animate(0, ({ finished }) => finished && setOpen(false)), [animate]);

  useEffect(() => {
    if (open) closeMenu();
  }, [pathname]);

  const go = (to) => {
    closeMenu();
    navigate(to);
  };

  const name = user?.displayName || user?.fullName || user?.username || user?.email || 'Student';
  const role = user?.role === 'admin' || user?.role === 'moderator' ? user.role : 'student';
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [WIDTH, 0] });
  const ThemeIcon = dark ? Sun : Moon;
  const brand = (
    <Link to="/" onPress={closeMenu} style={styles.brand}>
      <BrandLogo size={28} />
      <Text style={[styles.brandText, { color: colors.ink }]}>BitAttend</Text>
    </Link>
  );

  return (
    <>
      <View style={[styles.bar, { paddingTop: insets.top, backgroundColor: colors.surface, borderBottomColor: colors.line }]}>
        <View style={styles.barRow}>
          {brand}
          <View style={styles.actions}>
            <IconButton colors={colors} onPress={() => choose(dark ? 'light' : 'dark')} label={dark ? 'Use light theme' : 'Use dark theme'}>
              <ThemeIcon size={19} color={colors.ink} />
            </IconButton>
            {!loading && user ? (
              <IconButton colors={colors} onPress={() => go('/profile')} label="Your account">
                <Avatar name={name} colors={colors} size={30} />
              </IconButton>
            ) : null}
            <IconButton colors={colors} onPress={openMenu} label="Open menu">
              <Menu size={21} color={colors.ink} />
            </IconButton>
          </View>
        </View>
      </View>

      <Modal visible={open} transparent animationType="none" onRequestClose={closeMenu} statusBarTranslucent>
        <Animated.View style={[StyleSheet.absoluteFillObject, { backgroundColor: colors.overlay, opacity: progress }]}>
          <Pressable style={styles.flex} onPress={closeMenu} accessibilityLabel="Close menu" />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawer,
            {
              backgroundColor: colors.surface,
              paddingTop: insets.top + 10,
              paddingBottom: Math.max(14, insets.bottom),
              transform: [{ translateX }],
            },
          ]}
        >
          <View style={styles.drawerHead}>
            {!loading && user ? (
              <Pressable onPress={() => go('/profile')} accessibilityRole="button" style={styles.profile}>
                <Avatar name={name} colors={colors} size={40} />
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={[styles.name, { color: colors.ink }]}>{name}</Text>
                  <Text style={[styles.role, { color: colors.muted }]}>{role}</Text>
                </View>
                <ChevronRight size={15} color={colors.faint} />
              </Pressable>
            ) : (
              <View style={styles.flex}>{brand}</View>
            )}
            <IconButton colors={colors} onPress={closeMenu} label="Close menu">
              <X size={19} color={colors.muted} />
            </IconButton>
          </View>

          <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            {NAV.filter((l) => !l.auth || user).map((l) => {
              const active = l.end ? pathname === l.to : pathname.startsWith(l.to);
              const tint = active ? colors.brandFg : colors.body;
              return (
                <Pressable
                  key={l.to}
                  onPress={() => go(l.to)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    styles.item,
                    { backgroundColor: active ? colors.brandBg : pressed ? colors.inset : 'transparent' },
                  ]}
                >
                  <l.icon size={19} color={tint} strokeWidth={active ? 2.4 : 2} />
                  <Text style={[styles.itemText, { color: tint, fontWeight: active ? '700' : '500' }]}>{l.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.foot}>
            <View style={[styles.segment, { backgroundColor: colors.inset }]}>
              {MODES.map((m) => {
                const active = mode === m.key;
                const tint = active ? colors.ink : colors.muted;
                return (
                  <Pressable
                    key={m.key}
                    onPress={() => choose(m.key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.segmentBtn, active && { backgroundColor: colors.surface }]}
                  >
                    <m.icon size={14} color={tint} />
                    <Text style={[styles.segmentText, { color: tint }]}>{m.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {loading ? null : user ? (
              <Pressable
                onPress={() => {
                  closeMenu();
                  logout();
                }}
                accessibilityRole="button"
                style={styles.cta}
              >
                <LogOut size={17} color={colors.badIcon} />
                <Text style={[styles.ctaText, { color: colors.badIcon }]}>Log out</Text>
              </Pressable>
            ) : (
              <>
                <Pressable onPress={() => go('/register')} accessibilityRole="button" style={[styles.cta, { backgroundColor: colors.accent }]}>
                  <Text style={[styles.ctaText, { color: '#FFFFFF' }]}>Create account</Text>
                </Pressable>
                <Pressable onPress={() => go('/login')} accessibilityRole="button" style={styles.cta}>
                  <Text style={[styles.ctaText, { color: colors.ink }]}>Log in</Text>
                </Pressable>
              </>
            )}
          </View>
        </Animated.View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  bar: { borderBottomWidth: StyleSheet.hairlineWidth },
  barRow: { height: 52, paddingLeft: 16, paddingRight: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandText: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  drawer: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '84%', maxWidth: WIDTH, borderTopLeftRadius: 24, borderBottomLeftRadius: 24, paddingHorizontal: 12 },
  drawerHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 12 },
  profile: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 4 },
  name: { fontSize: 15, fontWeight: '700' },
  role: { fontSize: 12, textTransform: 'capitalize' },
  list: { gap: 2, paddingBottom: 12 },
  item: { height: 44, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  itemText: { fontSize: 15 },
  foot: { gap: 6, paddingTop: 8 },
  segment: { flexDirection: 'row', padding: 3, gap: 3, borderRadius: 13 },
  segmentBtn: { flex: 1, height: 34, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  segmentText: { fontSize: 12, fontWeight: '600' },
  cta: { height: 44, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { fontSize: 14, fontWeight: '700' },
});

export default Navbar;