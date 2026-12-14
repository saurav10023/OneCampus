/* ============================================================================
 * BitAttend Design System Tokens & Theme Hooks (v1.1)
 *
 * Light theme: Soft Claymorphism (#F2F5FA page, #FFFFFF clay cards, #4F46E5 accent)
 * Dark theme:  Smoked Liquid Glass (#000000 OLED backdrop, translucent frosted glass, #2563EB accent)
 *
 * Also injects any utility dark overrides that legacy pages rely on.
 * ========================================================================== */

import { useSyncExternalStore } from 'react';

export const SPACE = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
};

export const RADII = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  pill: 9999,
};

export const LIGHT = {
  page: '#F2F5FA',
  surface: '#FFFFFF',
  glass: 'rgba(255, 255, 255, 0.88)',
  inset: '#F1F5F9',
  raised: '#F8FAFC',
  hover: '#EEF2F8',
  line: '#E2E8F0',
  lineSoft: '#EBF0F5',
  lineStrong: '#CBD5E1',
  track: '#E2E8F0',
  ink: '#1E293B',
  body: '#334155',
  muted: '#64748B',
  faint: '#94A3B8',
  dim: 'rgba(30, 41, 59, 0.25)',
  dim2: 'rgba(30, 41, 59, 0.40)',
  accent: '#4F46E5',
  accentHover: '#4338CA',
  accentSoft: '#4F46E5',
  accentInk: '#4F46E5',
  accentTint: 'rgba(79, 70, 229, 0.08)',
  ring: '#818CF8',
  brandBg: '#EEF2FF',
  brandBand: '#C7D2FE',
  brandLine: '#C7D2FE',
  brandRing: '#A5B4FC',
  brandFg: '#4338CA',
  brandDot: '#818CF8',
  okBg: '#ECFDF5', okLine: '#A7F3D0', okFg: '#047857', okInk: '#065F46', okIcon: '#059669', okSolid: '#10B981', okBtn: '#10B981',
  warnBg: '#FFFBEB', warnLine: '#FDE68A', warnFg: '#B45309', warnInk: '#78350F', warnIcon: '#D97706', warnSolid: '#F59E0B',
  badBg: '#FFF1F2', badLine: '#FECDD3', badFg: '#A32A42', badInk: '#9F1239', badIcon: '#E11D48', badSolid: '#F43F5E', badBtn: '#F43F5E',
  infoBg: '#F0F9FF', infoLine: '#BAE6FD', infoFg: '#0369A1', infoIcon: '#0284C7', infoSolid: '#38BDF8', infoBtn: '#0EA5E9',
  violetBg: '#F5F3FF', violetLine: '#DDD6FE', violetFg: '#6D28D9', violetIcon: '#7C3AED',
  tick: 'rgba(30, 41, 59, 0.35)',
  tickStrong: 'rgba(30, 41, 59, 0.50)',
  grabber: 'rgba(30, 41, 59, 0.15)',
  overlay: 'rgba(15, 23, 42, 0.38)',
};

