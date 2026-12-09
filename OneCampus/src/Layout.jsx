import React from 'react';
import { ScrollView, View } from 'react-native';
import { ScrollProvider, useScroll } from '@/ScrollToTop';
import { useThemeTokens } from '@/styles/darkTheme';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

const LayoutBody = ({ children, hideFooter = false }) => {
  const { colors } = useThemeTokens();
  const { registerScrollRef } = useScroll();

  return (
    <View style={{ flex: 1, backgroundColor: colors.inset }}>
      <Navbar />
      <ScrollView
        ref={registerScrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1 }}
        style={{ flex: 1 }}
      >
        <View style={{ flex: 1 }}>{children}</View>
        {!hideFooter ? <Footer /> : null}
      </ScrollView>
    </View>
  );
};

const Layout = ({ children, hideFooter = false }) => (
  <ScrollProvider>
    <LayoutBody hideFooter={hideFooter}>{children}</LayoutBody>
  </ScrollProvider>
);

export default Layout;
