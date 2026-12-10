import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useThemeTokens } from '@/styles/darkTheme';

export const BRAND_LOGO = require('@/images/logo.jpeg');

/**
 * Rounded-squircle BitAttend emblem centered cleanly on the graduation cap &
 * checkmark artwork while cropping outer edge margin and corner marks.
 */
const BrandLogo = ({ size = 36, radius, border = true, imageScale = 1.4, style }) => {
  const { colors } = useThemeTokens();
  const r = radius ?? Math.round(size * 0.27);
  const scaled = Math.round(size * imageScale);

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: r,
          borderWidth: border ? StyleSheet.hairlineWidth : 0,
          borderColor: colors.line,
        },
        style,
      ]}
    >
      <Image
        source={BRAND_LOGO}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
        style={{ width: scaled, height: scaled }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F7FAFD',
  },
});

export default BrandLogo;
