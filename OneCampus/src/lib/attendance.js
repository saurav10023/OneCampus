const first = (o, ...keys) => {
  for (const k of keys) {
    const v = o?.[k];
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
};

export const rowsOf = (d) => {
  if (Array.isArray(d)) return d;
  for (const k of ['subjects', 'breakdown', 'perSubject', 'bySubject', 'items', 'rows']) {
    if (Array.isArray(d?.[k])) return d[k];
  }
  return [];
};

export const readRow = (r = {}) => {
  const t = r.timetable;
  const held = Number(
    first(r, 'held', 'heldUnits', 'totalHeld', 'conducted', 'total') ?? first(t, 'heldUnits', 'held') ?? 0
  );
  const attended = Number(
    first(r, 'attended', 'attendedUnits', 'present') ?? first(t, 'attendedUnits', 'attended') ?? 0
  );
  let pct = first(r, 'percentage', 'currentPercentage', 'percent', 'attendancePercentage');
  if (pct == null) pct = held > 0 ? (attended / held) * 100 : null;

  const sid = r.subjectId;
  return {
    id: (sid && typeof sid === 'object' ? sid._id : sid) || r.subject?.id || r.subject?._id || r._id || r.id,
    name:
      r.subject?.name ||
      r.subjectName ||
      r.name ||
      (sid && typeof sid === 'object' ? sid.name : '') ||
      'Subject',
    code: r.subject?.code || r.code || (sid && typeof sid === 'object' ? sid.code : ''),
    color: r.subject?.color || r.color || '',
    held,
    attended,
    pct: pct == null ? null : Math.round(Number(pct) * 10) / 10,
    target: first(r, 'targetPercentage', 'target') ?? r.subject?.targetPercentage,
    safe: first(r, 'safeBunks', 'canBunk', 'bunkable', 'classesCanSkip', 'safeToSkip'),
    needed: first(r, 'classesNeeded', 'needed', 'mustAttend', 'classesToAttend', 'neededToReachTarget'),
  };
};

export const overallOf = (data) => {
  if (data?.overall && typeof data.overall === 'object') return readRow(data.overall);
  const rows = rowsOf(data).map(readRow);
  const held = rows.reduce((a, r) => a + r.held, 0);
  const attended = rows.reduce((a, r) => a + r.attended, 0);
  return { held, attended, pct: held > 0 ? Math.round((attended / held) * 1000) / 10 : null };
};

export const round1 = (n) => Math.round(n * 10) / 10;

export const pctOf = (a, h) => (h > 0 ? (a / h) * 100 : null);

export const afterSkip = (a, h, k) => pctOf(a, h + k);

export const afterAttend = (a, h, k) => pctOf(a + k, h + k);

export const skipBudget = (a, h, target) => {
  const t = Number(target) / 100;
  if (h <= 0) return 0;
  if (!(t > 0)) return Infinity;
  return Math.max(0, Math.floor(a / t - h + 1e-9));
};

export const needToAttend = (a, h, target) => {
  const t = Number(target) / 100;
  if (h <= 0) return 0;
  if (a / h >= t - 1e-12) return 0;
  if (t >= 1) return Infinity;
  return Math.ceil((t * h - a) / (1 - t) - 1e-9);
};

export const semesterPlan = (a, h, left, target) => {
  const total = h + left;
  if (!(total > 0)) return null;
  const t = Number(target) / 100;
  const mustAttend = Math.max(0, Math.ceil(t * total - a - 1e-9));
  const canReach = mustAttend <= left;
  return {
    total,
    best: pctOf(a + left, total),
    worst: pctOf(a, total),
    mustAttend,
    canReach,
    canSkip: canReach ? left - mustAttend : 0,
  };
};

export const statusOf = (pct, target) => {
  if (pct == null) return 'none';
  if (pct < Number(target)) return 'below';
  if (pct - Number(target) < 3) return 'close';
  return 'safe';
};

export const STATUS_META = {
  safe: { label: 'On track', tone: 'green' },
  close: { label: 'Close to target', tone: 'amber' },
  below: { label: 'Below target', tone: 'red' },
  none: { label: 'No data yet', tone: 'neutral' },
};

export const plural = (n, word) =>
  `${n} ${n === 1 ? word : /(s|x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`}`;

// Theme-aware tone colour helpers for React Native
export const getTonePalette = (c) => ({
  text: {
    ink: c.ink,
    green: c.okFg,
    amber: c.warnFg,
    red: c.badFg,
    neutral: c.muted,
  },
  box: {
    green: { backgroundColor: c.okBg, borderColor: c.okLine, color: c.okFg },
    amber: { backgroundColor: c.warnBg, borderColor: c.warnLine, color: c.warnFg },
    red: { backgroundColor: c.badBg, borderColor: c.badLine, color: c.badFg },
    neutral: { backgroundColor: c.inset, borderColor: c.line, color: c.body },
  },
  dot: {
    green: c.okSolid,
    amber: c.warnSolid,
    red: c.badSolid,
    neutral: c.faint,
  },
});
