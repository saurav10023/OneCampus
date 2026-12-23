import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3, CalendarDays, CalendarRange, ChevronRight, Home, Layers, LayoutDashboard,
  LogOut, Megaphone, Menu, Moon, Smartphone, Sun, X,
} from 'lucide-react-native';
import { Link, useLocation, useNavigate } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';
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

const WIDTH = 304;

const useThemeMode = () => {
  const { dark, mode, setMode } = useTheme();
  return { mode: mode || 'system', choose: setMode, dark: !!dark };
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
  const closeMenu = useCallback(() => {
    if (!open) return;
    animate(0, () => setOpen(false));
  }, [animate, open]);
  const closeMenuImmediate = useCallback(() => {
    if (open) setOpen(false);
    progress.setValue(0);
  }, [open, progress]);

  const prevPathRef = useRef(pathname);
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      if (open) closeMenuImmediate();
    }
  }, [pathname, open, closeMenuImmediate]);

  const go = (to) => {
    closeMenuImmediate();
    navigate(to);
  };

  const name = user?.displayName || user?.fullName || user?.username || user?.email || 'Student';
  const role = user?.role === 'admin' || user?.role === 'moderator' ? user.role : 'student';
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [WIDTH + 20, 0] });
  const ThemeIcon = dark ? Sun : Moon;
  const overlay = dark ? 'rgba(0,0,0,0.48)' : 'rgba(15,23,42,0.22)';
  const well = dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)';

  const brand = (
    <Link to="/" onPress={closeMenuImmediate} style={styles.brand}>
      <BrandLogo size={30} />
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
              radius={14}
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
                style={({ pressed }) => [styles.avatarBtn, styles.center, pressed && styles.pressed]}
              >
                <Avatar name={name} colors={colors} dark={dark} size={36} />
              </Pressable>
            ) : null}

            <GlassButton radius={14} onPress={openMenu} label="Open menu" style={styles.iconBtn}>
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

            {/* Header */}
            <View style={styles.drawerHead}>
              <View style={styles.flex}>{brand}</View>
              <GlassButton round onPress={closeMenu} label="Close menu" style={styles.iconBtn}>
                <X size={18} color={colors.ink} strokeWidth={2.2} />
              </GlassButton>
            </View>

            {/* Profile card */}
            {!loading && user ? (
              <Pressable
                onPress={() => go('/profile')}
                accessibilityRole="button"
                accessibilityLabel="Your account"
                style={({ pressed }) => [styles.profile, glassSurface(dark, { pressed, strong: true, shadow: false })]}
              >
                <GlassSheen dark={dark} />
                <Avatar name={name} colors={colors} dark={dark} size={44} />
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={[styles.name, { color: colors.ink }]}>{name}</Text>
                  <View style={[styles.rolePill, { backgroundColor: colors.brandBg }]}>
                    <Text style={[styles.role, { color: colors.brandFg }]}>{role}</Text>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.muted} />
              </Pressable>
            ) : null}

            {/* Links */}
            <ScrollView style={styles.flex} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
              {NAV.filter((l) => !l.auth || user).map((l) => {
                const active = l.end ? pathname === l.to : pathname.startsWith(l.to);
                return (
                  <React.Fragment key={l.to}>
                    {l.to === '/setups' ? <GlassDivider dark={dark} style={styles.groupDivider} /> : null}
                    <Pressable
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
                      <View style={[styles.itemIcon, { backgroundColor: active ? colors.accent : well }]}>
                        <l.icon size={18} color={active ? colors.onAccent : colors.body} strokeWidth={active ? 2.4 : 2} />
                      </View>
                      <Text style={[styles.itemText, { color: active ? colors.ink : colors.body, fontWeight: active ? '700' : '500' }]}>
                        {l.label}
                      </Text>
                      <ChevronRight size={15} color={active ? colors.ink : colors.faint} />
                    </Pressable>
                  </React.Fragment>
                );
              })}
            </ScrollView>

            {/* Theme + account actions */}
            <GlassDivider dark={dark} style={styles.footDivider} />
            <View style={styles.foot}>
              <View style={[styles.segment, { backgroundColor: well, borderColor: g.hairline }]}>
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
                  style={({ pressed }) => [styles.cta, { backgroundColor: colors.badBg, opacity: pressed ? 0.75 : 1 }]}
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

const row = { flexDirection: 'row', alignItems: 'center' };

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.94 }] },

  bar: { zIndex: 10, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  barClip: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  barRow: { ...row, justifyContent: 'space-between', gap: 10, minHeight: 62, paddingVertical: 9, paddingLeft: 16, paddingRight: 12 },
  brand: { ...row, gap: 9 },
  brandText: { fontSize: 18, fontWeight: '800', letterSpacing: -0.5 },
  ctx: { ...row, gap: 6, paddingLeft: 39, marginTop: -2 },
  ctxDot: { width: 6, height: 6, borderRadius: 3 },
  ctxText: { flexShrink: 1, fontSize: 11.5, fontWeight: '500' },
  actions: { ...row, gap: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: 14 },
  avatarBtn: { width: 40, height: 40, borderRadius: 20 },

  drawerShell: {
    position: 'absolute', right: 8, width: '84%', maxWidth: WIDTH, borderRadius: 28,
    shadowOpacity: 0.3, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12,
  },
  drawer: { flex: 1, borderRadius: 28, borderWidth: 1, overflow: 'hidden', padding: 12 },
  drawerHead: { ...row, gap: 8, paddingLeft: 6, paddingBottom: 12 },
  profile: { ...row, gap: 12, padding: 12, marginBottom: 12, borderRadius: 20, overflow: 'hidden' },
  name: { fontSize: 15.5, fontWeight: '700' },
  rolePill: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  role: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },

  list: { gap: 2, paddingBottom: 10 },
  groupDivider: { marginVertical: 6, marginHorizontal: 8 },
  item: {
    ...row, gap: 12, minHeight: 48, paddingLeft: 8, paddingRight: 12,
    borderRadius: 16, borderWidth: 1, borderColor: 'transparent', overflow: 'hidden',
  },
  itemIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  itemText: { flex: 1, fontSize: 15 },

  footDivider: { marginHorizontal: -4 },
  foot: { gap: 8, paddingTop: 12 },
  segment: { flexDirection: 'row', padding: 3, gap: 3, borderRadius: 16, borderWidth: 1 },
  segmentBtn: {
    ...row, justifyContent: 'center', flex: 1, gap: 5, height: 38,
    borderRadius: 13, borderWidth: 1, borderColor: 'transparent', overflow: 'hidden',
  },
  segmentText: { fontSize: 12, fontWeight: '600' },
  cta: { ...row, justifyContent: 'center', gap: 8, height: 48, borderRadius: 16 },
  ctaText: { fontSize: 14, fontWeight: '700' },
});

export default Navbar;