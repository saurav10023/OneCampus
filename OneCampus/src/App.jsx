import React, { useContext, useEffect, useMemo } from 'react';
import { DefaultTheme, DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { BarChart3, CalendarDays, CalendarRange, Home as HomeIcon, Layers, LayoutDashboard } from 'lucide-react-native';

import { navigationRef, RouterSync, useRouterBridge } from '@/lib/router';
import { AuthContext } from '@/context/AuthContext';
import { startOfflinePrefetchLoop } from '@/lib/offlinePrefetch';
import ErrorBoundary from '@/components/ErrorBoundary';
import { useThemeTokens } from '@/styles/darkTheme';
import Layout from '@/Layout';
import ProtectedRoute from '@/components/ProtectedRoute';
import ActiveSetupRoute from '@/components/ActiveSetupRoute';
import GlassTabBar from '@/components/GlassTabBar';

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
import SharedSetups from '@/pages/SharedSetups';
import Calendar from '@/pages/Calendar';
import AdminUsers from '@/pages/AdminUsers';
import Support from '@/pages/Support';
import PrivacyPolicy from '@/pages/PrivacyPolicy';
import Explore from '@/pages/Explore';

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

function HomeScreen() {
  const auth = useContext(AuthContext);
  return (
    <Layout hideFooter={Boolean(auth?.user)}>
      <Home />
    </Layout>
  );
}
const LoginScreen = withPublic(Login);
const RegisterScreen = withPublic(Register);
const SupportScreen = withPublic(Support);
const PrivacyScreen = withPublic(PrivacyPolicy);
const ExploreScreen = withPublic(Explore);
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
const SharedSetupsScreen = withProtected(SharedSetups);

const TAB_ICONS = {
  Home: HomeIcon,
  Dashboard: LayoutDashboard,
  Attendance: BarChart3,
  Calendar: CalendarRange,
  Timetable: CalendarDays,
  Setups: Layers,
};

const renderTabBar = (props) => <GlassTabBar {...props} />;

const TAB_ICON_RENDERERS = Object.fromEntries(
  Object.entries(TAB_ICONS).map(([name, Icon]) => [
    name,
    function TabIcon({ color, size }) {
      return <Icon size={size} color={color} />;
    },
  ])
);

function MainTabs() {
  const auth = useContext(AuthContext);
  const showHomeBar = Boolean(auth?.user);
  return (
    <Tab.Navigator
      initialRouteName="Home"
      tabBar={renderTabBar}
      screenOptions={({ route }) => ({
        headerShown: false,
        animation: 'fade',
        freezeOnBlur: true,
        tabBarHideOnKeyboard: true,
        tabBarIcon: TAB_ICON_RENDERERS[route.name] || TAB_ICON_RENDERERS.Dashboard,
      })}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: 'Home',
          tabBarStyle: showHomeBar ? undefined : { display: 'none' },
        }}
      />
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
  const auth = useContext(AuthContext);

  useEffect(() => {
    if (!auth?.user) return undefined;
    return startOfflinePrefetchLoop();
  }, [auth?.user]);

  const navTheme = useMemo(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.page,
        card: colors.surface,
        text: colors.ink,
        border: colors.line,
        notification: colors.accent,
      },
    };
  }, [dark, colors]);

  return (
    <NavigationContainer ref={navigationRef} theme={navTheme} onReady={syncFromNav} onStateChange={syncFromNav}>
      <Stack.Navigator
        initialRouteName="MainTabs"
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: colors.page },
        }}
      >
        <Stack.Screen name="MainTabs" component={MainTabs} options={{ animation: 'fade' }} />
        <Stack.Screen name="Login" component={LoginScreen} options={{ animation: 'fade' }} />
        <Stack.Screen name="Register" component={RegisterScreen} options={{ animation: 'fade' }} />
        <Stack.Screen name="Support" component={SupportScreen} />
        <Stack.Screen name="Privacy" component={PrivacyScreen} />
        <Stack.Screen name="Explore" component={ExploreScreen} />
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="SetupDetail" component={SetupDetailScreen} getId={({ params }) => params?.setupId} />
        <Stack.Screen name="Official" component={OfficialScreen} />
        <Stack.Screen name="SharedSetups" component={SharedSetupsScreen} getId={({ params }) => params?.codeOrId || 'list'} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="CRStudio" component={CRStudioScreen} />
        <Stack.Screen name="CRSchedule" component={CRScheduleScreen} getId={({ params }) => params?.scheduleId} />
        <Stack.Screen name="AdminUsers" component={AdminUsersScreen} />
        <Stack.Screen name="NotFound" component={NotFoundScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <RouterSync>
      <ErrorBoundary title="Something went wrong">
        <NavigatorShell />
      </ErrorBoundary>
    </RouterSync>
  );
}