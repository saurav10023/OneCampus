import React from 'react';
import { Pressable } from 'react-native';
import { Moon, Sun } from 'lucide-react-native';
import { useThemeTokens } from '@/styles/darkTheme';

export function useTheme() {
  const { dark, mode, toggle, setDark, setMode } = useThemeTokens();
  return { dark, mode, toggle, setDark, setMode };
}

export default function ThemeToggle() {
  const { colors, dark, toggle } = useThemeTokens();
  return (
    <Pressable
      onPress={toggle}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.line : colors.inset,
      })}
    >
      {dark ? <Sun size={18} color={colors.body} /> : <Moon size={18} color={colors.body} />}
    </Pressable>
  );
}