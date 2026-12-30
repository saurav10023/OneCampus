import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3, CalendarDays, CalendarRange, ChevronRight, Compass, Home, Layers, LayoutDashboard,
  LogOut, Megaphone, Menu, Moon, Search, Share2, Smartphone, Sun, X,
} from 'lucide-react-native';
import { Link, useLocation, useNavigate } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';
import BrandLogo from '@/components/BrandLogo';
import QuickSearchModal from '@/components/QuickSearchModal';
import SyncConflictsModal from '@/components/SyncConflictsModal';
import { Button, Modal as UiModal } from '@/components/Ui';
import {
  flushOfflineQueue,
  hasPendingOfflineChanges,
  useNetworkOffline,
  useOfflineQueue,
} from '@/lib/offlineQueue';
import { GlassBackdrop, GlassDivider, HAS_BLUR, glassTokens } from '@/components/Glass';
import { useTheme } from './ThemeToggle';

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/dashboard', label: 'Today', icon: LayoutDashboard, auth: true },
  { to: '/attendance', label: 'Attendance', icon: BarChart3, auth: true },
  { to: '/calendar', label: 'Calendar', icon: CalendarRange, auth: true },
  { to: '/timetable', label: 'Timetable', icon: CalendarDays, auth: true },
  { to: '/setups', label: 'Setups', icon: Layers, auth: true, group: 'more' },
  { to: '/shared', label: 'Shared Setups', icon: Share2, auth: true, group: 'more' },
  { to: '/cr-studio', label: 'CR Studio', icon: Megaphone, auth: true, group: 'more', bitOnly: true },
  { to: '/explore', label: 'Explore features', icon: Compass, group: 'more' },
];

const SECTIONS = [
  { key: 'main', title: 'Menu' },
  { key: 'more', title: 'More' },
];

const MODES = [
  { key: 'light', label: 'Light', icon: Sun },
  { key: 'dark', label: 'Dark', icon: Moon },
  { key: 'system', label: 'Auto', icon: Smartphone },
];

const MAX_DRAWER = 320;
const MAX_FONT_SCALE = 1.25;

const useThemeMode = () => {
  const { dark, mode, setMode } = useTheme();
  return { mode: mode || 'system', choose: setMode, dark: !!dark };
};

/* Sizes that adapt to the device */
const useResponsive = () => {
  const { width, height } = useWindowDimensions();
  const narrow = width < 370; // small phones
  const tiny = width < 340; // very small phones
  const tablet = Math.min(width, height) >= 600;
  const short = height < 560; // landscape / very short screens
  return {
    narrow,
    tablet,
    short,
    tall: height >= 780, // room for roomier menu items
    btn: tiny ? 36 : narrow ? 40 : tablet ? 48 : 42,
    logo: tiny ? 30 : narrow ? 34 : tablet ? 44 : 38,
    icon: tiny ? 19 : narrow ? 21 : tablet ? 24 : 22, // one size for all top-bar icons
    gap: tiny ? 4 : narrow ? 5 : tablet ? 10 : 8,
    pad: narrow ? 10 : tablet ? 24 : 14,
    drawerWidth: Math.min(MAX_DRAWER, width - (narrow ? 32 : 56)),
  };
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
    <Text allowFontScaling={false} style={{
        fontSize: size * 0.42, lineHeight: size * 0.56, fontWeight: '800', color: colors.brandFg,
        includeFontPadding: false, textAlign: 'center',
      }}>
      {(name?.charAt(0) || 'U').toUpperCase()}
    </Text>
  </View>
);

/* Flat surface: nothing is painted on top of icons, and no Android elevation artifacts */
const surface = (dark, pressed) => ({
  backgroundColor: dark
    ? pressed ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.10)'
    : pressed ? '#E8ECF3' : '#FFFFFF',
  borderWidth: 1,
  borderColor: dark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.10)',
});

const IconButton = ({ size, dark, label, onPress, children }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
    hitSlop={(44 - size) > 0 ? (44 - size) / 2 : 0}
    style={({ pressed }) => [
      styles.center,
      { width: size, height: size, borderRadius: size / 2 },
      surface(dark, pressed),
      pressed && styles.pressed,
    ]}
  >
    {children}
  </Pressable>
);

