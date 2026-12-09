import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = 'oc-theme';

export const LIGHT = {
  dark: false,
  page: '#F5F6FA',
  surface: '#FFFFFF',
  inset: '#F5F6FA',
  raised: '#FFFFFF',
  hover: '#F5F6FA',

  line: '#E4E7EF',
  lineSoft: '#EEF0F6',
  lineStrong: '#CBD0DE',
  track: '#E9ECF3',

  ink: '#1B1F33',
  body: '#444A63',
  muted: '#636A82',
  faint: '#9AA0B5',
  dim: 'rgba(27, 31, 51, 0.25)',
  dim2: 'rgba(27, 31, 51, 0.40)',

  accent: '#4F46E5',
  accentHover: '#4338CA',
  accentSoft: '#4F46E5',
  accentTint: 'rgba(79, 70, 229, 0.08)',
  ring: '#818CF8',
  brandBg: '#EEF2FF',
  brandBand: '#C7D2FE',
  brandLine: '#C7D2FE',
  brandRing: '#A5B4FC',
  brandFg: '#4338CA',
  brandDot: '#818CF8',

  okBg: '#ECFDF5',
  okLine: '#A7F3D0',
  okFg: '#047857',
  okInk: '#064E3B',
  okIcon: '#059669',
  okSolid: '#10B981',
  okBtn: '#10B981',

  warnBg: '#FFFBEB',
  warnLine: '#FDE68A',
  warnFg: '#B45309',
  warnInk: '#78350F',
  warnIcon: '#D97706',
  warnSolid: '#F59E0B',

  badBg: '#FFF1F2',
  badLine: '#FECDD3',
  badFg: '#A32A42',
  badIcon: '#E11D48',
  badSolid: '#F43F5E',
  badBtn: '#F43F5E',

  infoBg: '#F0F9FF',
  infoLine: '#BAE6FD',
  infoFg: '#0369A1',
  infoIcon: '#0284C7',
  infoSolid: '#38BDF8',
  infoBtn: '#0EA5E9',

  violetBg: '#F5F3FF',
  violetLine: '#DDD6FE',
  violetFg: '#6D28D9',
  violetIcon: '#7C3AED',

  tick: 'rgba(27, 31, 51, 0.35)',
  tickStrong: 'rgba(27, 31, 51, 0.50)',
  grabber: 'rgba(27, 31, 51, 0.15)',
  overlay: 'rgba(27, 31, 51, 0.30)',
};

export const DARK = {
  dark: true,
  page: '#050608',
  surface: '#0B0D11',
  inset: '#07080B',
  raised: '#11141A',
  hover: '#181C23',

  line: '#1B1F27',
  lineSoft: '#12151B',
  lineStrong: '#292F3B',
  track: '#1E232D',

  ink: '#E9EBF0',
  body: '#A9AFBE',
  muted: '#7F8799',
  faint: '#656D80',
  dim: 'rgba(233, 235, 240, 0.22)',
  dim2: 'rgba(233, 235, 240, 0.38)',

  accent: '#5E6AD2',
  accentHover: '#6F7BE0',
  accentSoft: '#A8B1F5',
  accentTint: 'rgba(94, 106, 210, 0.18)',
  ring: '#8792EE',
  brandBg: 'rgba(94, 106, 210, 0.14)',
  brandBand: 'rgba(94, 106, 210, 0.45)',
  brandLine: 'rgba(122, 134, 235, 0.34)',
  brandRing: 'rgba(122, 134, 235, 0.55)',
  brandFg: '#A8B1F5',
  brandDot: '#8792EE',

  okBg: 'rgba(46, 184, 134, 0.10)',
  okLine: 'rgba(46, 184, 134, 0.28)',
  okFg: '#6FD8AE',
  okInk: '#A4E6CB',
  okIcon: '#6FD8AE',
  okSolid: '#36CF9B',
  okBtn: '#0E9A6E',

  warnBg: 'rgba(222, 165, 55, 0.10)',
  warnLine: 'rgba(222, 165, 55, 0.28)',
  warnFg: '#E8C06C',
  warnInk: '#EFD28F',
  warnIcon: '#E8C06C',
  warnSolid: '#EFB444',

  badBg: 'rgba(233, 98, 122, 0.11)',
  badLine: 'rgba(233, 98, 122, 0.30)',
  badFg: '#F2A3B1',
  badIcon: '#F2A3B1',
  badSolid: '#EF7589',
  badBtn: '#D9425C',

  infoBg: 'rgba(66, 160, 220, 0.10)',
  infoLine: 'rgba(66, 160, 220, 0.28)',
  infoFg: '#8CCBEF',
  infoIcon: '#8CCBEF',
  infoSolid: '#6BBDE8',
  infoBtn: '#1D8CCD',

  violetBg: 'rgba(140, 115, 230, 0.12)',
  violetLine: 'rgba(140, 115, 230, 0.30)',
  violetFg: '#C0B3F2',
  violetIcon: '#C0B3F2',

  tick: 'rgba(236, 238, 243, 0.55)',
  tickStrong: 'rgba(236, 238, 243, 0.65)',
  grabber: 'rgba(236, 238, 243, 0.20)',
  overlay: 'rgba(0, 0, 0, 0.74)',
};

const ThemeContext = createContext({
  dark: false,
  colors: LIGHT,
  toggle: () => {},
  setDark: () => {},
});

export const ThemeProvider = ({ children }) => {
  const systemDark = useColorScheme() === 'dark';
  const [preference, setPreference] = useState(null); // null = follow system until loaded or toggled

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(THEME_KEY)
      .then((val) => {
        if (!mounted) return;
        if (val === 'dark') setPreference(true);
        else if (val === 'light') setPreference(false);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const dark = preference !== null ? preference : systemDark;

  const setDark = useCallback((next) => {
    setPreference(next);
    AsyncStorage.setItem(THEME_KEY, next ? 'dark' : 'light').catch(() => {});
  }, []);

  const toggle = useCallback(() => {
    setDark(!dark);
  }, [dark, setDark]);

  const value = useMemo(
    () => ({
      dark,
      colors: dark ? DARK : LIGHT,
      toggle,
      setDark,
    }),
    [dark, toggle, setDark]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useThemeTokens = () => useContext(ThemeContext);

export default { LIGHT, DARK };
