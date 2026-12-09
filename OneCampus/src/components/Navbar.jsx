import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
  { to: '/cr-studio', label: 'CR Studio', hint: 'Publish your class timetable', icon: Megaphone, auth: true, group: 'cr' },
];

const Brand = ({ onPress }) => {
  const { colors } = useThemeTokens();
  return (
    <Link to="/" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 12,
          backgroundColor: colors.accent,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <GraduationCap size={18} color="#FFFFFF" strokeWidth={2.2} />
      </View>
      <Text style={{ fontSize: 17, fontWeight: '700', letterSpacing: -0.3, color: colors.ink }}>OneCampus</Text>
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

const Navbar = () => {
  const { user, logout, loading: authLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const { dark, toggle: toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();

  const [menuOpen, setMenuOpen] = useState(false);

  const links = NAV.filter((l) => !l.auth || user);
  const displayName = user?.displayName || user?.fullName || user?.username || user?.email || 'Student';
  const isStaff = user?.role === 'admin' || user?.role === 'moderator';
  const isActive = (l) => (l.end ? location.pathname === '/' : location.pathname.startsWith(l.to));
  const onProfile = location.pathname === '/profile';

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
  };

  const go = (to) => {
    setMenuOpen(false);
    navigate(to);
  };

  return (
    <>
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 12,
          paddingBottom: 6,
          backgroundColor: colors.inset,
        }}
      >
        <View
          style={{
            height: 54,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.surface,
            paddingHorizontal: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            shadowColor: colors.dark ? '#000' : '#1B1F33',
            shadowOpacity: colors.dark ? 0.35 : 0.05,
            shadowRadius: 4,
            shadowOffset: { width: 0, height: 1 },
            elevation: 2,
          }}
        >
          <Brand onPress={() => setMenuOpen(false)} />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ThemeToggle />
            {!authLoading && user && (
              <Link
                to="/profile"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: onProfile ? 2 : 0,
                  borderColor: colors.brandRing,
                }}
              >
                <Avatar name={displayName} size={34} fontSize={13} />
              </Link>
            )}
            <Pressable
              onPress={() => setMenuOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={menuOpen ? 'Close menu' : 'Open menu'}
              style={{
                height: 40,
                minWidth: 40,
                paddingHorizontal: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: colors.surface,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              {menuOpen ? <X size={18} color={colors.ink} /> : <Menu size={18} color={colors.ink} />}
              <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.ink }}>Menu</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end' }}>
          <Pressable
            onPress={() => setMenuOpen(false)}
            style={[StyleSheet.absoluteFillObject, { backgroundColor: colors.overlay }]}
          />
          <View
            style={{
              width: '86%',
              maxWidth: 360,
              marginTop: insets.top + 8,
              marginBottom: Math.max(8, insets.bottom + 8),
              marginRight: 8,
              borderRadius: 24,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.surface,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 16,
                paddingVertical: 14,
                borderBottomWidth: 1,
                borderBottomColor: colors.lineSoft,
              }}
            >
              <Brand onPress={() => setMenuOpen(false)} />
              <Pressable
                onPress={() => setMenuOpen(false)}
                accessibilityLabel="Close menu"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  backgroundColor: colors.inset,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={18} color={colors.ink} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ padding: 14, gap: 14 }}>
              <View style={{ gap: 4 }}>
                {links.map((l) => {
                  const active = isActive(l);
                  const Icon = l.icon;
                  return (
                    <Pressable
                      key={l.to}
                      onPress={() => go(l.to)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        paddingHorizontal: 10,
                        paddingVertical: 10,
                        borderRadius: 14,
                        backgroundColor: active ? colors.brandBg : 'transparent',
                      }}
                    >
                      <View
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 10,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: active ? colors.surface : colors.inset,
                        }}
                      >
                        <Icon size={18} color={active ? colors.accentSoft : colors.body} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 15, fontWeight: '600', color: active ? colors.brandFg : colors.ink }}>
                          {l.label}
                        </Text>
                        <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>
                          {l.hint}
                        </Text>
                      </View>
                      <ChevronRight size={16} color={active ? colors.brandDot : colors.faint} />
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.lineSoft }}>
                {authLoading ? null : user ? (
                  <View style={{ borderRadius: 16, backgroundColor: colors.inset, overflow: 'hidden' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}>
                      <Avatar name={displayName} size={40} fontSize={14} />
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>
                          {displayName}
                        </Text>
                        <Text style={{ fontSize: 12, color: colors.muted, textTransform: 'capitalize' }}>
                          {isStaff ? user.role : 'Student'}
                        </Text>
                      </View>
                    </View>
                    <View style={{ padding: 6, borderTopWidth: 1, borderTopColor: colors.line, gap: 2 }}>
                      <Pressable
                        onPress={() => go('/profile')}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 42, borderRadius: 10 }}
                      >
                        <User size={16} color={colors.ink} />
                        <Text style={{ fontSize: 14, color: colors.ink }}>Your account</Text>
                      </Pressable>
                      <Pressable
                        onPress={toggleTheme}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 42, borderRadius: 10 }}
                      >
                        {dark ? <Sun size={16} color={colors.ink} /> : <Moon size={16} color={colors.ink} />}
                        <Text style={{ fontSize: 14, color: colors.ink }}>{dark ? 'Light mode' : 'Dark mode'}</Text>
                      </Pressable>
                      <Pressable
                        onPress={handleLogout}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 42, borderRadius: 10 }}
                      >
                        <LogOut size={16} color={colors.badIcon} />
                        <Text style={{ fontSize: 14, color: colors.badIcon, fontWeight: '500' }}>Log out</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    <Pressable
                      onPress={() => go('/register')}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        height: 46,
                        borderRadius: 12,
                        backgroundColor: colors.accent,
                      }}
                    >
                      <UserPlus size={16} color="#FFFFFF" />
                      <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>Create account</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => go('/login')}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        height: 46,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: colors.line,
                        backgroundColor: colors.surface,
                      }}
                    >
                      <LogIn size={16} color={colors.ink} />
                      <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Log in</Text>
                    </Pressable>
                    <Pressable
                      onPress={toggleTheme}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        height: 44,
                        borderRadius: 12,
                      }}
                    >
                      {dark ? <Sun size={16} color={colors.body} /> : <Moon size={16} color={colors.body} />}
                      <Text style={{ fontSize: 14, fontWeight: '500', color: colors.body }}>{dark ? 'Light mode' : 'Dark mode'}</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};

export default Navbar;
