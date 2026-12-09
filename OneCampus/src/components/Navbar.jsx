import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  GraduationCap,
  Home,
  Layers,
  LayoutDashboard,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Sun,
  User,
  UserPlus,
  X,
} from 'lucide-react-native';
import { Link, useLocation, useNavigate } from '@/lib/router';
import { useAuth } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';
import ThemeToggle, { useTheme } from './ThemeToggle';

const NAV = [
  { to: '/', label: 'Home', hint: 'Back to the start', icon: Home, end: true },
  { to: '/dashboard', label: 'Today', hint: "Mark today's classes", icon: LayoutDashboard, auth: true },
  { to: '/attendance', label: 'Attendance', hint: 'Percentages and bunk calculator', icon: BarChart3, auth: true },
  { to: '/calendar', label: 'Calendar', hint: 'Holidays, exams and events', icon: CalendarRange, auth: true },
  { to: '/timetable', label: 'Timetable', hint: 'Weekly classes', icon: CalendarDays, auth: true },
  { to: '/setups', label: 'Setups', hint: 'Subjects, calendar, official sync', icon: Layers, auth: true },
  { to: '/cr-studio', label: 'CR Studio', hint: 'Publish your class timetable', icon: Megaphone, auth: true },
];

const DRAWER_WIDTH = 340;
const ANIM_MS = 240;

/* ---------- small building blocks ---------- */

const Brand = ({ onPress }) => {
  const { colors } = useThemeTokens();
  return (
    <Link to="/" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 10,
          backgroundColor: colors.accent,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <GraduationCap size={18} color="#FFFFFF" strokeWidth={2.2} />
      </View>
      <Text style={{ fontSize: 18, fontWeight: '700', letterSpacing: -0.4, color: colors.ink }}>OneCampus</Text>
    </Link>
  );
};

const Avatar = ({ name, size = 36, fontSize = 13 }) => {
  const { colors } = useThemeTokens();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.brandBg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize, fontWeight: '700', color: colors.brandFg, textTransform: 'uppercase' }}>
        {name?.charAt(0) || 'U'}
      </Text>
    </View>
  );
};

const IconButton = ({ onPress, label, children }) => {
  const { colors } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.line : colors.inset,
      })}
    >
      {children}
    </Pressable>
  );
};

const SectionLabel = ({ children }) => {
  const { colors } = useThemeTokens();
  return (
    <Text
      style={{
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        color: colors.muted,
        paddingHorizontal: 8,
        marginBottom: 6,
      }}
    >
      {children}
    </Text>
  );
};

const NavItem = ({ item, active, onPress }) => {
  const { colors } = useThemeTokens();
  const Icon = item.icon;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 10,
        paddingVertical: 10,
        borderRadius: 14,
        backgroundColor: active ? colors.brandBg : pressed ? colors.inset : 'transparent',
      })}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 11,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: active ? colors.accent : colors.inset,
        }}
      >
        <Icon size={18} color={active ? '#FFFFFF' : colors.body} strokeWidth={active ? 2.3 : 2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: active ? '700' : '600', color: active ? colors.brandFg : colors.ink }}>
          {item.label}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>
          {item.hint}
        </Text>
      </View>
      <ChevronRight size={16} color={active ? colors.brandDot : colors.faint} />
    </Pressable>
  );
};

const ActionRow = ({ icon, label, onPress, color, right }) => {
  const { colors } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 12,
        height: 48,
        borderRadius: 12,
        backgroundColor: pressed ? colors.inset : 'transparent',
      })}
    >
      {icon}
      <Text style={{ flex: 1, fontSize: 14.5, fontWeight: '500', color: color || colors.ink }}>{label}</Text>
      {right}
    </Pressable>
  );
};

/* ---------- navbar ---------- */

