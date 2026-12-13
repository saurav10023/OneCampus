import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = 'oc-theme';
const MODE_KEY = 'bitattend.themeMode';

/**
 * BitAttend design system v1.1
 *   LIGHT = Soft Claymorphism
 *   DARK  = Smoked Liquid Glass (near-black, real blur via <GlassBackdrop/>)
 * Layout, radii and spacing are identical in both themes.
 * Status colours are IMMUTABLE: same hue family in both themes.
 */

export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const RADII = { container: 24, card: 16, control: 12, pill: 9999 };

export const LIGHT = {
  dark: false,
  mode: 'light',
  page: '#F2F5FA',
  glassBtn: '#FFFFFF',
  glassBtnPress: '#EEF2F8',
  glassBtnLine: 'rgba(255, 255, 255, 0.9)',
  surface: '#FFFFFF',
  inset: '#F1F5F9',
  raised: '#F8FAFC',
  hover: '#EEF2F8',
  glass: '#FFFFFF',
  bar: 'rgba(242, 245, 250, 0.92)',

  line: '#E2E8F0',
  lineSoft: '#EDF1F7',
  lineStrong: '#CBD5E1',
  track: '#E2E8F0',

  ink: '#1E293B',
  body: '#334155',
  muted: '#64748B',
  faint: '#6B7280',
  dim: 'rgba(30, 41, 59, 0.25)',
  dim2: 'rgba(30, 41, 59, 0.40)',

  accent: '#4F46E5',
  accentInk: '#4338CA',
  accentHover: '#4338CA',
  accentPress: '#4338CA',
  accentSoft: '#6366F1',
  accentTint: 'rgba(79, 70, 229, 0.10)',
  onAccent: '#FFFFFF',
  ring: '#818CF8',
  brandBg: '#E8EAFF',
  brandBand: '#C7CCFB',
  brandLine: '#C7CCFB',
  brandRing: '#A5ABFA',
  brandFg: '#4338CA',
  brandDot: '#6366F1',
  activeDate: '#4F46E5',

  // ---- status (immutable) ----
  okBg: '#DCFCE7',
  okLine: '#A7F3D0',
  okFg: '#047857',
  okInk: '#065F46',
  okIcon: '#059669',
  okSolid: '#10B981',
  okBtn: '#10B981',

  warnBg: '#FEF3C7',
  warnLine: '#FDE68A',
  warnFg: '#B45309',
  warnInk: '#78350F',
  warnIcon: '#B45309',
  warnSolid: '#F59E0B',

  badBg: '#FEE2E2',
  badLine: '#FCCACA',
  badFg: '#B91C1C',
  badInk: '#991B1B',
  badIcon: '#DC2626',
  badSolid: '#EF4444',
  badBtn: '#EF4444',

  infoBg: '#EEF6FF',
  infoLine: '#BAE0FD',
  infoFg: '#0369A1',
  infoInk: '#075985',
  infoIcon: '#0284C7',
  infoSolid: '#38BDF8',
  infoBtn: '#0EA5E9',

  violetBg: '#F3F1FF',
  violetLine: '#DDD6FE',
  violetFg: '#6D28D9',
  violetIcon: '#7C3AED',

  tick: 'rgba(30, 41, 59, 0.35)',
  tickStrong: 'rgba(30, 41, 59, 0.50)',
  grabber: 'rgba(30, 41, 59, 0.15)',
  overlay: 'rgba(15, 23, 42, 0.38)',

  shadow: '#94A3B8',
  highlight: '#FFFFFF',
  sheen: 'rgba(255, 255, 255, 0)',
};

