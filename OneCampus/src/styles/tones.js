// Shared colour "tones" for the pages (Timetable, Setups, SetupDetail, Register),
// reading directly from the active theme tokens (LIGHT / DARK) in darkTheme.js.

export const getTones = (c) => ({
  brand: { bg: c.brandBg, bd: c.brandLine, tx: c.brandFg, solid: c.accent, on: '#FFFFFF' },
  ok: { bg: c.okBg, bd: c.okLine, tx: c.okInk || c.okFg, solid: c.okSolid, on: c.dark ? '#06231A' : '#052E16' },
  bad: { bg: c.badBg, bd: c.badLine, tx: c.badInk || c.badFg, solid: c.badSolid, on: c.dark ? '#2A0710' : '#FFFFFF' },
  info: { bg: c.infoBg, bd: c.infoLine, tx: c.infoInk || c.infoFg, solid: c.infoSolid, on: '#04141F' },
  warn: { bg: c.warnBg, bd: c.warnLine, tx: c.warnInk || c.warnFg, solid: c.warnSolid, on: '#1C1300' },
  violet: { bg: c.violetBg, bd: c.violetLine, tx: c.violetFg, solid: '#8B5CF6', on: '#FFFFFF' },
  mute: { bg: c.inset, bd: c.line, tx: c.muted, solid: c.faint, on: '#FFFFFF' },
});

export const toneFor = (c, key) => getTones(c)[key] || getTones(c).mute;

export default getTones;