export const DARK = {
  page: '#000000',
  surface: '#05070C',
  glass: 'rgba(10, 14, 24, 0.72)',
  inset: '#0C1018',
  raised: '#0F141F',
  hover: '#141A28',
  line: 'rgba(255, 255, 255, 0.10)',
  lineSoft: 'rgba(255, 255, 255, 0.06)',
  lineStrong: 'rgba(255, 255, 255, 0.18)',
  track: 'rgba(255, 255, 255, 0.10)',
  ink: '#F4F6FA',
  body: '#B8C0D0',
  muted: '#7C8598',
  faint: '#576072',
  dim: 'rgba(244, 246, 250, 0.22)',
  dim2: 'rgba(244, 246, 250, 0.38)',
  accent: '#2563EB',
  accentHover: '#3B82F6',
  accentSoft: '#60A5FA',
  accentInk: '#60A5FA',
  accentTint: 'rgba(37, 99, 235, 0.18)',
  ring: '#3B82F6',
  brandBg: 'rgba(255, 255, 255, 0.11)',
  brandBand: 'rgba(37, 99, 235, 0.42)',
  brandLine: 'rgba(255, 255, 255, 0.18)',
  brandRing: 'rgba(96, 165, 250, 0.55)',
  brandFg: '#FFFFFF',
  brandDot: '#60A5FA',
  okBg: 'rgba(16, 185, 129, 0.12)', okLine: 'rgba(52, 211, 153, 0.30)', okFg: '#6EE7B7', okInk: '#A7F3D0', okIcon: '#34D399', okSolid: '#34D399', okBtn: '#059669',
  warnBg: 'rgba(245, 158, 11, 0.12)', warnLine: 'rgba(251, 191, 36, 0.30)', warnFg: '#FCD34D', warnInk: '#FDE68A', warnIcon: '#FBBF24', warnSolid: '#FBBF24',
  badBg: 'rgba(244, 63, 94, 0.12)', badLine: 'rgba(251, 113, 133, 0.30)', badFg: '#FDA4AF', badInk: '#FECDD3', badIcon: '#FB7185', badSolid: '#FB7185', badBtn: '#E11D48',
  infoBg: 'rgba(56, 189, 248, 0.12)', infoLine: 'rgba(56, 189, 248, 0.30)', infoFg: '#7DD3FC', infoIcon: '#38BDF8', infoSolid: '#38BDF8', infoBtn: '#0284C7',
  violetBg: 'rgba(167, 139, 250, 0.14)', violetLine: 'rgba(167, 139, 250, 0.30)', violetFg: '#DDD6FE', violetIcon: '#A78BFA',
  tick: 'rgba(244, 246, 250, 0.55)',
  tickStrong: 'rgba(244, 246, 250, 0.65)',
  grabber: 'rgba(244, 246, 250, 0.22)',
  overlay: 'rgba(0, 0, 0, 0.76)',
};

const THEME_STORAGE_KEY = 'oc-theme';

export const getStoredThemeMode = () => {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    /* ignore */
  }
  return 'system';
};

export const applyThemeMode = (mode) => {
  if (typeof document === 'undefined') return false;
  const sysDark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const isDark = mode === 'dark' || (mode !== 'light' && sysDark);
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.dataset.themeMode = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDark ? '#000000' : '#F2F5FA');
  return isDark;
};

export const setThemeMode = (mode) => {
  const next = mode === 'light' || mode === 'dark' || mode === 'system' ? mode : 'system';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    /* ignore */
  }
  applyThemeMode(next);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('oc-theme-change'));
};

const subscribeTheme = (cb) => {
  if (typeof document === 'undefined') return () => {};
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme-mode'] });
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
  const onSys = () => {
    if (getStoredThemeMode() === 'system') {
      applyThemeMode('system');
    }
    cb();
  };
  mq?.addEventListener?.('change', onSys);
  window.addEventListener('oc-theme-change', cb);
  return () => {
    mo.disconnect();
    mq?.removeEventListener?.('change', onSys);
    window.removeEventListener('oc-theme-change', cb);
  };
};

const getDarkSnapshot = () =>
  typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false;

const getModeSnapshot = () => getStoredThemeMode();

export const useThemeTokens = () => {
  const dark = useSyncExternalStore(subscribeTheme, getDarkSnapshot, () => false);
  const mode = useSyncExternalStore(subscribeTheme, getModeSnapshot, () => 'system');
  const toggle = () => setThemeMode(dark ? 'light' : 'dark');
  const setDark = (v) => setThemeMode(v ? 'dark' : 'light');
  return {
    dark,
    mode,
    setMode: setThemeMode,
    setDark,
    toggle,
    colors: dark ? DARK : LIGHT,
    space: SPACE,
    radii: RADII,
  };
};

/* Dark-mode fallback CSS injected once for Tailwind utility classes across legacy screens */
const D = ':is(.dark,[data-theme="dark"],[data-mode="dark"])';

