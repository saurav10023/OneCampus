import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3, CalendarDays, CalendarRange, ChevronRight, Home, Layers, LayoutDashboard,
  LogOut, Megaphone, Menu, Moon, Smartphone, Sun, X,
} from 'lucide-react-native';
import { Link, useLocation, useNavigate } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens, RADII } from '@/styles/darkTheme';
import BrandLogo from '@/components/BrandLogo';
import {
  GlassBackdrop, GlassButton, GlassDivider, GlassSheen, HAS_BLUR, glassSurface, glassTokens,
} from '@/components/Glass';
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

/* -------- Theme mode: one shared store for every mounted Navbar -------- */
let storeMode = null;
let loadStarted = false;
let pendingDark = null;
const listeners = new Set();

const setStoreMode = (next) => {
  storeMode = next;
  listeners.forEach((l) => l());
};

const subscribe = (listener) => {
  listeners.add(listener);
  if (!loadStarted) {
    loadStarted = true;
    AsyncStorage.getItem(MODE_KEY)
      .then((saved) => setStoreMode(saved || 'system'))
      .catch(() => setStoreMode('system'));
  }
  return () => listeners.delete(listener);
};

const getMode = () => storeMode;

const useThemeMode = () => {
  const system = useColorScheme();
  const { dark, toggle, setDark } = useTheme();
  const mode = useSyncExternalStore(subscribe, getMode, getMode);
  const isDark = !!dark;

  useEffect(() => {
    if (!mode) return;
    const want = mode === 'system' ? system === 'dark' : mode === 'dark';
    if (want === isDark) {
      pendingDark = null;
      return;
    }
    if (pendingDark === want) return;
    pendingDark = want;
    if (typeof setDark === 'function') setDark(want);
    else toggle();
  }, [mode, system, isDark]);

  const choose = useCallback((next) => {
    pendingDark = null;
    setStoreMode(next);
    AsyncStorage.setItem(MODE_KEY, next).catch(() => {});
  }, []);

  return { mode, choose, dark: isDark };
};

/* ------------------------------- Pieces -------------------------------- */
const Avatar = ({ name, colors, dark, size }) => (
  <View
    style={[
      styles.center,
      {
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.brandBg,
        borderWidth: 1.5,
        borderColor: dark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.95)',
      },
    ]}
  >
    <Text style={{ fontSize: size * 0.42, fontWeight: '700', color: colors.brandFg }}>
      {(name?.charAt(0) || 'U').toUpperCase()}
    </Text>
  </View>
);

