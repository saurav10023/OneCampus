import React, { useMemo } from 'react';
import { DefaultTheme, DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  Layers,
  LayoutDashboard,
} from 'lucide-react-native';

import { navigationRef, RouterSync, useRouterBridge } from '@/lib/router';
import { useThemeTokens } from '@/styles/darkTheme';
import Layout from '@/Layout';
import ProtectedRoute from '@/components/ProtectedRoute';
import ActiveSetupRoute from '@/components/ActiveSetupRoute';

import Home from '@/pages/Home';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import Onboarding from '@/pages/Onboarding';
import Dashboard from '@/pages/Dashboard';
import Timetable from '@/pages/Timetable';
import Attendance from '@/pages/Attendance';
import Setups from '@/pages/Setups';
import SetupDetail from '@/pages/SetupDetail';
import Profile from '@/pages/Profile';
import CRStudio from '@/pages/CRStudio';
import CRSchedule from '@/pages/CRSchedule';
import NotFound from '@/pages/NotFound';
import Official from '@/pages/Official';
import Calendar from '@/pages/Calendar';
import AdminUsers from '@/pages/AdminUsers';
import Support from '@/pages/Support';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const withPublic = (Component) =>
  function PublicScreen() {
    return (
      <Layout>
        <Component />
      </Layout>
    );
  };

const withProtected = (Component, hideFooter = false) =>
  function GuardedScreen() {
    return (
      <Layout hideFooter={hideFooter}>
        <ProtectedRoute>
          <Component />
        </ProtectedRoute>
      </Layout>
    );
  };

const withActiveSetup = (Component, hideFooter = false) =>
  function ActiveScreen() {
    return (
      <Layout hideFooter={hideFooter}>
        <ProtectedRoute>
          <ActiveSetupRoute>
            <Component />
          </ActiveSetupRoute>
        </ProtectedRoute>
      </Layout>
    );
  };

const HomeScreen = withPublic(Home);
const LoginScreen = withPublic(Login);
const RegisterScreen = withPublic(Register);
const SupportScreen = withPublic(Support);
const NotFoundScreen = withPublic(NotFound);

const OnboardingScreen = withProtected(Onboarding);
const SetupsTabScreen = withProtected(Setups, true);
const SetupDetailScreen = withProtected(SetupDetail);
const ProfileScreen = withProtected(Profile);
const CRStudioScreen = withProtected(CRStudio);
const CRScheduleScreen = withProtected(CRSchedule);
const AdminUsersScreen = withProtected(AdminUsers);

const DashboardTabScreen = withActiveSetup(Dashboard, true);
const AttendanceTabScreen = withActiveSetup(Attendance, true);
const CalendarTabScreen = withActiveSetup(Calendar, true);
const TimetableTabScreen = withActiveSetup(Timetable, true);
const OfficialScreen = withActiveSetup(Official);

const TAB_ICONS = {
  Dashboard: LayoutDashboard,
  Attendance: BarChart3,
  Calendar: CalendarRange,
  Timetable: CalendarDays,
  Setups: Layers,
};

function MainTabs() {
  const { colors } = useThemeTokens();
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          borderTopWidth: 1,
          height: 58 + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(8, insets.bottom),
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
        tabBarIcon: ({ color, size }) => {
          const Icon = TAB_ICONS[route.name] || LayoutDashboard;
          return <Icon size={Math.min(size, 20)} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardTabScreen} options={{ tabBarLabel: 'Today' }} />
      <Tab.Screen name="Timetable" component={TimetableTabScreen} options={{ tabBarLabel: 'Timetable' }} />
      <Tab.Screen name="Attendance" component={AttendanceTabScreen} options={{ tabBarLabel: 'Attendance' }} />
      <Tab.Screen name="Calendar" component={CalendarTabScreen} options={{ tabBarLabel: 'Calendar' }} />
      <Tab.Screen name="Setups" component={SetupsTabScreen} options={{ tabBarLabel: 'Setups' }} />
    </Tab.Navigator>
  );
}

function NavigatorShell() {
  const { dark, colors } = useThemeTokens();
  const { syncFromNav } = useRouterBridge();

  const navTheme = useMemo(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.inset,
        card: colors.surface,
        text: colors.ink,
        border: colors.line,
        notification: colors.accent,
      },
    };
  }, [dark, colors]);

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={navTheme}
      onReady={syncFromNav}
      onStateChange={syncFromNav}
    >
      <Stack.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: colors.inset },
        }}
      >
        <Stack.Screen name="Home" component={HomeScreen} options={{ animation: 'fade' }} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Register" component={RegisterScreen} />
        <Stack.Screen name="Support" component={SupportScreen} />
        <Stack.Screen name="MainTabs" component={MainTabs} options={{ animation: 'fade' }} />
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen
          name="SetupDetail"
          component={SetupDetailScreen}
          getId={({ params }) => params?.setupId}
        />
        <Stack.Screen name="Official" component={OfficialScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="CRStudio" component={CRStudioScreen} />
        <Stack.Screen
          name="CRSchedule"
          component={CRScheduleScreen}
          getId={({ params }) => params?.scheduleId}
        />
        <Stack.Screen name="AdminUsers" component={AdminUsersScreen} />
        <Stack.Screen name="NotFound" component={NotFoundScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <RouterSync>
      <NavigatorShell />
    </RouterSync>
  );
}