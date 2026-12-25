export const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const dayLabel = (iso, long = false) => {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleDateString('en-IN', {
      weekday: long ? 'long' : 'short',
      day: 'numeric',
      month: 'short',
      ...(long ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    });
  } catch {
    const wd = long ? WEEKDAYS[d.getUTCDay()] : SHORT_DAYS[d.getUTCDay()];
    const m = SHORT_MONTHS[d.getUTCMonth()];
    return `${wd}, ${d.getUTCDate()} ${m}${long ? ` ${d.getUTCFullYear()}` : ''}`;
  }
};

const ymd = (v) => (v ? String(v).slice(0, 10) : '');

export const todayInZone = (tz) => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Asia/Kolkata' }).format(new Date());
  } catch {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
};

export const nowMinutesInZone = (tz) => {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz || 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24;
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    return h * 60 + m;
  } catch {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  }
};

export const isWithinSetupDates = (isoDate, setup) => {
  const d = ymd(isoDate);
  if (!d || !setup) return true;
  const s = ymd(setup.startDate);
  const e = ymd(setup.endDate);
  if (s && d < s) return false;
  if (e && d > e) return false;
  return true;
};

export const isVisibleClass = (c, setup = null, fallbackDate = null) => {
  if (!c || c.status === 'not_counted') return false;
  const d = ymd(c.date || fallbackDate);
  return d ? isWithinSetupDates(d, setup) : true;
};

export const isScheduleEnded = ({ endDate, timezone, status } = {}) => {
  if (status === 'archived') return false;
  const end = ymd(endDate);
  if (!end) return false;
  return todayInZone(timezone) > end;
};