const HUES = [
  ['indigo', '96,165,250', '#93C5FD'],
  ['violet', '167,139,250', '#DDD6FE'],
  ['sky', '56,189,248', '#7DD3FC'],
  ['blue', '96,165,250', '#93C5FD'],
  ['emerald', '52,211,153', '#6EE7B7'],
  ['green', '74,222,128', '#86EFAC'],
  ['amber', '251,191,36', '#FCD34D'],
  ['yellow', '250,204,21', '#FDE047'],
  ['orange', '251,146,60', '#FDBA74'],
  ['rose', '251,113,133', '#FDA4AF'],
  ['red', '248,113,113', '#FCA5A5'],
];

const hue = ([h, rgb, txt]) => `
${D} [class~="bg-${h}-50"],${D} [class*="bg-${h}-50/"]{background-color:rgba(${rgb},.12)!important}
${D} [class~="bg-${h}-100"],${D} [class*="bg-${h}-100/"]{background-color:rgba(${rgb},.17)!important}
${D} [class~="border-${h}-100"]{border-color:rgba(${rgb},.28)!important}
${D} [class~="border-${h}-200"],${D} [class~="!border-${h}-200"]{border-color:rgba(${rgb},.34)!important}
${D} [class~="border-${h}-300"]{border-color:rgba(${rgb},.48)!important}
${D} [class~="text-${h}-600"],${D} [class~="text-${h}-700"],${D} [class~="text-${h}-800"],${D} [class~="text-${h}-900"]{color:${txt}!important}
`;

const neutral = (n) => `
${D} [class~="bg-${n}-50"],${D} [class~="bg-${n}-100"]{background-color:var(--inset)!important}
${D} [class~="bg-${n}-200"]{background-color:var(--line)!important}
${D} [class~="text-${n}-900"],${D} [class~="text-${n}-800"]{color:var(--ink)!important}
${D} [class~="text-${n}-700"],${D} [class~="text-${n}-600"]{color:var(--body)!important}
${D} [class~="text-${n}-500"]{color:var(--muted)!important}
${D} [class~="text-${n}-400"]{color:var(--faint)!important}
${D} [class~="border-${n}-100"],${D} [class~="border-${n}-200"]{border-color:var(--line)!important}
${D} [class~="border-${n}-300"]{border-color:var(--line-strong)!important}
`;

const css = String.raw`
${D} *,${D} *::before,${D} *::after{--tw-ring-offset-color:#05070C}
${D} hr{border-color:var(--line)}
${D} [class~="bg-white"]{background-color:var(--surface)!important}
${D} [class*="bg-white/"]{background-color:rgba(14,17,26,0.72)!important}
${D} [class~="text-black"]{color:var(--ink)!important}
${neutral('slate')}${neutral('gray')}${neutral('zinc')}${neutral('neutral')}${neutral('stone')}
${HUES.map(hue).join('')}
${D} .bg-\[\#EEF2FF\]{background-color:rgba(255,255,255,.10)!important}
${D} .text-\[\#4F46E5\]{color:var(--accent-soft)!important}
${D} .text-\[\#A32A42\]{color:#FDA4AF!important}
${D} .bg-\[\#4F46E5\]{background-color:var(--accent)!important}
${D} .border-\[\#4F46E5\]{border-color:var(--accent)!important}
${D} .hover\:bg-\[\#4338CA\]:hover{background-color:var(--accent-hover)!important}
${D} .decoration-\[\#1B1F33\]\/30{text-decoration-color:rgba(244,246,250,.38)!important}
${D} .ring-indigo-300{--tw-ring-color:rgba(96,165,250,.55)!important}
${D} .bg-rose-600{background-color:#E11D48}
`;

if (typeof document !== 'undefined') {
  applyThemeMode(getStoredThemeMode());
  let el = document.getElementById('app-dark-theme');
  if (!el) {
    el = document.createElement('style');
    el.id = 'app-dark-theme';
    document.head.appendChild(el);
  }
  el.textContent = css;
}

export default css;