export const DARK = {
  dark: true,
  mode: 'dark',
  page: '#000000', // true black so the smoked glass reads clearly

  // smoked liquid-glass buttons (icon buttons, active tabs, chips)
  glassBtn: 'rgba(255, 255, 255, 0.07)',
  glassBtnPress: 'rgba(255, 255, 255, 0.13)',
  glassBtnLine: 'rgba(255, 255, 255, 0.16)',
  surface: '#05070C', // solid fallback when blur is unavailable
  glass: 'rgba(4, 6, 12, 0.72)', // darker frosted fill drawn over the blur
  inset: '#020306',
  raised: '#0B0E16',
  hover: '#11151F',
  bar: 'rgba(0, 0, 0, 0.78)',

  line: 'rgba(255, 255, 255, 0.09)',
  lineSoft: 'rgba(255, 255, 255, 0.05)',
  lineStrong: 'rgba(255, 255, 255, 0.14)',
  track: 'rgba(255, 255, 255, 0.08)',

  ink: '#FFFFFF',
  body: '#E5E7EB',
  muted: '#9CA3AF',
  faint: '#8B93A1',
  dim: 'rgba(255, 255, 255, 0.22)',
  dim2: 'rgba(255, 255, 255, 0.38)',

  // Solid buttons stay blue; tints/text that were blue are now white glass or lifted blue.
  accent: '#2563EB',
  accentInk: '#60A5FA',
  accentHover: '#3B82F6',
  accentPress: '#1D4ED8',
  accentSoft: '#FFFFFF', // active dots / soft accents
  accentTint: 'rgba(255, 255, 255, 0.10)',
  onAccent: '#FFFFFF',
  ring: 'rgba(255, 255, 255, 0.55)',
  brandBg: 'rgba(255, 255, 255, 0.10)',
  brandBand: 'rgba(255, 255, 255, 0.30)',
  brandLine: 'rgba(255, 255, 255, 0.22)',
  brandRing: 'rgba(255, 255, 255, 0.45)',
  brandFg: '#FFFFFF', // was #7DB2FF (blue)
  brandDot: '#FFFFFF',
  activeDate: '#FFFFFF',

  // ---- status (immutable) ----
  okBg: 'rgba(16, 185, 129, 0.15)',
  okLine: 'rgba(16, 185, 129, 0.32)',
  okFg: '#34D399',
  okInk: '#6EE7B7',
  okIcon: '#34D399',
  okSolid: '#10B981',
  okBtn: '#10B981',

  warnBg: 'rgba(245, 158, 11, 0.15)',
  warnLine: 'rgba(245, 158, 11, 0.32)',
  warnFg: '#FBBF24',
  warnInk: '#FCD34D',
  warnIcon: '#FBBF24',
  warnSolid: '#F59E0B',

  badBg: 'rgba(239, 68, 68, 0.18)',
  badLine: 'rgba(248, 113, 113, 0.34)',
  badFg: '#F87171',
  badInk: '#FCA5A5',
  badIcon: '#F87171',
  badSolid: '#EF4444',
  badBtn: '#EF4444',

  infoBg: 'rgba(56, 189, 248, 0.11)',
  infoLine: 'rgba(56, 189, 248, 0.28)',
  infoFg: '#7DD3FC',
  infoInk: '#BAE6FD',
  infoIcon: '#7DD3FC',
  infoSolid: '#38BDF8',
  infoBtn: '#0EA5E9',

  violetBg: 'rgba(139, 92, 246, 0.14)',
  violetLine: 'rgba(167, 139, 250, 0.30)',
  violetFg: '#C4B5FD',
  violetIcon: '#C4B5FD',

  tick: 'rgba(255, 255, 255, 0.55)',
  tickStrong: 'rgba(255, 255, 255, 0.65)',
  grabber: 'rgba(255, 255, 255, 0.20)',
  overlay: 'rgba(0, 0, 0, 0.80)',

  shadow: '#000000',
  highlight: 'rgba(255, 255, 255, 0.22)',
  sheen: 'rgba(255, 255, 255, 0.05)',
};

/** >=75 high, 65-74 mid, <65 low. Same colours in both themes. */
export const attendanceStatus = (pct, c) => {
  if (pct >= 75) return { key: 'high', label: 'On track', fg: c.okFg, bg: c.okBg, solid: c.okSolid };
  if (pct >= 65) return { key: 'mid', label: 'Borderline', fg: c.warnFg, bg: c.warnBg, solid: c.warnSolid };
  return { key: 'low', label: 'Critical', fg: c.badFg, bg: c.badBg, solid: c.badSolid };
};

/**
 * Card recipe.
 * Light: clay, no border.  Dark: smoked glass, hairline border, deep shadow.
 * level 1 = card, 2 = drawer / sheet.
 */
export const cardStyle = (c, level = 1) => {
  const light = !c.dark;
  const k = level === 2 ? 1.25 : 1;
  return {
    backgroundColor: c.surface,
    borderWidth: light ? 0 : StyleSheet.hairlineWidth,
    borderColor: c.line,
    ...Platform.select({
      android: { elevation: light ? 4 * k : 8 },
      default: {
        shadowColor: c.shadow,
        shadowOpacity: light ? 0.2 : 0.5 * k,
        shadowRadius: (light ? 24 : 32) * k,
        shadowOffset: { width: 0, height: (light ? 8 : 12) * k },
      },
    }),
  };
};

const ThemeContext = createContext({
  dark: false,
  mode: 'system',
  colors: LIGHT,
  toggle: () => {},
  setDark: () => {},
  setMode: () => {},
  card: (level) => cardStyle(LIGHT, level),
});

export const ThemeProvider = ({ children }) => {
  const systemDark = useColorScheme() === 'dark';
  const [mode, setModeState] = useState('system');

  useEffect(() => {
    let mounted = true;
    Promise.all([
      AsyncStorage.getItem(MODE_KEY).catch(() => null),
      AsyncStorage.getItem(THEME_KEY).catch(() => null),
    ]).then(([savedMode, legacyTheme]) => {
      if (!mounted) return;
      if (savedMode === 'light' || savedMode === 'dark' || savedMode === 'system') {
        setModeState(savedMode);
      } else if (legacyTheme === 'dark' || legacyTheme === 'light') {
        setModeState(legacyTheme);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const dark = mode === 'system' ? systemDark : mode === 'dark';

  const setMode = useCallback((next) => {
    const valid = next === 'light' || next === 'dark' ? next : 'system';
    setModeState(valid);
    AsyncStorage.setItem(MODE_KEY, valid).catch(() => {});
    if (valid === 'system') {
      AsyncStorage.removeItem(THEME_KEY).catch(() => {});
    } else {
      AsyncStorage.setItem(THEME_KEY, valid).catch(() => {});
    }
  }, []);

  const setDark = useCallback((next) => {
    setMode(next ? 'dark' : 'light');
  }, [setMode]);

  const toggle = useCallback(() => {
    setDark(!dark);
  }, [dark, setDark]);

  const value = useMemo(() => {
    const colors = dark ? DARK : LIGHT;
    return { dark, mode, colors, toggle, setDark, setMode, card: (level) => cardStyle(colors, level) };
  }, [dark, mode, toggle, setDark, setMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useThemeTokens = () => useContext(ThemeContext);

export default { LIGHT, DARK };