const Navbar = ({ context }) => {
  const { user, logout, loading } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const { mode, choose, dark } = useThemeMode();
  const insets = useSafeAreaInsets();
  const r = useResponsive();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [logoutPromptOpen, setLogoutPromptOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutErr, setLogoutErr] = useState('');
  const netOffline = useNetworkOffline();
  const queue = useOfflineQueue();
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
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [r.drawerWidth + insets.right + 32, 0],
  });
  const ThemeIcon = dark ? Sun : Moon;
  const overlay = dark ? 'rgba(0,0,0,0.6)' : 'rgba(15,23,42,0.32)';
  const well = dark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.05)';
  const panel = dark ? '#12151D' : '#F6F7FA'; // solid, so text stays readable over any screen
  const activeBg = dark ? 'rgba(255,255,255,0.16)' : colors.accentTint;
  const avatarBox = { width: r.btn, height: r.btn, borderRadius: r.btn / 2 };

  const brand = (
    <Link to="/" onPress={closeMenuImmediate} style={[styles.brand, { gap: r.narrow ? 7 : 9 }]}>
      <BrandLogo size={r.logo} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.1}
        style={[styles.brandText, { color: colors.ink, fontSize: r.narrow ? 16.5 : r.tablet ? 21 : 18.5 }]}
      >
        BitAttend
      </Text>
    </Link>
  );

  const profileCard = !loading && user ? (
    <Pressable
      onPress={() => go('/profile')}
      accessibilityRole="button"
      accessibilityLabel="Your account"
      style={({ pressed }) => [styles.profile, surface(dark, pressed)]}
    >
      <Avatar name={name} colors={colors} dark={dark} size={38} />
      <View style={styles.flex}>
        <Text numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.name, { color: colors.ink }]}>
          {name}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.role, { color: colors.muted }]}>{role}</Text>
      </View>
      <ChevronRight size={17} color={colors.muted} />
    </Pressable>
  ) : null;

  /* tile = compact two-column shortcut, otherwise a full-width row */
  const renderLink = (l, tile) => {
    const active = l.end ? pathname === l.to : pathname.startsWith(l.to);
    return (
      <Pressable
        key={l.to}
        onPress={() => go(l.to)}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [
          styles.item,
          tile ? styles.tile : styles.rowItem,
          r.tall && (tile ? styles.tileTall : styles.rowTall),
          tile || pressed ? surface(dark, pressed) : null,
          active && { backgroundColor: activeBg, borderColor: colors.accent },
        ]}
      >
        <View style={[styles.itemIcon, { backgroundColor: active ? colors.accent : well }]}>
          <l.icon size={19} color={active ? colors.onAccent : colors.body} strokeWidth={active ? 2.4 : 2} />
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={1.15}
          style={[styles.itemText, { color: active ? colors.ink : colors.body, fontWeight: active ? '700' : '600' }]}
        >
          {l.label}
        </Text>
        {tile ? null : <ChevronRight size={16} color={active ? colors.ink : colors.faint} />}
      </Pressable>
    );
  };

  const footer = (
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
              style={[styles.segmentBtn, active && surface(dark)]}
            >
              <m.icon size={16} color={tint} />
              <Text maxFontSizeMultiplier={1.15} style={[styles.segmentText, { color: tint }]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? null : user ? (
        <Pressable
          onPress={() => {
            closeMenu();
            if (hasPendingOfflineChanges()) {
              setLogoutErr('');
              setLogoutPromptOpen(true);
            } else {
              logout();
            }
          }}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cta, { backgroundColor: colors.badBg, opacity: pressed ? 0.75 : 1 }]}
        >
          <LogOut size={18} color={colors.badIcon} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ctaText, { color: colors.badIcon }]}>Log out</Text>
        </Pressable>
      ) : (
        <>
          <Pressable
            onPress={() => go('/register')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cta, { backgroundColor: pressed ? colors.accentPress : colors.accent }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ctaText, { color: colors.onAccent }]}>
              Create account
            </Text>
          </Pressable>
          <Pressable
            onPress={() => go('/login')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cta, surface(dark, pressed)]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ctaText, { color: colors.ink }]}>Log in</Text>
          </Pressable>
        </>
      )}
    </View>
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
            shadowOpacity: dark ? 0.55 : 0.08,
          },
        ]}
      >
        <View style={styles.barClip}>
          <GlassBackdrop light intensity={dark ? 70 : 80} />
        </View>
        <GlassDivider dark={dark} absolute />
        <View
          style={[
            styles.barRow,
            {
              minHeight: r.short ? 52 : r.tablet ? 70 : 62,
              paddingVertical: r.short ? 6 : 9,
              paddingLeft: r.pad + insets.left,
              paddingRight: r.pad + insets.right,
            },
          ]}
        >
          <View style={styles.brandBlock}>
            {brand}
            {context ? (
              <View style={[styles.ctx, { paddingLeft: r.logo + (r.narrow ? 7 : 9) }]}>
                <View style={[styles.ctxDot, { backgroundColor: colors.okSolid }]} />
                <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.ctxText, { color: colors.muted }]}>
                  {context}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={[styles.actions, { gap: r.gap }]}>
            <IconButton size={r.btn} dark={dark}
              onPress={() => setSearchOpen(true)}
              label="Quick search features">
              <Search size={r.icon} color={colors.ink} strokeWidth={2.2} />
            </IconButton>

            <IconButton size={r.btn} dark={dark}
              onPress={() => choose(dark ? 'light' : 'dark')}
              label={dark ? 'Use light theme' : 'Use dark theme'}>
              <ThemeIcon size={r.icon} color={colors.ink} strokeWidth={2.2} />
            </IconButton>

            {!loading && user ? (
              <Pressable
                onPress={() => go('/profile')}
                accessibilityRole="button"
                accessibilityLabel="Your account"
                hitSlop={4}
                style={({ pressed }) => [avatarBox, styles.center, pressed && styles.pressed]}
              >
                <Avatar name={name} colors={colors} dark={dark} size={r.btn - 4} />
              </Pressable>
            ) : null}

            <IconButton size={r.btn} dark={dark} onPress={openMenu} label="Open menu">
              <Menu size={r.icon} color={colors.ink} strokeWidth={2.2} />
            </IconButton>
          </View>
        </View>
      </View>

      {/* ----------------------------- Drawer ---------------------------- */}
      <Modal
        visible={open}
        transparent
        animationType="none"
        onRequestClose={closeMenu}
        statusBarTranslucent
        navigationBarTranslucent
        supportedOrientations={['portrait', 'landscape']}
      >
        <Animated.View style={[StyleSheet.absoluteFillObject, { backgroundColor: overlay, opacity: progress }]}>
          <Pressable style={styles.flex} onPress={closeMenu} accessibilityLabel="Close menu" />
        </Animated.View>

        {/* Full-height side bar, flush with the top, right and bottom edges */}
        <Animated.View
          style={[styles.drawerShell, { width: r.drawerWidth + insets.right, transform: [{ translateX }] }]}
        >
          <View
            style={[
              styles.drawer,
              {
                backgroundColor: panel,
                borderColor: g.hairline,
                shadowColor: g.shadow,
                paddingTop: insets.top + 10,
                paddingBottom: insets.bottom + 10,
                paddingRight: insets.right + 12,
              },
            ]}
          >
            {/* Header */}
            <View style={styles.drawerHead}>
              <View style={styles.flex}>{brand}</View>
              <IconButton size={38} dark={dark} onPress={closeMenu} label="Close menu">
                <X size={20} color={colors.ink} strokeWidth={2.2} />
              </IconButton>
            </View>

            {/* On short screens the profile and footer scroll with the links */}
            {r.short ? null : profileCard}

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.list}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {r.short ? profileCard : null}

              {SECTIONS.map((sec) => {
                const isGeneral = user?.campusMode === 'general';
                const links = NAV.filter((l) => (l.group || 'main') === sec.key && (!l.auth || user) && (!l.bitOnly || !isGeneral));
                if (!links.length) return null;
                const tiles = sec.key === 'main';
                return (
                  <View key={sec.key}>
                    <Text maxFontSizeMultiplier={1.15} style={[styles.sectionTitle, { color: colors.muted }]}>
                      {sec.title}
                    </Text>
                    <View style={tiles ? styles.grid : styles.stack}>
                      {links.map((l) => renderLink(l, tiles))}
                    </View>
                  </View>
                );
              })}

              {r.short ? footer : null}
            </ScrollView>

            {r.short ? null : (
              <>
                <GlassDivider dark={dark} style={styles.footDivider} />
                {footer}
              </>
            )}
          </View>
        </Animated.View>
      </Modal>

      <QuickSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <SyncConflictsModal />

      <UiModal
        open={logoutPromptOpen}
        onClose={() => !logoutBusy && setLogoutPromptOpen(false)}
        title="Unsynced offline changes"
        footer={
          <View style={{ gap: 8, width: '100%' }}>
            {!netOffline ? (
              <Button
                variant="primary"
                loading={logoutBusy}
                onPress={async () => {
                  setLogoutBusy(true);
                  setLogoutErr('');
                  try {
                    const res = await flushOfflineQueue();
                    if (res?.remaining > 0 || hasPendingOfflineChanges()) {
                      setLogoutErr('Some changes could not sync yet. You can keep them saved or discard them.');
                      setLogoutBusy(false);
                      return;
                    }
                    setLogoutPromptOpen(false);
                    await logout({ preserveOfflineData: true });
                  } catch {
                    setLogoutErr('Sync failed. Try again or keep changes saved on this device.');
                  } finally {
                    setLogoutBusy(false);
                  }
                }}
              >
                Sync now & Log out
              </Button>
            ) : null}
            <Button
              variant={netOffline ? 'primary' : 'soft'}
              disabled={logoutBusy}
              onPress={async () => {
                setLogoutBusy(true);
                setLogoutErr('');
                try {
                  setLogoutPromptOpen(false);
                  await logout({ preserveOfflineData: true });
                } finally {
                  setLogoutBusy(false);
                }
              }}
            >
              Keep saved & Log out
            </Button>
            <Button
              variant="dangerSoft"
              disabled={logoutBusy}
              onPress={async () => {
                setLogoutBusy(true);
                setLogoutErr('');
                try {
                  setLogoutPromptOpen(false);
                  await logout({ preserveOfflineData: false });
                } finally {
                  setLogoutBusy(false);
                }
              }}
            >
              Discard & Log out
            </Button>
          </View>
        }
      >
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 13.5, lineHeight: 20, color: colors.ink }}>
            You have {queue.count} offline {queue.count === 1 ? 'change' : 'changes'} waiting to sync with the server.
          </Text>
          <Text style={{ fontSize: 12.5, lineHeight: 18, color: colors.muted }}>
            If you choose Keep saved, your changes stay linked to your account on this device and will sync automatically next time you log in while online.
          </Text>
          {logoutErr ? (
            <Text style={{ fontSize: 12.5, lineHeight: 18, color: colors.danger }}>{logoutErr}</Text>
          ) : null}
        </View>
      </UiModal>
    </>
  );
};

