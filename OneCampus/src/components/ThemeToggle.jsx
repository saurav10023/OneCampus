import React from 'react';
import { Pressable } from 'react-native';
import { Moon, Sun } from 'lucide-react-native';
import { useThemeTokens } from '@/styles/darkTheme';

export function useTheme() {
  const { dark, toggle } = useThemeTokens();
  return { dark, toggle };
}

export default function ThemeToggle() {
  const { colors, dark, toggle } = useThemeTokens();
  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.inset,
      }}
    >
      {dark ? <Sun size={18} color={colors.muted} /> : <Moon size={18} color={colors.muted} />}
    </Pressable>
  );
}
