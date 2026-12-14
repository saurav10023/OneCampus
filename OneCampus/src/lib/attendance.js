// 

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
    first(r, 'held', 'heldUnits', 'totalHeld', 'conducted', 'totalUnits', 'total') ??
      first(t, 'heldUnits', 'held') ??
      0
  );
  const attended = Number(
    first(r, 'attended', 'attendedUnits', 'present', 'presentUnits') ??
      first(t, 'attendedUnits', 'attended') ??
      0
  );
  let pct = first(r, 'percentage', 'currentPercentage', 'percent', 'attendancePercentage');
  if (pct == null) pct = held > 0 ? (attended / held) * 100 : null;

  const sid = r.subjectId;
  return {
    id:
      (sid && typeof sid === 'object' ? sid._id ?? sid.id : sid) ||
      r.subject?.id ||
      r.subject?._id ||
      r._id ||
      r.id,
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
    left: first(r, 'upcomingUnits', 'left') ?? r.projection?.upcomingUnits,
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

export const ADVICE_META = {
  must: { label: 'Must attend', toneKey: 'bad' },
  should: { label: 'Should attend', toneKey: 'warn' },
  cant_skip: { label: "Can't skip", toneKey: 'bad' },
  close: { label: 'Close to target', toneKey: 'warn' },
  safe: { label: 'Can skip', toneKey: 'ok' },
  first: { label: 'First class', toneKey: 'info' },
};

/**
 * Classifies subject attendance into a concise actionable state & color tone:
 * - 'must' ("Must attend", red): well below target, >=3 behind, or unrecoverable if missed
 * - 'should' ("Should attend", amber): mildly below target (1-2 behind), temporary dip while recoverable, or last spare
 * - 'cant_skip' ("Can't skip", red): skipping drops cumulative/semester attendance below target with 0 spare margin
 * - 'close' ("Close to target", amber): above target with thin margin (<4% above target or next skip gets within 2.5%)
 * - 'safe' ("Can skip", green): comfortably above target (including early-term 90-100% attendance)
 * - 'first' ("First class", info): 0 classes held yet so attending hits 100% and skipping starts at 0%
 */
const adviceCore = (subject, fallbackTarget = 75, units = 1, remainingLeft = null) => {
  if (!subject) return null;
  const attended = Number(subject.attended ?? subject.att ?? 0);
  const held = Number(subject.held ?? 0);
  const t = Number(subject.target ?? fallbackTarget ?? 75);
  const rawLeft = remainingLeft != null ? remainingLeft : subject.left;
  const left = rawLeft != null && Number.isFinite(Number(rawLeft)) ? Number(rawLeft) : null;
  const u = Math.max(1, Number(units || 1));

  if (!(held > 0)) {
    const plan = left != null && left > 0 ? semesterPlan(0, 0, left, t) : null;
    return {
      pct: null,
      t,
      level: 'first',
      ...ADVICE_META.first,
      spare: plan ? plan.canSkip : 0,
      detail: 'no classes yet',
    };
  }

  const now = pctOf(attended, held);
  const afterOneSkip = afterSkip(attended, held, u);

  let spare;
  let need;

  if (left != null) {
    if (left === 0) {
      if (now < t) {
        return { pct: now, t, level: 'must', ...ADVICE_META.must, spare: 0, detail: 'semester ended' };
      }
      if (now - t < 3) {
        return { pct: now, t, level: 'close', ...ADVICE_META.close, spare: 0, detail: 'at target' };
      }
      return { pct: now, t, level: 'safe', ...ADVICE_META.safe, spare: 0, detail: 'target met' };
    }
    const plan = semesterPlan(attended, held, left, t);
    if (!plan.canReach) {
      return { pct: now, t, level: 'must', ...ADVICE_META.must, spare: 0, detail: `max ${Math.round(plan.best)}%` };
    }
    spare = plan.canSkip;
    need = plan.mustAttend;
  } else {
    spare = skipBudget(attended, held, t);
    need = needToAttend(attended, held, t);
  }

  if (now < t) {
    const urgent = (left != null && spare !== Infinity && spare < u) || need >= 3 || now < t - 4;
    const level = urgent ? 'must' : 'should';
    return {
      pct: now,
      t,
      level,
      ...ADVICE_META[level],
      spare: spare === Infinity ? Infinity : Math.max(0, spare),
      detail: need === Infinity ? 'unrecoverable' : need > 0 ? `need ${need}` : undefined,
    };
  }

  // Zero/thin cumulative margin when semester remaining count isn't known:
  // Skip early-term false alarms (e.g. 1/1, 2/2, 3/3, 4/4 at 100%) when skipping still keeps attendance >= target.
  const highEarlyNoLeft = left == null && t < 95 && now >= Math.min(95, t + 10);
  if (highEarlyNoLeft && (spare < u || (spare === u && afterOneSkip >= t))) {
    return {
      pct: now,
      t,
      level: 'safe',
      ...ADVICE_META.safe,
      spare,
      detail: spare >= u ? `${spare} spare` : 'well above target',
    };
  }

  // When semester remaining classes are known (left != null), trust semester-end spare for 0-margin check
  // so 100% (1/1 or 2/2 with left = 20, spare = 5) is green "Can skip · 5 spare", not red "Can't skip".
  if (spare !== Infinity && spare < u) {
    return {
      pct: now,
      t,
      level: 'cant_skip',
      ...ADVICE_META.cant_skip,
      spare: Math.max(0, spare),
      detail: spare === 0 ? `drops below ${Math.round(t)}%` : `${spare} left`,
    };
  }

  // Without known remaining classes, skipping past the current target limit is red Can't skip
  if (left == null && afterOneSkip < t) {
    return {
      pct: now,
      t,
      level: 'cant_skip',
      ...ADVICE_META.cant_skip,
      spare: spare === Infinity ? Infinity : Math.max(0, spare),
      detail: `drops below ${Math.round(t)}%`,
    };
  }

  // With semester classes known, if skipping dips right-now % below target while semester stays recoverable, warn gently
  if (left != null && afterOneSkip < t && now < t + 10) {
    return {
      pct: now,
      t,
      level: 'should',
      ...ADVICE_META.should,
      spare,
      detail: `dips to ${Math.round(afterOneSkip)}%`,
    };
  }

  if (spare !== Infinity && spare === u) {
    return {
      pct: now,
      t,
      level: 'should',
      ...ADVICE_META.should,
      spare,
      detail: 'last spare',
    };
  }

  if (now - t < 4 || (afterOneSkip - t < 2.5 && now < t + 10)) {
    return {
      pct: now,
      t,
      level: 'close',
      ...ADVICE_META.close,
      spare,
      detail: spare === Infinity ? 'any' : `${spare} spare`,
    };
  }

  return {
    pct: now,
    t,
    level: 'safe',
    ...ADVICE_META.safe,
    spare,
    detail: spare === Infinity ? 'any' : `${spare} spare`,
  };
};

/**
 * Same advice as above, plus what the percentage becomes after this class:
 *   ifPresent: % if the student attends  (e.g. 77 -> 80)
 *   ifAbsent:  % if the student skips    (e.g. 77 -> 70)
 * `units` is the class's attendanceUnits, so a 2-unit lab moves the number twice as far.
 */
export const adviceOf = (subject, fallbackTarget = 75, units = 1, remainingLeft = null) => {
  const advice = adviceCore(subject, fallbackTarget, units, remainingLeft);
  if (!advice) return advice;

  const attended = Number(subject.attended ?? subject.att ?? 0);
  const held = Number(subject.held ?? 0);
  const u = Math.max(1, Number(units || 1));

  return {
    ...advice,
    attended,
    held,
    ifPresent: afterAttend(attended, held, u),
    ifAbsent: afterSkip(attended, held, u),
  };
};

export const plural = (n, word) =>
  `${n} ${n === 1 ? word : /(s|x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`}`;

/** Returns the incremental (attended, held, remaining) change for transitioning between occurrence statuses. */
export const statusDelta = (prevStatus, nextStatus, units = 1) => {
  const u = Math.max(1, Number(units || 1));
  const wasP = prevStatus === 'present' ? u : 0;
  const wasH = prevStatus === 'present' || prevStatus === 'absent' ? u : 0;
  const nowP = nextStatus === 'present' ? u : 0;
  const nowH = nextStatus === 'present' || nextStatus === 'absent' ? u : 0;
  const wasPending = !prevStatus || prevStatus === 'pending';
  const nowPending = !nextStatus || nextStatus === 'pending';
  const dLeft = (nowPending ? u : 0) - (wasPending ? u : 0);
  return { dAtt: nowP - wasP, dHeld: nowH - wasH, dLeft };
};

/** Applies an optimistic (attended, held, optional remaining) delta to a normalized subject or overall row. */
export const shiftCounts = (row, dAtt, dHeld, dLeft = 0) => {
  if (!row || (!dAtt && !dHeld && !dLeft)) return row;
  const held = Math.max(0, Number(row.held ?? 0) + dHeld);
  const att = Math.max(0, Math.min(held, Number(row.attended ?? row.att ?? 0) + dAtt));
  const pct = held > 0 ? Math.round((att / held) * 1000) / 10 : null;
  const hasLeft = dLeft && Number.isFinite(Number(row.left));
  return {
    ...row,
    held,
    ...(row.attended !== undefined ? { attended: att } : {}),
    ...(row.att !== undefined ? { att } : {}),
    ...(hasLeft ? { left: Math.max(0, Number(row.left) + dLeft) } : {}),
    pct,
  };
};

// Theme-aware tone colour helpers for React Native
export const getTonePalette = (c) => ({
  text: {
    ink: c.ink,
    brand: c.brandFg,
    green: c.okInk || c.okFg,
    amber: c.warnInk || c.warnFg,
    red: c.badInk || c.badFg,
    neutral: c.muted,
  },
  box: {
    brand: { backgroundColor: c.brandBg, borderColor: c.brandLine, color: c.brandFg },
    green: { backgroundColor: c.okBg, borderColor: c.okLine, color: c.okInk || c.okFg },
    amber: { backgroundColor: c.warnBg, borderColor: c.warnLine, color: c.warnInk || c.warnFg },
    red: { backgroundColor: c.badBg, borderColor: c.badLine, color: c.badInk || c.badFg },
    neutral: { backgroundColor: c.inset, borderColor: c.line, color: c.body },
  },
  dot: {
    brand: c.brandDot || c.accent,
    green: c.okSolid,
    amber: c.warnSolid,
    red: c.badSolid,
    neutral: c.faint,
  },
});