const row = { flexDirection: 'row', alignItems: 'center' };

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.94 }] },

  bar: { zIndex: 10, elevation: 4, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  barClip: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  barRow: { ...row, justifyContent: 'space-between', gap: 8 },
  brandBlock: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  brand: { ...row },
  brandText: { flexShrink: 1, fontWeight: '800', letterSpacing: -0.6 },
  ctx: { ...row, gap: 6, marginTop: -2 },
  ctxDot: { width: 6, height: 6, borderRadius: 3 },
  ctxText: { flexShrink: 1, fontSize: 11.5, fontWeight: '600' },
  actions: { ...row, flexShrink: 0, paddingVertical: 2 },

  drawerShell: { position: 'absolute', top: 0, right: 0, bottom: 0 },
  drawer: {
    flex: 1, paddingLeft: 12, borderLeftWidth: 1,
    borderTopLeftRadius: 28, borderBottomLeftRadius: 28,
    shadowOpacity: 0.25, shadowRadius: 24, shadowOffset: { width: -6, height: 0 }, elevation: 16,
  },
  drawerHead: { ...row, gap: 8, paddingLeft: 4, paddingBottom: 10 },
  profile: { ...row, gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 16 },
  name: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  role: { marginTop: 1, fontSize: 12, fontWeight: '500', textTransform: 'capitalize' },

  scroll: { flex: 1 },
  list: { paddingBottom: 8 },
  sectionTitle: {
    fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase',
    paddingHorizontal: 6, paddingTop: 10, paddingBottom: 6,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stack: { gap: 2 },
  item: { ...row, borderRadius: 14, borderWidth: 1, borderColor: 'transparent' },
  tile: { flexBasis: '47%', flexGrow: 1, minHeight: 50, gap: 7, paddingLeft: 7, paddingRight: 6 },
  rowItem: { minHeight: 46, gap: 10, paddingLeft: 7, paddingRight: 10 },
  tileTall: { minHeight: 56 },
  rowTall: { minHeight: 52 },
  itemIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  itemText: { flex: 1, fontSize: 14 },

  footDivider: { marginHorizontal: -2 },
  foot: { gap: 6, paddingTop: 8 },
  segment: { flexDirection: 'row', padding: 3, gap: 3, borderRadius: 999, borderWidth: 1 },
  segmentBtn: {
    ...row, justifyContent: 'center', flex: 1, gap: 5, height: 36,
    borderRadius: 999, borderWidth: 1, borderColor: 'transparent',
  },
  segmentText: { fontSize: 12, fontWeight: '600' },
  cta: { ...row, justifyContent: 'center', gap: 8, height: 44, borderRadius: 14 },
  ctaText: { fontSize: 14, fontWeight: '700' },
});

export default Navbar;