const Navbar = ({ context }) => {
  const { user, logout, loading } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const { mode, choose, dark } = useThemeMode();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const g = glassTokens(dark);

  const animate = useCallback(
    (toValue, done) =>
      Animated.timing(progress, { toValue, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true })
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
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [WIDTH + 20, 0] });
  const ThemeIcon = dark ? Sun : Moon;
  const overlay = dark ? 'rgba(0,0,0,0.38)' : 'rgba(15,23,42,0.16)';

  const brand = (
    <Link to="/" onPress={closeMenu} style={styles.brand}>
      <BrandLogo size={28} />
      <Text style={[styles.brandText, { color: colors.ink }]}>BitAttend</Text>
    </Link>
  );

  return (
    <>
      {/* ------------------------------ Bar ------------------------------ */}
      <View
        style={[
          styles.bar,
          {
            paddingTop: insets.top,
            backgroundColor: HAS_BLUR ? 'transparent' : g.solid,
            shadowColor: g.shadow,
            shadowOpacity: dark ? 0.6 : 0.08,
          },
        ]}
      >
        <View style={styles.barClip}>
          <GlassBackdrop light intensity={dark ? 70 : 80} />
        </View>
        <GlassDivider dark={dark} absolute />
        <View style={styles.barRow}>
          <View style={styles.shrink}>
            {brand}
            {context ? (
              <View style={styles.ctx}>
                <View style={[styles.ctxDot, { backgroundColor: colors.okSolid }]} />
                <Text numberOfLines={1} style={[styles.ctxText, { color: colors.muted }]}>{context}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.actions}>
            <GlassButton
              round
              onPress={() => choose(dark ? 'light' : 'dark')}
              label={dark ? 'Use light theme' : 'Use dark theme'}
              style={styles.iconBtn}
            >
              <ThemeIcon size={18} color={colors.ink} strokeWidth={2.2} />
            </GlassButton>

            {!loading && user ? (
              <Pressable
                onPress={() => go('/profile')}
                accessibilityRole="button"
                accessibilityLabel="Your account"
                hitSlop={4}
                style={({ pressed }) => [styles.iconBtn, styles.center, pressed && { transform: [{ scale: 0.94 }] }]}
              >
                <Avatar name={name} colors={colors} dark={dark} size={34} />
              </Pressable>
            ) : null}

            <GlassButton round onPress={openMenu} label="Open menu" style={styles.iconBtn}>
              <Menu size={20} color={colors.ink} strokeWidth={2.2} />
            </GlassButton>
          </View>
        </View>
      </View>

      {/* ----------------------------- Drawer ---------------------------- */}
      <Modal visible={open} transparent animationType="none" onRequestClose={closeMenu} statusBarTranslucent>
        <Animated.View style={[StyleSheet.absoluteFillObject, { backgroundColor: overlay, opacity: progress }]}>
          <Pressable style={styles.flex} onPress={closeMenu} accessibilityLabel="Close menu" />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawerShell,
            {
              top: insets.top + 8,
              bottom: Math.max(8, insets.bottom),
              transform: [{ translateX }],
              shadowColor: g.shadow,
            },
          ]}
        >
          <View
            style={[
              styles.drawer,
              {
                backgroundColor: HAS_BLUR ? 'transparent' : g.solid,
                borderTopColor: g.edgeTop,
                borderLeftColor: g.edgeSide,
                borderRightColor: g.edgeSide,
                borderBottomColor: g.edgeBottom,
              },
            ]}
          >
            <GlassBackdrop light intensity={dark ? 80 : 90} />

            <View style={styles.drawerHead}>
              {!loading && user ? (
                <Pressable
                  onPress={() => go('/profile')}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.profile, glassSurface(dark, { pressed, shadow: false })]}
                >
                  <GlassSheen dark={dark} />
                  <Avatar name={name} colors={colors} dark={dark} size={40} />
                  <View style={styles.flex}>
                    <Text numberOfLines={1} style={[styles.name, { color: colors.ink }]}>{name}</Text>
                    <Text style={[styles.role, { color: colors.muted }]}>{role}</Text>
                  </View>
                  <ChevronRight size={15} color={colors.faint} />
                </Pressable>
              ) : (
                <View style={styles.flex}>{brand}</View>
              )}
              <GlassButton round onPress={closeMenu} label="Close menu" style={styles.iconBtn}>
                <X size={18} color={colors.ink} strokeWidth={2.2} />
              </GlassButton>
            </View>

            <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
              {NAV.filter((l) => !l.auth || user).map((l) => {
                const active = l.end ? pathname === l.to : pathname.startsWith(l.to);
                const tint = active ? colors.ink : colors.body;
                return (
                  <Pressable
                    key={l.to}
                    onPress={() => go(l.to)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={({ pressed }) => [
                      styles.item,
                      active
                        ? glassSurface(dark, { strong: true, shadow: false })
                        : pressed
                          ? glassSurface(dark, { shadow: false })
                          : null,
                    ]}
                  >
                    {active ? <GlassSheen dark={dark} /> : null}
                    <l.icon size={19} color={tint} strokeWidth={active ? 2.4 : 2} />
                    <Text style={[styles.itemText, { color: tint, fontWeight: active ? '700' : '500' }]}>{l.label}</Text>
                    {active ? <View style={[styles.dot, { backgroundColor: colors.accent }]} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>

            <GlassDivider dark={dark} style={styles.footDivider} />
            <View style={styles.foot}>
              <View
                style={[
                  styles.segment,
                  { backgroundColor: dark ? 'rgba(0,0,0,0.22)' : 'rgba(15,23,42,0.05)', borderColor: g.hairline },
                ]}
              >
                {MODES.map((m) => {
                  const active = mode === m.key;
                  const tint = active ? colors.ink : colors.muted;
                  return (
                    <Pressable
                      key={m.key}
                      onPress={() => choose(m.key)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[styles.segmentBtn, active && glassSurface(dark, { strong: true })]}
                    >
                      {active ? <GlassSheen dark={dark} /> : null}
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
                  style={({ pressed }) => [styles.cta, { backgroundColor: pressed ? colors.badBg : 'transparent' }]}
                >
                  <LogOut size={17} color={colors.badIcon} />
                  <Text style={[styles.ctaText, { color: colors.badIcon }]}>Log out</Text>
                </Pressable>
              ) : (
                <>
                  <Pressable
                    onPress={() => go('/register')}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.cta, { backgroundColor: pressed ? colors.accentPress : colors.accent }]}
                  >
                    <Text style={[styles.ctaText, { color: colors.onAccent }]}>Create account</Text>
                  </Pressable>
                  <GlassButton onPress={() => go('/login')} style={styles.cta}>
                    <Text style={[styles.ctaText, { color: colors.ink }]}>Log in</Text>
                  </GlassButton>
                </>
              )}
            </View>
          </View>
        </Animated.View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },

  bar: {
    zIndex: 10,
    shadowRadius: 16, shadowOffset: { width: 0, height: 6 },
  },
  barClip: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  barRow: {
    minHeight: 58, paddingTop: 8, paddingBottom: 10, paddingLeft: 18, paddingRight: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandText: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4 },
  ctx: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 36, marginTop: -1 },
  ctxDot: { width: 6, height: 6, borderRadius: 3 },
  ctxText: { fontSize: 11, fontWeight: '500' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: 20 },

  /* Floating glass sheet, inset from the edges like iOS */
  drawerShell: {
    position: 'absolute', right: 8, width: '84%', maxWidth: WIDTH,
    borderRadius: 28,
    shadowOpacity: 0.3, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12,
  },
  drawer: { flex: 1, borderRadius: 28, borderWidth: 1, overflow: 'hidden', paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12 },
  drawerHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 14 },
  profile: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10,
    padding: 8, borderRadius: 18, overflow: 'hidden',
  },
  name: { fontSize: 15, fontWeight: '700' },
  role: { fontSize: 12, textTransform: 'capitalize' },

  list: { gap: 4, paddingBottom: 12 },
  item: {
    height: 46, borderRadius: 14, borderWidth: 1, borderColor: 'transparent', overflow: 'hidden',
    paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 14,
  },
  itemText: { flex: 1, fontSize: 15 },
  dot: { width: 6, height: 6, borderRadius: 3 },

  footDivider: { marginHorizontal: -4 },
  foot: { gap: 8, paddingTop: 12 },
  segment: { flexDirection: 'row', padding: 3, gap: 3, borderRadius: 14, borderWidth: 1 },
  segmentBtn: {
    flex: 1, height: 34, borderRadius: 11, borderWidth: 1, borderColor: 'transparent', overflow: 'hidden',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
  },
  segmentText: { fontSize: 12, fontWeight: '600' },
  cta: { height: 46, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { fontSize: 14, fontWeight: '700' },
});

export default Navbar;