const Navbar = () => {
  const { user, logout, loading: authLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const { dark, toggle: toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();

  const [mounted, setMounted] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  const openMenu = useCallback(() => {
    setMounted(true);
    Animated.timing(progress, {
      toValue: 1,
      duration: ANIM_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress]);

  const closeMenu = useCallback(() => {
    Animated.timing(progress, {
      toValue: 0,
      duration: ANIM_MS - 40,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => finished && setMounted(false));
  }, [progress]);

  const links = NAV.filter((l) => !l.auth || user);
  const displayName = user?.displayName || user?.fullName || user?.username || user?.email || 'Student';
  const isStaff = user?.role === 'admin' || user?.role === 'moderator';
  const isActive = (l) => (l.end ? location.pathname === '/' : location.pathname.startsWith(l.to));
  const onProfile = location.pathname === '/profile';

  useEffect(() => {
    if (mounted) closeMenu();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const go = (to) => {
    closeMenu();
    navigate(to);
  };

  const handleLogout = async () => {
    closeMenu();
    await logout();
  };

  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [DRAWER_WIDTH, 0] });

  return (
    <>
      {/* Top app bar */}
      <View
        style={{
          paddingTop: insets.top,
          backgroundColor: colors.surface,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.line,
        }}
      >
        <View
          style={{
            height: 56,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Brand onPress={closeMenu} />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ThemeToggle />
            {!authLoading && user && (
              <Link
                to="/profile"
                accessibilityLabel="Your account"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 2,
                  borderColor: onProfile ? colors.brandRing : 'transparent',
                }}
              >
                <Avatar name={displayName} size={32} fontSize={13} />
              </Link>
            )}
            <IconButton onPress={mounted ? closeMenu : openMenu} label={mounted ? 'Close menu' : 'Open menu'}>
              <Menu size={20} color={colors.ink} />
            </IconButton>
          </View>
        </View>
      </View>

      {/* Slide-in drawer */}
      <Modal visible={mounted} transparent animationType="none" onRequestClose={closeMenu} statusBarTranslucent>
        <View style={{ flex: 1 }}>
          <Animated.View
            style={[StyleSheet.absoluteFillObject, { backgroundColor: colors.overlay, opacity: progress }]}
          >
            <Pressable style={{ flex: 1 }} onPress={closeMenu} accessibilityLabel="Close menu" />
          </Animated.View>

          <Animated.View
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              right: 0,
              width: '88%',
              maxWidth: DRAWER_WIDTH,
              transform: [{ translateX }],
              backgroundColor: colors.surface,
              borderLeftWidth: StyleSheet.hairlineWidth,
              borderLeftColor: colors.line,
              borderTopLeftRadius: 28,
              borderBottomLeftRadius: 28,
              overflow: 'hidden',
              paddingTop: insets.top + 8,
              paddingBottom: Math.max(12, insets.bottom),
            }}
          >
            {/* Drawer header */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 18,
                paddingBottom: 12,
              }}
            >
              <Brand onPress={closeMenu} />
              <IconButton onPress={closeMenu} label="Close menu">
                <X size={18} color={colors.ink} />
              </IconButton>
            </View>

            <ScrollView
              contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 12, gap: 18 }}
              showsVerticalScrollIndicator={false}
            >
              {/* Profile card */}
              {!authLoading && user && (
                <Pressable
                  onPress={() => go('/profile')}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 14,
                    borderRadius: 18,
                    backgroundColor: pressed ? colors.line : colors.inset,
                  })}
                >
                  <Avatar name={displayName} size={44} fontSize={16} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>
                      {displayName}
                    </Text>
                    <Text style={{ fontSize: 12.5, color: colors.muted, textTransform: 'capitalize', marginTop: 1 }}>
                      {isStaff ? user.role : 'Student'} · View account
                    </Text>
                  </View>
                  <ChevronRight size={16} color={colors.faint} />
                </Pressable>
              )}

              {/* Navigation */}
              <View>
                <SectionLabel>Navigate</SectionLabel>
                <View style={{ gap: 2 }}>
                  {links.map((l) => (
                    <NavItem key={l.to} item={l} active={isActive(l)} onPress={() => go(l.to)} />
                  ))}
                </View>
              </View>
            </ScrollView>

            {/* Footer */}
            <View
              style={{
                paddingHorizontal: 14,
                paddingTop: 10,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.line,
                gap: 2,
              }}
            >
              <ActionRow
                icon={dark ? <Moon size={18} color={colors.ink} /> : <Sun size={18} color={colors.ink} />}
                label="Dark mode"
                onPress={toggleTheme}
                right={
                  <Switch
                    value={!!dark}
                    onValueChange={toggleTheme}
                    trackColor={{ false: colors.line, true: colors.accent }}
                    thumbColor="#FFFFFF"
                  />
                }
              />

              {authLoading ? null : user ? (
                <ActionRow
                  icon={<LogOut size={18} color={colors.badIcon} />}
                  label="Log out"
                  color={colors.badIcon}
                  onPress={handleLogout}
                />
              ) : (
                <View style={{ gap: 8, paddingTop: 6 }}>
                  <Pressable
                    onPress={() => go('/register')}
                    accessibilityRole="button"
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      height: 48,
                      borderRadius: 14,
                      backgroundColor: colors.accent,
                      opacity: pressed ? 0.9 : 1,
                    })}
                  >
                    <UserPlus size={17} color="#FFFFFF" />
                    <Text style={{ fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' }}>Create account</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => go('/login')}
                    accessibilityRole="button"
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      height: 48,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: colors.line,
                      backgroundColor: pressed ? colors.inset : colors.surface,
                    })}
                  >
                    <LogIn size={17} color={colors.ink} />
                    <Text style={{ fontSize: 14.5, fontWeight: '600', color: colors.ink }}>Log in</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
};

export default Navbar;