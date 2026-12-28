import React, { useCallback, useContext } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { ScrollProvider, useScroll } from '@/ScrollToTop';
import { AuthContext } from '@/context/AuthContext';
import { useThemeTokens } from '@/styles/darkTheme';
import Navbar from '@/components/Navbar';
import TopSyncBar from '@/components/TopSyncBar';
import Footer from '@/components/Footer';

const LayoutBody = ({ children, hideFooter = false }) => {
  const { colors } = useThemeTokens();
  const { registerScrollRef, triggerRefresh, refreshing } = useScroll();

  return (
    <View style={{ flex: 1, backgroundColor: colors.page }}>
      <Navbar />
      <TopSyncBar />
      <ScrollView
        ref={registerScrollRef}
        keyboardShouldPersistTaps="handled"
        alwaysBounceVertical
        overScrollMode="always"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={triggerRefresh}
            colors={[colors.accent, colors.okSolid]}
            tintColor={colors.accent}
            progressBackgroundColor={colors.surface}
            title="Refreshing…"
            titleColor={colors.muted}
          />
        }
        contentContainerStyle={{ flexGrow: 1 }}
        style={{ flex: 1 }}
      >
        <View style={{ flex: 1 }}>{children}</View>
        {!hideFooter ? <Footer /> : null}
      </ScrollView>
    </View>
  );
};

const Layout = ({ children, hideFooter = false }) => {
  const auth = useContext(AuthContext);
  const user = auth?.user;
  const refreshUser = auth?.refreshUser;

  const defaultRefresh = useCallback(async () => {
    if (user && typeof refreshUser === 'function') {
      await refreshUser();
    }
  }, [user, refreshUser]);

  return (
    <ScrollProvider defaultRefresh={defaultRefresh}>
      <LayoutBody hideFooter={hideFooter}>{children}</LayoutBody>
    </ScrollProvider>
  );
};

export default Layout;
