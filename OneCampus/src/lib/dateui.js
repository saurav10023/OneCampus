const DAY = 86400000;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const isoOf = (d) => (d ? String(d).slice(0, 10) : '');
const utc = (iso) => new Date(`${isoOf(iso)}T00:00:00Z`);

export const todayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const dayNum = (iso) => utc(iso).getUTCDate();
export const monthShort = (iso) => {
  const d = utc(iso);
  return Number.isNaN(d.getTime()) ? '' : SHORT_MONTHS[d.getUTCMonth()];
};
export const monthKey = (iso) => isoOf(iso).slice(0, 7);
export const monthLabel = (iso) => {
  const d = utc(iso);
  return Number.isNaN(d.getTime()) ? '' : `${LONG_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

export const daysBetween = (a, b) => Math.round((utc(b).getTime() - utc(a).getTime()) / DAY) + 1;

export const semesterProgress = (start, end) => {
  const s = utc(start).getTime();
  const e = utc(end).getTime();
  const now = utc(todayISO()).getTime();

  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return { pct: 0, state: 'unknown', label: '' };

  if (now < s) {
    const d = Math.round((s - now) / DAY);
    return { pct: 0, state: 'upcoming', label: `Starts in ${d} day${d === 1 ? '' : 's'}` };
  }
  if (now > e) return { pct: 100, state: 'ended', label: 'Semester ended' };

  const total = Math.round((e - s) / DAY) + 1;
  const day = Math.round((now - s) / DAY) + 1;
  const left = total - day;
  return {
    pct: Math.round((day / total) * 100),
    state: 'running',
    label: `Day ${day} of ${total} · ${left} day${left === 1 ? '' : 's'} left`,
    day,
    total,
    left,
  };
};
