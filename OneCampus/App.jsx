import React from 'react';
import { StatusBar, View } from 'react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { ThemeProvider, useThemeTokens } from '@/styles/darkTheme';
import { AuthProvider } from '@/context/AuthContext';
import AppLaunchLoader from '@/components/AppLaunchLoader';
import SrcApp from '@/App';

const AppShell = () => {
  const { dark, colors } = useThemeTokens();
  return (
    <>
      <StatusBar
        barStyle={dark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.page}
      />
      <AuthProvider>
        <View style={{ flex: 1, backgroundColor: colors.page }}>
          <SrcApp />
          <AppLaunchLoader />
        </View>
      </AuthProvider>
    </>
  );
};

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
