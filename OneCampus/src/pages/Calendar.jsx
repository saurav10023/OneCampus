import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Easing, PanResponder, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CalendarDays,
  CalendarRange,
  Columns3,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  ClipboardList,
  Clock,
  Search,
  X,
  XCircle,
  GraduationCap,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react-native';
import { attendanceApi, eventsApi, occurrencesApi, errMsg, toDateInput } from '@/api/endpoints';
import { normOcc } from '@/api/home';
import { useLocation, useOutletContext, useSearchParams } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { overallOf, readRow, rowsOf } from '@/lib/attendance';
import { scheduleIdle, getCached, hydratePersistedValue, isSameSnapshot, setCached } from '@/lib/appCache';
import {
  enqueueOfflineMark,
  flushOfflineQueue,
  getNetworkOffline,
  isNetworkOfflineError,
  overlayQueuedMarksOnDays,
  useNetworkOffline,
  useOfflineQueue,
  useOnReconnect,
} from '@/lib/offlineQueue';
import { isVisibleClass, nowMinutesInZone, todayInZone } from '@/lib/dates';
import { MarkButtons, projectAttendance } from '@/components/AttendanceClassRow';
import HolidayBanner, { FreeDayBanner, collectDayHolidays, isHolidayClass, isHolidayEvent, isWeekendIso } from '@/components/HolidayBanner';
import SetupEndedPrompt from '@/components/SetupEndedPrompt';
import SyncStatusPill from '@/components/SyncStatusPill';
import { Modal, PageHeader, PageSpinner } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

/* ───────── Smoked liquid glass (dark) / Soft clay (light) matching Frontend ───────── */
const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.10)';
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';

const alpha = (c, a, fallback) => {
  const m = typeof c === 'string' && /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
/* Soft colour wash */
const tint = (color, dark) => ({
  backgroundColor: alpha(color, dark ? 0.12 : 0.1, dark ? LINE : '#F1F5F9'),
  borderWidth: 1,
  borderColor: alpha(color, dark ? 0.30 : 0.26, dark ? LINE : 'rgba(15,23,42,0.08)'),
});
/* Smoked card surface */
const cardSurface = (colors, dark) => ({
  backgroundColor: dark ? (colors.cardSurface || '#0D1017') : colors.surface,
  borderWidth: 1,
  borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});
/* Inset control / row surface */
const tile = (colors) => ({
  backgroundColor: colors.inset,
  borderWidth: 1,
  borderColor: colors.line,
});
const lineOf = (colors, dark) => (dark ? LINE : colors.line);
/* Primary action: white in dark mode, accent in light */
const solidOf = (colors, dark) => (dark ? SOLID : colors.accent);
const onSolidOf = (dark) => (dark ? ON_SOLID : '#FFFFFF');
const accentText = (colors) => colors.accentSoft || colors.accent;
/* Text colour that stays readable on a solid fill (white text disappears on amber and green). */
const inkOn = (c) => {
  const m = typeof c === 'string' && /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return '#FFFFFF';
  const n = parseInt(m[1], 16);
  const lin = (v) => (v <= 10 ? v / 3294.6 : (((v / 255) + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return lum > 0.24 ? ON_SOLID : '#FFFFFF';
};
const SLOP = { top: 6, bottom: 6, left: 3, right: 3 };

const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  return <View style={[cardSurface(colors, dark), styles.panel, style]}>{children}</View>;
};

const PrimaryBtn = ({ icon: Icon, label, onPress, a11y, style }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={a11y || label}
      style={[styles.addLink, { backgroundColor: solidOf(colors, dark) }, style]}
    >
      {Icon ? <Icon size={14} color={onSolidOf(dark)} /> : null}
      <Text style={[styles.addLinkText, { color: onSolidOf(dark) }]}>{label}</Text>
    </TouchableOpacity>
  );
};

/* Each view keeps its own icon colour */
const VIEW_TABS = [
  { key: 'year', label: 'Year', icon: CalendarRange, color: '#EC4899' },
  { key: 'month', label: 'Month', icon: CalendarDays, color: '#8B5CF6' },
  { key: 'week', label: 'Week', icon: Columns3, color: '#3B82F6' },
  { key: 'day', label: 'Day', icon: Clock, color: '#10B981' },
  { key: 'agenda', label: 'Agenda', icon: ClipboardList, color: '#F59E0B' },
];

const DAY = 86400000;
const toUtc = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (t) => new Date(t).toISOString().slice(0, 10);
const addDays = (iso, n) => fromUtc(toUtc(iso) + n * DAY);
const diffDays = (a, b) => Math.round((toUtc(b) - toUtc(a)) / DAY);
const dowMon = (iso) => (new Date(toUtc(iso)).getUTCDay() + 6) % 7;
const monthKey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
const gridFor = (y, m) => {
  const first = `${monthKey(y, m)}-01`;
  const start = addDays(first, -dowMon(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};
const shiftMonth = (y, m, n) => {
  const t = new Date(Date.UTC(y, m + n, 1));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() };
};

const todayIn = (tz) => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Asia/Kolkata' }).format(new Date());
  } catch {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
};

const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const fmtMonthYear = (iso) => {
  const d = new Date(toUtc(iso));
  return `${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const fmtLong = (iso) => {
  const d = new Date(toUtc(iso));
  return `${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const fmtWeekday = (iso) => DAYS_LONG[new Date(toUtc(iso)).getUTCDay()];
const fmtDm = (iso) => {
  const d = new Date(toUtc(iso));
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
};

const occList = (res) => {
  if (Array.isArray(res)) return res;
  for (const x of [res, res?.data, res?.data?.data]) if (Array.isArray(x?.occurrences)) return x.occurrences;
  return [];
};
const occDate = (o) => String(o?.date ?? o?.occurrenceDate ?? o?.day ?? '').slice(0, 10);
const byStart = (a, b) => String(a.start).localeCompare(String(b.start));
const normEv = (e) => {
  const start = toDateInput(e.startDate ?? e.date ?? e.start);
  const end = toDateInput(e.endDate ?? e.end) || start;
  return {
    id: e.id ?? e._id ?? `${e.title}-${start}`,
    title: e.title || e.name || 'Event',
    type: e.type || 'other',
    start,
    end,
    draft: e.confirmed === false,
  };
};
const rangeText = (e) => (e.start === e.end ? fmtDm(e.start) : `${fmtDm(e.start)} – ${fmtDm(e.end)}`);
const lengthText = (e) => {
  const n = diffDays(e.start, e.end) + 1;
  return n > 1 ? plural(n, 'day', 'days') : '1 day';
};

const STATUS = {
  present: { label: 'Present', icon: CheckCircle2, toneKey: 'ok' },
  absent: { label: 'Absent', icon: XCircle, toneKey: 'bad' },
  excused: { label: 'Excused', icon: ShieldCheck, toneKey: 'info' },
  cancelled: { label: 'Cancelled', icon: Ban, toneKey: 'mute' },
  not_counted: { label: 'Not counted', icon: CircleDashed, toneKey: 'warn' },
  pending: { label: 'Upcoming', icon: Clock, toneKey: 'brand' },
  unmarked: { label: 'Not marked', icon: AlertCircle, toneKey: 'warn' },
};

const DOT = {
  present: '#10B981',
  absent: '#F43F5E',
  excused: '#0EA5E9',
  cancelled: '#9AA0B5',
  not_counted: '#F59E0B',
};

const statusFor = (c, date, today) =>
  c.status === 'pending' ? (date < today ? STATUS.unmarked : STATUS.pending) : STATUS[c.status] || STATUS.pending;

const EV = {
  holiday: { label: 'Holiday', icon: Sun, toneKey: 'warn' },
  exam: { label: 'Exam', icon: GraduationCap, toneKey: 'bad' },
  quiz: { label: 'Quiz', icon: ClipboardList, toneKey: 'info' },
  other: { label: 'Event', icon: Sparkles, toneKey: 'violet' },
};
const evTone = (e) => EV[e.type] || EV.other;

const isLate = (c, date, today) => c.status === 'pending' && date < today;

const Dot = ({ c, onDark, late }) => {
  const base = late ? DOT.not_counted : DOT[c.status];
  const col = c.color || '#4F46E5';
  return (
    <View
      style={[
        styles.dot,
        base
          ? { backgroundColor: base, borderWidth: onDark ? 1 : 0, borderColor: 'rgba(255,255,255,0.85)' }
          : { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: onDark ? '#FFFFFF' : col },
      ]}
    />
  );
};

const codeOf = (c) => {
  const raw = String(c.code || c.name || '');
  return raw.length > 7 && !c.code ? raw.split(/\s+/).map((w) => w[0]).join('').slice(0, 5).toUpperCase() : raw;
};
const classColor = (c, late) => (late ? DOT.not_counted : DOT[c.status] || c.color || '#4F46E5');
const countable = (list) => list.filter((c) => c.status !== 'cancelled' && c.status !== 'not_counted');

/* ───────── Zoom ───────── */
const ZOOMS = {
  month: { min: 52, max: 156, base: 68, step: 26 }, // day cell height
  time: { min: 36, max: 144, base: 60, step: 18 }, // height of one hour
  agenda: { min: 0, max: 2, base: 1, step: 1 }, // detail level
};
const zoomKind = (view) => (view === 'month' ? 'month' : view === 'week' || view === 'day' ? 'time' : view === 'agenda' ? 'agenda' : null);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const NATIVE = Platform.OS !== 'web';

// Remembered while the app is open, so leaving the screen keeps your view and zoom.
const prefs = { view: 'month', zoom: { month: ZOOMS.month.base, time: ZOOMS.time.base, agenda: ZOOMS.agenda.base }, hidden: {} };

/* ───────── Time helpers ───────── */
const toMin = (s) => {
  const m = /(\d{1,2}):(\d{2})\s*([ap]m)?/i.exec(String(s || ''));
  if (!m) return null;
  let h = Number(m[1]);
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0);
  return h * 60 + Number(m[2]);
};
const hourLabel = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
const nowMinutes = (tz) => {
  try {
    return toMin(new Intl.DateTimeFormat('en-GB', { timeZone: tz || 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()));
  } catch {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }
};
const inDays = (n) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `in ${n} days`);

/* Side-by-side columns for classes that overlap in time */
const layoutDay = (classes) => {
  const items = classes
    .map((c) => {
      const s = toMin(c.start);
      if (s === null) return null;
      const e = toMin(c.end);
      return { c, s, e: e !== null && e > s ? e : s + 60, col: 0, cols: 1 };
    })
    .filter(Boolean)
    .sort((a, b) => a.s - b.s || b.e - a.e);
  let group = [];
  let ends = [];
  let groupEnd = -1;
  const flush = () => {
    group.forEach((it) => (it.cols = ends.length));
    group = [];
    ends = [];
  };
  items.forEach((it) => {
    if (it.s >= groupEnd) flush();
    let col = ends.findIndex((end) => end <= it.s);
    if (col < 0) col = ends.length;
    ends[col] = it.e;
    it.col = col;
    group.push(it);
    groupEnd = Math.max(groupEnd, it.e);
  });
  flush();
  return items;
};

/* Stack multi-day events into lanes so they draw as one continuous bar */
const laneEvents = (days, events) => {
  const first = days[0];
  const last = days[days.length - 1];
  const lanes = [];
  return events
    .filter((e) => e.start <= last && e.end >= first)
    .sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end))
    .map((e) => {
      // visible columns can skip weekends, so find positions instead of subtracting dates
      const from = days.findIndex((d) => d >= e.start && d <= e.end);
      if (from < 0) return null;
      let to = from;
      while (to + 1 < days.length && days[to + 1] <= e.end) to += 1;
      let lane = lanes.findIndex((end) => end < from);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = to;
      return { e, from, to, lane, startsHere: e.start >= days[from], endsHere: e.end <= days[to] };
    })
    .filter(Boolean);
};

const EventBar = ({ seg, count, top, height, colors, label }) => {
  const t = toneFor(colors, evTone(seg.e).toneKey);
  return (
    <View
      style={{
        position: 'absolute',
        top,
        height,
        left: `${(seg.from * 100) / count}%`,
        width: `${((seg.to - seg.from + 1) * 100) / count}%`,
        paddingLeft: seg.startsHere ? 3 : 0,
        paddingRight: seg.endsHere ? 3 : 0,
      }}
    >
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          paddingHorizontal: label ? 4 : 0,
          backgroundColor: t.solid,
          opacity: seg.e.draft ? 0.6 : 1,
          borderTopLeftRadius: seg.startsHere ? 4 : 0,
          borderBottomLeftRadius: seg.startsHere ? 4 : 0,
          borderTopRightRadius: seg.endsHere ? 4 : 0,
          borderBottomRightRadius: seg.endsHere ? 4 : 0,
        }}
      >
        {label ? <Text numberOfLines={1} style={[styles.barText, { color: inkOn(t.solid) }]}>{seg.e.title}</Text> : null}
      </View>
    </View>
  );
};

/* ───────── Month view: content grows smoothly with the cell height ───────── */
const WeekRow = ({ days, mk, height, selected, today, classesOn, events, onPick, onAdd, colors }) => {
  const { dark } = useThemeTokens();
  const labelled = height >= 68;
  const barH = labelled ? 15 : 5;
  const maxLanes = height >= 104 ? 3 : 2;
  const segs = laneEvents(days, events);
  const lanes = Math.min(maxLanes, segs.reduce((n, s) => Math.max(n, s.lane + 1), 0));
  const barsH = lanes * (barH + 2);

  return (
    <View style={[styles.mRow, { borderTopColor: lineOf(colors, dark) }]}>
      {days.map((d, i) => {
        const inMonth = d.slice(0, 7) === mk;
        const isToday = d === today;
        const on = d === selected;
        const classes = classesOn(d);
        const dayEvents = events.filter((e) => e.start <= d && e.end >= d);
        const hasHoliday =
          dayEvents.some((e) => isHolidayEvent(e)) ||
          (classes.length > 0 && classes.every((c) => isHolidayClass(c)));
        const activeClasses = hasHoliday ? [] : classes.filter((c) => c.status !== 'cancelled');
        const hidden = hasHoliday ? 0 : segs.filter((s) => s.lane >= maxLanes && s.from <= i && s.to >= i).length;
        const room = height >= 104 ? Math.max(0, Math.floor((height - 30 - barsH) / 16)) : 0;
        const shown = room >= activeClasses.length ? activeClasses.length : Math.max(0, room - 1);
        return (
          <TouchableOpacity
            key={d}
            onPress={() => onPick(d)}
            onLongPress={() => onAdd(d)}
            delayLongPress={350}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`${fmtLong(d)}${dayEvents.length ? `, ${dayEvents.map((e) => e.title).join(', ')}` : ''}${activeClasses.length ? `, ${plural(activeClasses.length, 'class', 'classes')}` : ''}`}
            style={[
              styles.mCell,
              {
                height,
                backgroundColor: hasHoliday
                  ? (dark ? 'rgba(245,158,11,0.13)' : 'rgba(245,158,11,0.10)')
                  : i >= 5
                    ? (dark ? 'rgba(255,255,255,0.03)' : colors.inset)
                    : 'transparent',
                borderColor: hasHoliday ? (dark ? 'rgba(251,191,36,0.32)' : 'rgba(245,158,11,0.36)') : 'transparent',
                borderWidth: hasHoliday ? 1 : 0,
              },
              on && tint(hasHoliday ? '#F59E0B' : colors.accent, dark),
              on && { borderWidth: 1, borderColor: hasHoliday ? '#F59E0B' : colors.accent, borderTopColor: hasHoliday ? '#F59E0B' : colors.accent },
            ]}
          >
            <View style={{ opacity: inMonth ? 1 : 0.45 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={[styles.mNum, isToday && { backgroundColor: hasHoliday ? '#F59E0B' : colors.accent }]}>
                  <Text style={[styles.mNumText, { color: isToday ? inkOn(colors.accent) : hasHoliday ? (dark ? '#FCD34D' : '#B45309') : colors.ink }]}>{Number(d.slice(8))}</Text>
                </View>
                {hasHoliday ? <Sun size={11} color={dark ? '#FCD34D' : '#B45309'} /> : null}
              </View>
              <View style={{ height: barsH }} />
              {hasHoliday ? null : shown ? (
                activeClasses.slice(0, shown).map((c) => (
                  <View key={c.id} style={[styles.mClass, { borderLeftColor: classColor(c, isLate(c, d, today)), backgroundColor: alpha(classColor(c, isLate(c, d, today)), dark ? 0.24 : 0.14, colors.surface) }]}>
                    <Text numberOfLines={1} style={[styles.mClassText, { color: colors.ink }, c.status === 'cancelled' && styles.struck]}>{codeOf(c)}</Text>
                  </View>
                ))
              ) : activeClasses.length ? (
                <View style={styles.mDots}>
                  {activeClasses.slice(0, 4).map((c) => <Dot key={c.id} c={c} late={isLate(c, d, today)} />)}
                  {activeClasses.length > 4 ? <Text style={[styles.moreDots, { color: colors.body }]}>+{activeClasses.length - 4}</Text> : null}
                </View>
              ) : null}
              {!hasHoliday && ((shown && shown < activeClasses.length) || hidden) ? (
                <Text numberOfLines={1} style={[styles.mMore, { color: colors.muted }]}>+{(shown ? activeClasses.length - shown : 0) + hidden}</Text>
              ) : null}
            </View>
          </TouchableOpacity>
        );
      })}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top: 27 }]}>
        {segs.filter((s) => s.lane < maxLanes).map((s) => (
          <EventBar key={s.e.id} seg={s} count={7} top={s.lane * (barH + 2)} height={barH} colors={colors} label={labelled} />
        ))}
      </View>
    </View>
  );
};

/* ───────── Week / Day view: real timeline ───────── */
const GUTTER = 40;
const TimeGrid = ({ days, hourH, today, now, selected, classesOn, events, onPick, onSelect, onAdd, colors }) => {
  const { dark } = useThemeTokens();
  const single = days.length === 1;
  const laid = days.map((d) => layoutDay(classesOn(d)));
  const all = laid.flat();
  const first = Math.floor(Math.min(8 * 60, ...all.map((x) => x.s)) / 60);
  const last = Math.ceil(Math.max(18 * 60, ...all.map((x) => x.e)) / 60);
  const hours = Array.from({ length: last - first }, (_, i) => first + i);
  const y = (min) => ((min - first * 60) / 60) * hourH;
  const segs = laneEvents(days, events);
  const lanes = segs.reduce((n, s) => Math.max(n, s.lane + 1), 0);
  const showNow = days.includes(today) && now >= first * 60 && now <= last * 60;

  return (
    <View style={{ marginTop: 10 }}>
      {!single ? (
        <View style={{ flexDirection: 'row', paddingLeft: GUTTER }}>
          {days.map((d) => (
            <TouchableOpacity key={d} onPress={() => onSelect(d)} style={styles.tHead} accessibilityLabel={`Open ${fmtLong(d)}`}>
              <Text style={[styles.tDow, { color: d === today ? accentText(colors, dark) : colors.muted }]}>{WEEK[dowMon(d)].toUpperCase()}</Text>
              <View style={[styles.tNum, d === today ? { backgroundColor: colors.accent } : d === selected ? { backgroundColor: colors.brandBg } : null]}>
                <Text style={[styles.tNumText, { color: d === today ? inkOn(colors.accent) : colors.ink }]}>{Number(d.slice(8))}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {lanes ? (
        <View style={[styles.allDay, { borderColor: lineOf(colors, dark) }]}>
          <Text style={[styles.tHour, { color: colors.muted, width: GUTTER }]}>all day</Text>
          <View style={{ flex: 1, height: lanes * 20 }}>
            {segs.map((s) => (
              <EventBar key={s.e.id} seg={s} count={days.length} top={s.lane * 20} height={18} colors={colors} label />
            ))}
            <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
              {days.map((d) => <TouchableOpacity key={d} style={{ flex: 1 }} onPress={() => onPick(d)} accessibilityLabel={`Events on ${fmtLong(d)}`} />)}
            </View>
          </View>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', paddingTop: 8 }}>
        <View style={{ width: GUTTER, height: hours.length * hourH }}>
          {hours.map((h) => (
            <Text key={h} style={[styles.tHour, { color: colors.muted, position: 'absolute', top: y(h * 60) - 7 }]}>{hourLabel(h)}</Text>
          ))}
        </View>
        <View style={{ flex: 1, height: hours.length * hourH }}>
          {hours.map((h) => (
            <View key={h} style={[styles.tLine, { top: y(h * 60), backgroundColor: lineOf(colors, dark) }]} />
          ))}
          <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
            {days.map((d, i) => (
              <View key={d} style={[styles.tCol, { borderLeftColor: lineOf(colors, dark) }]}>
                <TouchableOpacity activeOpacity={1} style={StyleSheet.absoluteFill} onPress={() => onSelect(d, true)} onLongPress={() => onAdd(d)} accessibilityLabel={`${fmtLong(d)}, long press to add an event`} />
                {laid[i].map(({ c, s, e, col, cols }) => {
                  const h = Math.max(18, y(e) - y(s) - 2);
                  const hue = c.color || colors.accent;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => onPick(d)}
                      accessibilityLabel={`${c.name || c.code}, ${c.start} to ${c.end}, ${statusFor(c, d, today).label}`}
                      style={[
                        styles.tBlock,
                        {
                          top: y(s) + 1,
                          height: h,
                          left: `${(col * 100) / cols}%`,
                          width: `${100 / cols}%`,
                        },
                      ]}
                    >
                      <View style={[styles.tBlockIn, tint(hue, dark), { borderLeftWidth: single ? 3 : 2, borderLeftColor: hue }, !single && styles.tBlockNarrow]}>
                        <View style={styles.tBlockTop}>
                          {single && (DOT[c.status] || isLate(c, d, today)) ? <Dot c={c} late={isLate(c, d, today)} /> : null}
                          <Text numberOfLines={1} style={[styles.tName, { color: colors.ink }, c.status === 'cancelled' && styles.struck]}>
                            {single ? c.name || c.code : codeOf(c)}
                          </Text>
                        </View>
                        {h >= 34 ? (
                          <Text numberOfLines={1} style={[styles.tMeta, { color: colors.body }]}>
                            {single ? [`${c.start}–${c.end || ''}`, c.type, c.room].filter(Boolean).join(' · ') : c.start}
                          </Text>
                        ) : null}
                        {!single && h >= 50 && c.room ? <Text numberOfLines={1} style={[styles.tMeta, { color: colors.muted }]}>{c.room}</Text> : null}
                        {!single && h >= 44 && (DOT[c.status] || isLate(c, d, today)) ? (
                          <View style={{ marginTop: 3 }}><Dot c={c} late={isLate(c, d, today)} /></View>
                        ) : null}
                        {single && h >= 56 ? <Text style={[styles.tMeta, { color: colors.muted }]}>{statusFor(c, d, today).label}</Text> : null}
                      </View>
                    </TouchableOpacity>
                  );
                })}
                {showNow && d === today ? (
                  <View pointerEvents="none" style={[styles.nowLine, { top: y(now) }]}>
                    <View style={styles.nowDot} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
};

/* ───────── Year view ───────── */
const YearView = ({ year, today, events, onMonth, colors }) => {
  const { dark } = useThemeTokens();
  const { width } = useWindowDimensions();
  const cols = width < 600 ? 2 : width < 900 ? 3 : 4;
  return (
  <View style={styles.yearGrid}>
    {MONTHS_LONG.map((name, m) => {
      const mk = monthKey(year, m);
      const first = `${mk}-01`;
      const count = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
      const cells = [...Array(dowMon(first)).fill(null), ...Array.from({ length: count }, (_, i) => addDays(first, i))];
      return (
        <TouchableOpacity key={name} onPress={() => onMonth(year, m)} style={[styles.yearMonth, { width: `${100 / cols}%` }]} accessibilityLabel={`Open ${name} ${year}`}>
          <View style={[styles.yearTile, mk === today.slice(0, 7) ? tint(colors.accent, dark) : tile(colors, dark)]}>
          <Text style={[styles.yearName, { color: mk === today.slice(0, 7) ? accentText(colors, dark) : colors.ink }]}>{cols === 2 ? name : name.slice(0, 3)}</Text>
          <View style={styles.yearDays}>
            {cells.map((d, i) => {
              const ev = d ? events.find((e) => e.start <= d && e.end >= d) : null;
              const tone = ev ? toneFor(colors, evTone(ev).toneKey) : null;
              return (
                <View key={d || `x${i}`} style={styles.yearCell}>
                  {d ? (
                    <View style={[styles.yearDot, d === today ? { backgroundColor: colors.accent } : tone ? { backgroundColor: tone.solid } : null]}>
                      <Text style={[styles.yearNum, { color: d === today ? inkOn(colors.accent) : tone ? inkOn(tone.solid) : colors.body }]}>{Number(d.slice(8))}</Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
          </View>
        </TouchableOpacity>
      );
    })}
  </View>
  );
};

/* ───────── Tap a start day, then an end day ───────── */
const RangePicker = ({ start, end, onChange, colors }) => {
  const [cur, setCur] = useState({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 });
  const [picking, setPicking] = useState(false); // true after the first tap
  const { dark } = useThemeTokens();
  const mk = monthKey(cur.y, cur.m);
  const days = gridFor(cur.y, cur.m);
  const tap = (d) => {
    if (picking && d >= start && diffDays(start, d) < 60) {
      onChange(start, d);
      setPicking(false);
    } else {
      onChange(d, d);
      setPicking(true);
    }
  };
  const arrow = (n, Icon, label) => (
    <TouchableOpacity onPress={() => setCur(shiftMonth(cur.y, cur.m, n))} accessibilityRole="button" accessibilityLabel={label} hitSlop={SLOP} style={[styles.stepBtn, tile(colors, dark)]}>
      <Icon size={16} color={colors.ink} />
    </TouchableOpacity>
  );
  return (
    <View style={[styles.range, tile(colors, dark)]}>
      <View style={styles.mPickerHead}>
        {arrow(-1, ChevronLeft, 'Previous month')}
        <Text style={[styles.rangeTitle, { color: colors.ink }]}>{fmtMonthYear(`${mk}-01`)}</Text>
        {arrow(1, ChevronRight, 'Next month')}
      </View>
      <View style={styles.rangeGrid}>
        {WEEK.map((w) => <Text key={w} style={[styles.rangeDow, { color: colors.muted }]}>{w.slice(0, 2)}</Text>)}
        {days.map((d) => {
          const edge = d === start || d === end;
          const within = d >= start && d <= end;
          return (
            <TouchableOpacity key={d} onPress={() => tap(d)} accessibilityLabel={fmtLong(d)} style={[styles.rangeCell, within && { backgroundColor: alpha(colors.accent, dark ? 0.22 : 0.12, colors.brandBg) }]}>
              <View style={[styles.mNum, edge && { backgroundColor: colors.accent }]}>
                <Text style={[styles.mNumText, { color: edge ? inkOn(colors.accent) : colors.ink, opacity: d.slice(0, 7) === mk || edge ? 1 : 0.35 }]}>{Number(d.slice(8))}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
      <Text style={[styles.rangeHint, { color: colors.body }]}>
        {start === end ? `${fmtDm(start)}${picking ? ' · tap another day for a range (up to 60 days)' : ' · tap a day to change'}` : `${fmtDm(start)} – ${fmtDm(end)} · ${diffDays(start, end) + 1} days`}
      </Text>
    </View>
  );
};

/* One day as a block (week + agenda views). Zoom changes how much is shown. */
const DayBlock = ({ date, classes, events, today, zoom, colors, onPress, active }) => {
  const { dark } = useThemeTokens();
  const isToday = date === today;
  const past = date < today;
  const counted = countable(classes);
  const done = counted.filter((c) => c.status !== 'pending').length;
  const d = new Date(toUtc(date));
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => onPress(date)}
      style={[
        styles.dayBlock,
        tile(colors, dark),
        active && { borderWidth: 1.5, borderColor: colors.accent, borderTopColor: colors.accent },
        { opacity: past && !isToday ? 0.85 : 1 },
      ]}
    >
      <View style={[styles.dayBadge, isToday ? { backgroundColor: colors.accent } : tint(colors.accent, dark)]}>
        <Text style={[styles.dayBadgeDow, { color: isToday ? inkOn(colors.accent) : colors.muted }]}>{DAYS_LONG[d.getUTCDay()].slice(0, 3).toUpperCase()}</Text>
        <Text style={[styles.dayBadgeNum, { color: isToday ? inkOn(colors.accent) : colors.ink }]}>{d.getUTCDate()}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
        <View style={styles.dayHead}>
          <Text numberOfLines={1} style={[styles.dayHeadText, { color: colors.ink }]}>
            {isToday ? 'Today' : fmtDm(date)}
          </Text>
          <Text style={[styles.dayHeadMeta, { color: colors.muted }]}>
            {counted.length ? (date > today ? plural(counted.length, 'class', 'classes') : `${done}/${counted.length} marked`) : classes.length ? 'no counted classes' : events.length ? '' : 'Free day'}
          </Text>
        </View>

        {events.map((e) => {
          const t = toneFor(colors, evTone(e).toneKey);
          const Icon = evTone(e).icon;
          return (
            <View key={e.id} style={[styles.dayEv, tint(t.solid, dark)]}>
              <Icon size={12} color={t.tx} />
              <Text numberOfLines={1} style={[styles.dayEvText, { color: t.tx }]}>{e.title}</Text>
            </View>
          );
        })}

        {classes.length ? (
          zoom === 0 ? (
            <View style={[styles.dotsRow, { marginTop: 0 }]}>
              {classes.map((c) => <Dot key={c.id} c={c} late={isLate(c, date, today)} />)}
              <Text style={[styles.moreDots, { color: colors.body, marginLeft: 3 }]}>{plural(classes.length, 'class', 'classes')}</Text>
            </View>
          ) : (
            classes.map((c) => {
              const st = statusFor(c, date, today);
              const tone = toneFor(colors, st.toneKey);
              return (
                <View key={c.id} style={styles.dayClass}>
                  <View style={[styles.dayClassBar, { backgroundColor: c.color || colors.accent }]} />
                  <Text style={[styles.dayClassTime, { color: colors.body }]}>{c.start}</Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      numberOfLines={1}
                      style={[styles.dayClassName, { color: colors.ink }, c.status === 'cancelled' && { textDecorationLine: 'line-through', opacity: 0.6 }]}
                    >
                      {c.name || c.code}
                    </Text>
                    {zoom === 2 && (c.room || c.type) ? (
                      <Text numberOfLines={1} style={[styles.dayClassMeta, { color: colors.muted }]}>
                        {[c.end ? `till ${c.end}` : null, c.type, c.room].filter(Boolean).join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                  <View style={[styles.dayStatus, tint(tone.solid, dark)]}>
                    <Text style={[styles.dayStatusText, { color: tone.tx }]}>{st.label}</Text>
                  </View>
                </View>
              );
            })
          )
        ) : null}
      </View>
    </TouchableOpacity>
  );
};

/* Month + year quick jump */
const MonthPicker = ({ cursor, today, colors, onPick }) => {
  const [year, setYear] = useState(cursor.y);
  const { dark } = useThemeTokens();
  return (
    <View style={[styles.mPicker, tile(colors, dark)]}>
      <View style={styles.mPickerHead}>
        <TouchableOpacity onPress={() => setYear(year - 1)} accessibilityRole="button" accessibilityLabel="Previous year" hitSlop={SLOP} style={[styles.stepBtn, tile(colors, dark)]}>
          <ChevronLeft size={16} color={colors.ink} />
        </TouchableOpacity>
        <Text style={[styles.mPickerYear, { color: colors.ink }]}>{year}</Text>
        <TouchableOpacity onPress={() => setYear(year + 1)} accessibilityRole="button" accessibilityLabel="Next year" hitSlop={SLOP} style={[styles.stepBtn, tile(colors, dark)]}>
          <ChevronRight size={16} color={colors.ink} />
        </TouchableOpacity>
      </View>
      <View style={styles.mPickerGrid}>
        {MONTHS_SHORT.map((m, i) => {
          const on = year === cursor.y && i === cursor.m;
          const isNow = monthKey(year, i) === today.slice(0, 7);
          return (
            <TouchableOpacity
              key={m}
              onPress={() => onPick(year, i)}
              style={[
                styles.mPickerCell,
                tile(colors, dark),
                on && { backgroundColor: solidOf(colors, dark), borderColor: solidOf(colors, dark), borderTopColor: solidOf(colors, dark) },
                isNow && !on && { borderWidth: 1, borderColor: colors.accent, borderTopColor: colors.accent },
              ]}
            >
              <Text style={[styles.mPickerText, { color: on ? onSolidOf(dark) : isNow ? accentText(colors, dark) : colors.ink }]}>{m}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const EventCard = ({ e, colors, onDelete }) => {
  const t = evTone(e);
  const Icon = t.icon;
  const c = toneFor(colors, t.toneKey);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const { dark } = useThemeTokens();
  const titleColor = dark ? colors.ink : c.tx;
  // An unconfirmed delete disarms itself, so a later tap cannot remove the event by accident.
  useEffect(() => {
    if (!confirm || busy) return undefined;
    const t = setTimeout(() => setConfirm(false), 3000);
    return () => clearTimeout(t);
  }, [confirm, busy]);
  const del = async () => {
    if (!confirm) return setConfirm(true);
    setBusy(true);
    try {
      await onDelete(e);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };
  return (
    <View style={[styles.eventCard, tint(c.solid, dark), { borderStyle: e.draft ? 'dashed' : 'solid' }]}>
      <View style={[styles.eventEdge, { backgroundColor: c.solid }]} />
      <View style={[styles.eventIconBox, { backgroundColor: alpha(c.solid, dark ? 0.22 : 0.16, colors.surface) }]}>
        <Icon size={17} color={c.tx} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.eventTop}>
          <Text style={[styles.eventTitle, { color: titleColor }]}>{e.title}</Text>
          <View style={[styles.eventBadge, tint(c.solid, dark)]}>
            <Text style={[styles.eventBadgeText, { color: c.tx }]}>
              {t.label}
              {e.draft ? ' (draft)' : ''}
            </Text>
          </View>
        </View>
        <Text style={[styles.eventRange, { color: dark ? colors.body : c.tx }]}>
          {rangeText(e)}
          {e.start !== e.end ? ` · ${lengthText(e)}` : ''}
        </Text>
      </View>
      {onDelete ? (
        <TouchableOpacity
          onPress={del}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={confirm ? `Confirm delete ${e.title}` : `Delete ${e.title}`}
          hitSlop={6}
          style={[
            styles.delBtn,
            confirm
              ? { backgroundColor: colors.badSolid || '#F43F5E', borderColor: colors.badSolid || '#F43F5E' }
              : tile(colors, dark),
          ]}
        >
          {busy ? (
            <ActivityIndicator size="small" color={confirm ? '#FFFFFF' : c.tx} />
          ) : confirm ? (
            <Text style={styles.delConfirmText}>Delete?</Text>
          ) : (
            <Trash2 size={15} color={c.tx} />
          )}
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

/* ───────── Add event form (shown inside the day dialog) ───────── */
const TYPES = ['holiday', 'exam', 'quiz', 'other'];

const AddEventForm = ({ date, initialType = 'other', setupId, colors, onCancel, onSaved }) => {
  const [title, setTitle] = useState('');
  const [type, setType] = useState(TYPES.includes(initialType) ? initialType : 'other');
  const [start, setStart] = useState(date);
  const [days, setDays] = useState(1);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const { dark } = useThemeTokens();

  const end = addDays(start, days - 1);
  const tone = toneFor(colors, evTone({ type }).toneKey);
  const ready = title.trim().length > 0 && !saving;

  const save = async () => {
    if (!title.trim()) return setErr('Give the event a name.');
    setSaving(true);
    setErr('');
    try {
      await eventsApi.create(setupId, { title: title.trim(), type, startDate: start, endDate: end });
      onSaved(start);
    } catch (e) {
      setErr(errMsg(e, 'Could not save this event'));
      setSaving(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      {/* Type */}
      <View style={{ gap: 6 }}>
        <Text style={[styles.formLabel, { color: colors.muted }]}>TYPE</Text>
        <View style={styles.typeRow}>
          {TYPES.map((k) => {
            const meta = EV[k];
            const tc = toneFor(colors, meta.toneKey);
            const on = type === k;
            const Icon = meta.icon;
            return (
              <TouchableOpacity
                key={k}
                onPress={() => setType(k)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[
                  styles.typeChip,
                  on ? { backgroundColor: tc.solid, borderColor: tc.solid } : tint(tc.solid, dark),
                ]}
              >
                <Icon size={15} color={on ? inkOn(tc.solid) : tc.tx} />
                <Text style={[styles.typeText, { color: on ? inkOn(tc.solid) : colors.ink }]}>{meta.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Title */}
      <View style={{ gap: 6 }}>
        <Text style={[styles.formLabel, { color: colors.muted }]}>NAME</Text>
        <TextInput
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            if (err) setErr('');
          }}
          placeholder={type === 'holiday' ? 'e.g. Diwali break' : type === 'exam' ? 'e.g. DBMS mid-sem' : type === 'quiz' ? 'e.g. OS quiz 2' : 'e.g. Tech fest'}
          placeholderTextColor={colors.muted}
          maxLength={80}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={save}
          style={[styles.input, tile(colors, dark), { color: colors.ink }, err && { borderColor: colors.badSolid || '#F43F5E' }]}
        />
      </View>

      {/* Dates */}
      <RangePicker start={start} end={end} colors={colors} onChange={(s, e) => {
        setStart(s);
        setDays(Math.min(60, diffDays(s, e) + 1));
      }} />

      {/* Preview */}
      <View style={[styles.previewRow, tint(tone.solid, dark)]}>
        <View style={[styles.previewDot, { backgroundColor: tone.solid }]} />
        <Text numberOfLines={2} style={{ flex: 1, fontSize: 12.5, color: tone.tx, fontWeight: '600' }}>
          {title.trim() || EV[type].label} · {start === end ? fmtDm(start) : `${fmtDm(start)} – ${fmtDm(end)}`}
          {type === 'holiday' ? '\nClasses on these days may be cancelled.' : ''}
        </Text>
      </View>

      {err ? <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.badFg || colors.warnFg }}>{err}</Text> : null}

      <View style={styles.formBtns}>
        <TouchableOpacity onPress={onCancel} disabled={saving} style={[styles.btn, tile(colors, dark)]}>
          <Text style={[styles.btnText, { color: colors.ink }]}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={save} disabled={!ready} style={[styles.btn, { flex: 1.4, backgroundColor: solidOf(colors, dark), opacity: ready ? 1 : 0.5 }]}>
          {saving ? <ActivityIndicator size="small" color={onSolidOf(dark)} /> : <Plus size={16} color={onSolidOf(dark)} />}
          <Text style={[styles.btnText, { color: onSolidOf(dark) }]}>{saving ? 'Saving…' : 'Add event'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const round1 = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 10) / 10);

const formatImpactLine = (label, pv, status) => {
  if (!pv || pv.present == null) return null;
  const targetPct = round1(pv.present);
  const curPct = round1(pv.current);
  if (status === 'present') {
    return curPct != null ? `${label}: ${curPct}% (Present · tap again to clear)` : null;
  }
  if (curPct == null) {
    return `${label}: ${targetPct}% if Present`;
  }
  const delta = round1(pv.present - pv.current);
  const arrow = `${curPct}% → ${targetPct}%`;
  const deltaStr = delta != null ? ` (${delta > 0 ? `+${delta}` : delta}%)` : '';
  return `${label}: ${arrow}${deltaStr} if Present`;
};

const ClassRow = React.memo(function ClassRow({ c, date, today, colors, att = null, overallAtt = null, busy = false, onMark = null }) {
  const { dark } = useThemeTokens();
  const st = statusFor(c, date, today);
  const StIcon = st.icon;
  const stTone = toneFor(colors, st.toneKey);
  const erpTone = toneFor(colors, 'warn');
  const cancelled = c.status === 'cancelled';
  const locked =
    c.lock === 'official_cancellation' ||
    c.lock === 'outside_range' ||
    c.status === 'not_counted' ||
    c.lock === 'not_counted';
  const future = date > today;
  const hue = c.color || colors.accent;
  const meta = [c.type, c.room, c.attendanceUnits > 1 ? `${c.attendanceUnits} units` : null].filter(Boolean).join(' · ');

  const subjPreview = useMemo(() => projectAttendance(att, c), [att, c]);
  const overallPreview = useMemo(() => projectAttendance(overallAtt, c), [overallAtt, c]);
  const subjImpact = !locked && onMark ? formatImpactLine(c.code || c.name || 'Subject', subjPreview, c.status) : null;
  const overallImpact = !locked && onMark ? formatImpactLine('Overall', overallPreview, c.status) : null;
  const erpExtraTotal = (att?.extra?.attendedCount || 0) + (att?.extra?.missedCount || 0);
  const erpCountWarning = Boolean(att?.hasErp && date < today && (!c.status || c.status === 'pending'));

  return (
    <View style={[styles.classRow, tint(hue, dark)]}>
      <View style={[styles.classEdge, { backgroundColor: hue }]} />
      <View style={styles.classRowTop}>
        <View style={styles.timeBox}>
          <Text style={[styles.timeStart, { color: colors.ink }]}>{c.start}</Text>
          <Text style={[styles.timeEnd, { color: colors.muted }]}>{c.end}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={[styles.className, { color: colors.ink }, cancelled && styles.struck]}>
            {c.name || c.code}
          </Text>
          {meta ? (
            <View style={styles.metaItem}>
              <MapPin size={11} color={colors.muted} />
              <Text numberOfLines={1} style={[styles.metaText, { color: colors.muted }]}>{meta}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.classRightCol}>
          <View style={[styles.stPill, tint(stTone.solid, dark)]}>
            <StIcon size={11} color={stTone.tx} />
            <Text style={[styles.stPillText, { color: stTone.tx }]}>{st.label}</Text>
          </View>
          {att?.hasErp ? (
            <View style={[styles.erpBadge, tint(erpTone.solid, dark)]}>
              <Text style={[styles.erpBadgeText, { color: erpTone.tx }]}>
                {erpExtraTotal > 0 ? `ERP +${erpExtraTotal}` : 'ERP matched'}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {subjImpact || overallImpact ? (
        <View style={[styles.impactBox, { backgroundColor: alpha(colors.ink, dark ? 0.06 : 0.04, 'transparent') }]}>
          {subjImpact ? (
            <Text style={[styles.impactText, { color: colors.body }]}>{subjImpact}</Text>
          ) : null}
          {overallImpact ? (
            <Text style={[styles.impactText, { color: colors.muted }]}>{overallImpact}</Text>
          ) : null}
          {erpCountWarning ? (
            <View style={styles.erpHintRow}>
              <AlertTriangle size={12} color={erpTone.tx} />
              <Text style={[styles.erpHintText, { color: erpTone.tx }]}>
                Matched with ERP earlier — marking adds to your count
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {!locked && onMark ? (
        <MarkButtons
          c={c}
          future={future}
          busy={busy}
          onMark={(cls, st) => onMark(cls, date, st)}
          colors={colors}
          subjectName={c.name || c.code}
          preview={subjPreview}
        />
      ) : null}
    </View>
  );
});

const MonthProgressBar = ({ trackColor, barColor }) => {
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(slide, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.timing(slide, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [slide]);

  return (
    <View style={[styles.topProgress, { backgroundColor: trackColor, overflow: 'hidden' }]}>
      <Animated.View
        style={[
          styles.topProgressBar,
          {
            backgroundColor: barColor,
            transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-140, 420] }) }],
          },
        ]}
      />
    </View>
  );
};

export default function Calendar() {
  const { setup, reload: reloadSetup } = useOutletContext() || {};
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { colors, dark } = useThemeTokens();
  const setupId = setup?._id;
  // Kept in state so "Today" moves on if the screen stays open past midnight.
  const [today, setToday] = useState(() => todayInZone(setup?.timezone));

  const [cursor, setCursor] = useState(() => ({
    y: Number(today.slice(0, 4)),
    m: Number(today.slice(5, 7)) - 1,
  }));
  const [selected, setSelected] = useState(today);
  const [open, setOpen] = useState(false);
  const [rawMonths, setMonths] = useState({});
  const [events, setEvents] = useState(() => {
    const c = setupId ? getCached(`setup:${setupId}:events`)?.value : null;
    return Array.isArray(c) ? c : [];
  });
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const [evError, setEvError] = useState(false);
  const [attOverview, setAttOverview] = useState(() =>
    (setupId ? getCached(`setup:${setupId}:overview:false`)?.value : null) || null
  );
  const [monthSyncing, setMonthSyncing] = useState(false);
  const [evSyncing, setEvSyncing] = useState(false);
  const [offline, setOffline] = useState(false);
  const netOffline = useNetworkOffline();
  const refreshAfterChangeRef = useRef(null);
  const { count: queuedCount, flushing, items: queuedItems, lastFlushedAt } = useOfflineQueue(setupId);
  useEffect(() => {
    if (lastFlushedAt) refreshAfterChangeRef.current?.();
  }, [lastFlushedAt]);
  useEffect(() => {
    if (!netOffline && offline) {
      asked.current.clear();
      refreshAfterChangeRef.current?.();
    }
  }, [netOffline, offline]);
  useOnReconnect(() => {
    asked.current.clear();
    refreshAfterChangeRef.current?.();
  });
  const months = useMemo(() => {
    const out = {};
    for (const [k, m] of Object.entries(rawMonths)) {
      out[k] = m?.days ? { ...m, days: overlayQueuedMarksOnDays(setupId, m.days, queuedItems) } : m;
    }
    return out;
  }, [rawMonths, setupId, queuedItems]);
  const [busyOccId, setBusyOccId] = useState(null);
  const [pendingMark, setPendingMark] = useState(null);
  const [mode, setMode] = useState('day'); // 'day' | 'add'
  const [addType, setAddType] = useState('other');
  const [view, setView] = useState(() => {
    const v = searchParams.get('view');
    return VIEW_TABS.some((x) => x.key === v) ? v : prefs.view;
  }); // 'year' | 'month' | 'week' | 'day' | 'agenda'
  const [zoom, setZoom] = useState(prefs.zoom);
  const [hidden, setHidden] = useState(prefs.hidden);
  const [query, setQuery] = useState(null); // null = search closed
  const [jump, setJump] = useState(false);
  const [toast, setToast] = useState(null); // { text, bad }
  const [allResults, setAllResults] = useState(false);
  const [now, setNow] = useState(() => nowMinutesInZone(setup?.timezone));
  const asked = useRef(new Set());
  const handledFocus = useRef(null);

  useEffect(() => {
    const wantedView = searchParams.get('view');
    if (wantedView && VIEW_TABS.some((x) => x.key === wantedView)) {
      setView(wantedView);
    }
    const reqAdd = searchParams.get('add');
    if (reqAdd && TYPES.includes(reqAdd)) {
      setAddType(reqAdd);
      setSelected(today);
      setMode('add');
      setOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, today]);

  useEffect(() => {
    const fd = location.state?.focusDate;
    if (fd && /^\d{4}-\d{2}-\d{2}$/.test(fd) && handledFocus.current !== fd) {
      handledFocus.current = fd;
      setSelected(fd);
      setCursor({ y: Number(fd.slice(0, 4)), m: Number(fd.slice(5, 7)) - 1 });
      setMode('day');
      setOpen(true);
    }
  }, [location.state?.focusDate]);

  useEffect(() => {
    Object.assign(prefs, { view, zoom, hidden });
  }, [view, zoom, hidden]);

  useEffect(() => {
    const tick = () => {
      setNow(nowMinutesInZone(setup?.timezone));
      setToday((prev) => {
        const next = todayInZone(setup?.timezone);
        return prev === next ? prev : next;
      });
    };
    tick();
    const t = setInterval(tick, 60000);
    if (typeof t.unref === 'function') t.unref();
    const sub = AppState?.addEventListener?.('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      clearInterval(t);
      sub?.remove?.();
    };
  }, [setup?.timezone]);

  const mk = monthKey(cursor.y, cursor.m);
  const cacheKey = `${setupId}|${mk}`;
  const grid = useMemo(() => gridFor(cursor.y, cursor.m), [cursor]);
  const cur = months[cacheKey];

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const loadMonth = useCallback(
    async (ck, g, { persistMonth = true } = {}) => {
      if (!setupId || asked.current.has(ck)) return;
      asked.current.add(ck);
      const mkPart = ck.split('|')[1];
      const diskKey = `setup:${setupId}:calendar:${mkPart}`;
      const mem = getCached(diskKey)?.value;
      if (mem?.days) {
        setMonths((s) => ({
          ...s,
          [ck]: {
            status: 'ready',
            days: isSameSnapshot(s[ck]?.days, mem.days) ? s[ck].days : mem.days,
          },
        }));
      } else {
        setMonths((s) => ({ ...s, [ck]: { status: 'loading', days: s[ck]?.days || {} } }));
        if (persistMonth) {
          hydratePersistedValue(diskKey).then((persisted) => {
            if (!alive.current || !persisted?.days) return;
            setMonths((s) => {
              if (s[ck]?.status === 'ready') return s;
              return { ...s, [ck]: { status: 'ready', days: persisted.days } };
            });
          });
        }
      }
      if (persistMonth) setMonthSyncing(true);
      try {
        const res = await occurrencesApi.range(setupId, { from: g[0], to: g[g.length - 1] });
        const days = Object.fromEntries(g.map((d) => [d, []]));
        for (const o of occList(res)) {
          const d = occDate(o);
          if (!d || !days[d]) continue;
          const norm = { ...normOcc(o), date: d };
          if (isVisibleClass(norm, setup, d)) days[d].push(norm);
        }
        Object.values(days).forEach((a) => a.sort(byStart));
        if (!alive.current) return;
        const isOfflineResult = Boolean(res?.offline);
        setOffline(isOfflineResult);
        if (isOfflineResult) asked.current.delete(ck);
        setMonths((s) => ({
          ...s,
          [ck]: { status: 'ready', days: isSameSnapshot(s[ck]?.days, days) ? s[ck].days : days },
        }));
        if (!isOfflineResult && persistMonth) {
          setCached(
            diskKey,
            { days },
            { persist: true, maxPrefixKeys: 4, prefixGroup: `setup:${setupId}:calendar:` }
          );
        } else if (!isOfflineResult) {
          setCached(diskKey, { days });
        }
      } catch (e) {
        asked.current.delete(ck);
        const netOff = isNetworkOfflineError(e);
        if (netOff && alive.current) setOffline(true);
        let fallbackDays = mem?.days;
        if (!fallbackDays && persistMonth) {
          const persisted = await hydratePersistedValue(diskKey);
          if (persisted?.days) fallbackDays = persisted.days;
        }
        if (!alive.current) return;
        setMonths((s) => {
          const existing = Object.keys(s[ck]?.days || {}).length ? s[ck].days : fallbackDays;
          if (existing && Object.keys(existing).length) {
            return { ...s, [ck]: { status: 'ready', days: existing } };
          }
          return {
            ...s,
            [ck]: {
              status: 'error',
              days: s[ck]?.days || {},
              message: errMsg(e, 'Could not load this month'),
            },
          };
        });
      } finally {
        if (persistMonth && alive.current) setMonthSyncing(false);
      }
    },
    [setupId, setup]
  );

  useEffect(() => {
    loadMonth(cacheKey, grid, { persistMonth: true });
  }, [cacheKey, grid, loadMonth]);

  // Once this month is in, defer fetching its neighbours until animations settle so swiping stays smooth.
  useEffect(() => {
    if (cur?.status !== 'ready') return undefined;
    return scheduleIdle(() => {
      [-1, 1].forEach((n) => {
        const x = shiftMonth(cursor.y, cursor.m, n);
        loadMonth(`${setupId}|${monthKey(x.y, x.m)}`, gridFor(x.y, x.m), { persistMonth: false });
      });
    });
  }, [cur?.status, cursor, setupId, loadMonth]);

  const loadEvents = useCallback(async () => {
    if (!setupId) return;
    const evKey = `setup:${setupId}:events`;
    const mem = getCached(evKey)?.value;
    if (Array.isArray(mem)) {
      setEvents((prev) => (isSameSnapshot(prev, mem) ? prev : mem));
    } else {
      hydratePersistedValue(evKey).then((persisted) => {
        if (alive.current && Array.isArray(persisted) && !eventsRef.current?.length) {
          setEvents(persisted);
        }
      });
    }
    setEvError(false);
    setEvSyncing(true);
    try {
      const l = await eventsApi.list(setupId);
      const normalized = l.map(normEv).filter((e) => e.start);
      if (alive.current) {
        setOffline(false);
        setEvents((prev) => (isSameSnapshot(prev, normalized) ? prev : normalized));
        setCached(evKey, normalized, { persist: true });
      }
    } catch (e) {
      if (isNetworkOfflineError(e) && alive.current) setOffline(true);
      const hasCached = !!(mem?.length || eventsRef.current?.length || (await hydratePersistedValue(evKey))?.length);
      if (alive.current && !hasCached) setEvError(true);
    } finally {
      if (alive.current) setEvSyncing(false);
    }
  }, [setupId]);

  const loadAttOverview = useCallback(async () => {
    if (!setupId) return;
    hydratePersistedValue(`setup:${setupId}:overview:false`).then((persisted) => {
      if (alive.current && persisted) {
        setAttOverview((prev) => prev || persisted);
      }
    });
    try {
      const ov = await attendanceApi.overview(setupId, true);
      if (alive.current) setAttOverview(ov);
    } catch {
      /* keep previous overview */
    }
  }, [setupId]);

  useEffect(() => {
    loadEvents();
    loadAttOverview();
  }, [loadEvents, loadAttOverview]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.bad ? 4500 : 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Events like holidays can cancel classes, so refresh all three after a change.
  const refreshAfterChange = useCallback(async () => {
    asked.current.clear();
    await flushOfflineQueue().catch(() => {});
    await Promise.all([loadEvents(), loadMonth(cacheKey, grid, { persistMonth: true }), loadAttOverview()]);
  }, [loadEvents, loadMonth, loadAttOverview, cacheKey, grid]);
  refreshAfterChangeRef.current = refreshAfterChange;

  usePullToRefresh(refreshAfterChange);

  const overallAtt = useMemo(() => overallOf(attOverview), [attOverview]);
  const subjectAttMap = useMemo(() => {
    const byId = {};
    const byKey = {};
    for (const raw of rowsOf(attOverview)) {
      const row = readRow(raw);
      const extra = raw?.extra || null;
      const hasErp = Boolean(extra && ((extra.attendedCount || 0) > 0 || (extra.missedCount || 0) > 0 || (extra.totalCount || 0) > 0));
      const entry = { ...row, extra, hasErp };
      if (row.id) byId[String(row.id)] = entry;
      if (row.code) byKey[String(row.code).toLowerCase()] = entry;
      if (row.name) byKey[String(row.name).toLowerCase()] = entry;
    }
    return { byId, byKey };
  }, [attOverview]);

  const attForClass = useCallback(
    (c) => {
      const sid = c?.subjectId ? String(c.subjectId) : '';
      if (sid && subjectAttMap.byId[sid]) return subjectAttMap.byId[sid];
      const code = c?.code ? String(c.code).toLowerCase() : '';
      if (code && subjectAttMap.byKey[code]) return subjectAttMap.byKey[code];
      const name = c?.name ? String(c.name).toLowerCase() : '';
      if (name && subjectAttMap.byKey[name]) return subjectAttMap.byKey[name];
      return null;
    },
    [subjectAttMap]
  );

  const markSeqRef = useRef({});

  const patchMonthOccStatus = useCallback((dateIso, occId, nextStatus) => {
    const ck = `${setupId}|${monthKey(Number(dateIso.slice(0, 4)), Number(dateIso.slice(5, 7)) - 1)}`;
    setMonths((prev) => {
      const m = prev[ck];
      if (!m?.days?.[dateIso]) return prev;
      const nextDay = m.days[dateIso].map((item) =>
        item.id === occId ? { ...item, status: nextStatus } : item
      );
      return {
        ...prev,
        [ck]: {
          ...m,
          days: { ...m.days, [dateIso]: nextDay },
        },
      };
    });
  }, [setupId]);

  const executeClassMark = useCallback(
    async (c, date, nextStatus, override = false) => {
      if (!c?.id) return;
      const prevStatus = c.status || 'pending';
      const mySeq = (markSeqRef.current[c.id] || 0) + 1;
      markSeqRef.current[c.id] = mySeq;

      patchMonthOccStatus(date, c.id, nextStatus);

      const queueMark = () =>
        enqueueOfflineMark({
          setupId,
          occurrenceId: c.id,
          status: nextStatus,
          override,
          date,
          subjectId: c.subjectId || '',
          ruleId: c.recurringRuleId || c.ruleId || '',
          startTime: c.start || '',
          className: c.name || c.code || '',
          attendanceUnits: c.attendanceUnits || 1,
          prevStatus,
        });

      const isLocalOcc = String(c.id).startsWith('pred:') || String(c.id).startsWith('temp:');
      if (getNetworkOffline() || isLocalOcc) {
        queueMark();
        if (!getNetworkOffline()) flushOfflineQueue().catch(() => {});
        const label = nextStatus === 'pending' ? 'Cleared mark' : `Marked ${STATUS[nextStatus]?.label || nextStatus}`;
        setToast({ text: getNetworkOffline() ? `Saved offline · ${label} · ${c.code || c.name}` : `${label} · ${c.code || c.name}` });
        return;
      }

      try {
        if (nextStatus === 'pending') await occurrencesApi.clear(setupId, c.id);
        else await occurrencesApi.mark(setupId, c.id, nextStatus, override);
        if (markSeqRef.current[c.id] !== mySeq) return;
        setOffline(false);
        asked.current.clear();
        Promise.all([
          loadMonth(`${setupId}|${monthKey(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1)}`, gridFor(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1)),
          loadAttOverview(),
        ]).catch(() => {});
        const label = nextStatus === 'pending' ? 'Cleared mark' : `Marked ${STATUS[nextStatus]?.label || nextStatus}`;
        setToast({ text: `${label} · ${c.code || c.name}` });
      } catch (e) {
        if (isNetworkOfflineError(e)) {
          setOffline(true);
          queueMark();
          const label = nextStatus === 'pending' ? 'Cleared mark' : `Marked ${STATUS[nextStatus]?.label || nextStatus}`;
          setToast({ text: `Saved offline · ${label} · ${c.code || c.name}` });
        } else if (markSeqRef.current[c.id] === mySeq) {
          patchMonthOccStatus(date, c.id, prevStatus);
          setToast({ text: errMsg(e, "Couldn't update attendance. Please try again."), bad: true });
        }
      }
    },
    [setupId, loadMonth, loadAttOverview, patchMonthOccStatus]
  );

  const handleClassMark = useCallback(
    (c, date, status) => {
      if (c.lock === 'official_cancellation' || c.lock === 'outside_range' || c.status === 'not_counted' || c.lock === 'not_counted') {
        return;
      }
      const prevStatus = c.status || 'pending';
      const nextStatus = !c.lock && prevStatus === status ? 'pending' : status;
      if (nextStatus === 'present' && date > today) return;

      const att = attForClass(c);
      const subjPreview = projectAttendance(att, c);
      const ovPreview = projectAttendance(overallAtt, c);

      if (c.lock === 'cancelled_by_cause') {
        if (status === c.status) return;
        setPendingMark({
          kind: 'override',
          c,
          date,
          status,
          subjPreview,
          ovPreview,
        });
        return;
      }

      executeClassMark(c, date, nextStatus, false);
    },
    [today, attForClass, overallAtt, executeClassMark]
  );

  const confirmPendingMark = async () => {
    const p = pendingMark;
    setPendingMark(null);
    if (!p) return;
    await executeClassMark(p.c, p.date, p.status, p.kind === 'override');
  };

  const shownEvents = useMemo(
    () =>
      (Array.isArray(events) ? events : []).filter(
        (e) => e && !(hidden || {})[EV[e.type] ? e.type : 'other']
      ),
    [events, hidden]
  );
  const allClassesOn = (d) => cur?.days?.[d] || [];
  const classesOn = (d) => (hidden.classes ? [] : allClassesOn(d));
  const eventsOn = (d) => shownEvents.filter((e) => e.start <= d && e.end >= d);

  const select = (d) => {
    setSelected(d);
    const y = Number(d.slice(0, 4));
    const m = Number(d.slice(5, 7)) - 1;
    if (y !== cursor.y || m !== cursor.m) setCursor({ y, m });
  };

  const jumpTo = (y, m) => {
    setCursor({ y, m });
    setSelected(monthKey(y, m) === today.slice(0, 7) ? today : `${monthKey(y, m)}-01`);
    setJump(false);
  };

  const weekStart = addDays(selected, -dowMon(selected));
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  // Empty weekends are hidden so weekday columns get more room.
  const busyWeekend = weekDays.slice(5).some((d) => allClassesOn(d).length || eventsOn(d).length || d === today);
  const gridDays = view === 'day' ? [selected] : busyWeekend ? weekDays : weekDays.slice(0, 5);

  const slide = useRef(new Animated.Value(0)).current;
  const go = (n) => {
    if (view === 'week') select(addDays(selected, 7 * n));
    else if (view === 'day') select(addDays(selected, n));
    else {
      const x = shiftMonth(cursor.y, cursor.m, view === 'year' ? 12 * n : n);
      jumpTo(x.y, x.m);
    }
    slide.setValue(n * 60);
    Animated.spring(slide, { toValue: 0, useNativeDriver: NATIVE, bounciness: 3, speed: 18 }).start();
  };

  /* ───── zoom ───── */
  const kind = zoomKind(view);
  const range = kind ? ZOOMS[kind] : null;
  const level = kind ? zoom[kind] : 0;
  const tween = useRef(null);
  const stopTween = () => {
    if (tween.current) cancelAnimationFrame(tween.current);
    tween.current = null;
  };
  useEffect(() => stopTween, []);
  const setLevel = (k, v) => setZoom((z) => (z[k] === v ? z : { ...z, [k]: v }));
  const zoomTo = (target) => {
    if (!kind) return;
    stopTween();
    const k = kind;
    const to = clamp(target, ZOOMS[k].min, ZOOMS[k].max);
    if (k === 'agenda') return setLevel(k, to);
    const from = zoom[k];
    const t0 = Date.now();
    const frame = () => {
      const p = Math.min(1, (Date.now() - t0) / 180);
      setLevel(k, from + (to - from) * (1 - (1 - p) ** 3));
      tween.current = p < 1 ? requestAnimationFrame(frame) : null;
    };
    frame();
  };

  /* ───── gestures: pinch to zoom, swipe to move ───── */
  const live = useRef({});
  live.current = { go, zoomTo, kind, level };
  const pinch = useRef({ dist: 0, from: 0, used: false });
  const pan = useRef(null);
  if (!pan.current) {
    const two = (e) => (e.nativeEvent.touches?.length || 0) >= 2;
    const sideways = (g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6;
    const settle = () => Animated.spring(slide, { toValue: 0, useNativeDriver: NATIVE }).start();
    pan.current = PanResponder.create({
      // capture phase, so day cells don't swallow the second finger
      onStartShouldSetPanResponderCapture: (e) => two(e),
      onMoveShouldSetPanResponderCapture: (e, g) => two(e) || sideways(g),
      onPanResponderGrant: () => {
        pinch.current = { dist: 0, from: 0, used: false };
      },
      onPanResponderMove: (e, g) => {
        const t = e.nativeEvent.touches;
        const { kind: k, level: v } = live.current;
        if (t?.length >= 2) {
          const dist = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
          pinch.current.used = true;
          slide.setValue(0);
          if (!k) return;
          if (!pinch.current.dist) {
            stopTween();
            pinch.current.dist = dist || 1;
            pinch.current.from = v;
            return;
          }
          const ratio = dist / pinch.current.dist;
          const { min, max } = ZOOMS[k];
          const next = k === 'agenda' ? Math.round(pinch.current.from + Math.log2(ratio) * 2) : Math.round(pinch.current.from * ratio);
          setLevel(k, clamp(next, min, max));
        } else if (!pinch.current.used) {
          slide.setValue(g.dx * 0.35);
        }
      },
      onPanResponderRelease: (e, g) => {
        if (!pinch.current.used && Math.abs(g.dx) > 55) live.current.go(g.dx < 0 ? 1 : -1);
        else settle();
      },
      onPanResponderTerminate: settle,
      onPanResponderTerminationRequest: () => false,
    });
  }

  // Web: trackpad pinch / Ctrl + scroll zooms, and keyboard shortcuts.
  const surface = useRef(null);
  useEffect(() => {
    const node = surface.current;
    if (Platform.OS !== 'web' || !node?.addEventListener) return undefined;
    const onWheel = (e) => {
      const { kind: k } = live.current;
      if (!e.ctrlKey || !k || k === 'agenda') return;
      e.preventDefault();
      stopTween();
      setZoom((z) => ({ ...z, [k]: clamp(z[k] * Math.exp(-clamp(e.deltaY, -40, 40) / 200), ZOOMS[k].min, ZOOMS[k].max) }));
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, []);

  const keys = useRef(null);
  keys.current = (e) => {
    if (open || e.ctrlKey || e.metaKey || e.altKey || /input|textarea|select/i.test(e.target?.tagName || '')) return;
    if (e.key === 'Escape') {
      closeSearch();
      setJump(false);
      return;
    }
    if (e.key === '/') {
      e.preventDefault();
      setQuery('');
      return;
    }
    const views = { y: 'year', m: 'month', w: 'week', d: 'day', a: 'agenda' };
    const k = e.key.toLowerCase();
    if (views[k]) setView(views[k]);
    else if (k === 't') select(today);
    else if (k === 'n') startAdd(selected);
    else if (k === 'arrowleft') go(-1);
    else if (k === 'arrowright') go(1);
    else if ((k === '+' || k === '=') && range) zoomTo(level + range.step);
    else if (k === '-' && range) zoomTo(level - range.step);
  };
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onKey = (e) => keys.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pick = (d) => {
    select(d);
    setMode('day');
    setOpen(true);
  };
  // Month view: first tap shows the day below the grid, a second tap opens it
  const tapMonthDay = (d) => (d === selected ? pick(d) : select(d));
  const closeSearch = () => {
    setQuery(null);
    setAllResults(false);
  };
  const startAdd = (d) => {
    select(d);
    setAddType('other');
    setMode('add');
    setOpen(true);
  };
  // In week view, tapping a date opens its timeline.
  const focusDay = (d) => {
    select(d);
    setView('day');
  };
  const onEventSaved = async (start) => {
    select(start);
    setMode('day');
    setToast({ text: 'Event added' });
    await refreshAfterChange();
  };
  const onEventDelete = async (e) => {
    try {
      await eventsApi.remove(setupId, e.id);
      setToast({ text: 'Event deleted' });
      await refreshAfterChange();
    } catch (err) {
      setToast({ text: errMsg(err, 'Could not delete this event'), bad: true });
    }
  };

  const loading = cur?.status === 'loading';
  const failed = cur?.status === 'error';
  const onToday = view === 'year' ? cursor.y === Number(today.slice(0, 4)) : view === 'month' || view === 'agenda' ? mk === today.slice(0, 7) && selected === today : view === 'week' ? weekDays.includes(today) : selected === today;
  const title =
    view === 'year'
      ? String(cursor.y)
      : view === 'week'
      ? `${weekDays[0].slice(0, 7) === weekDays[6].slice(0, 7) ? Number(weekDays[0].slice(8)) : fmtDm(weekDays[0])} – ${fmtDm(weekDays[6])}`
      : view === 'day'
      ? `${fmtWeekday(selected).slice(0, 3)}, ${fmtDm(selected)}`
      : `${MONTHS_SHORT[cursor.m]} ${cursor.y}`;
  const agendaDays = grid.filter((d) => d.slice(0, 7) === mk && (classesOn(d).length || eventsOn(d).length));
  const anyHidden = Object.values(hidden).some(Boolean);
  const dayClasses = allClassesOn(selected);
  const dayEvents = events.filter((e) => e.start <= selected && e.end >= selected);
  const [showHolidayClasses, setShowHolidayClasses] = useState(false);
  useEffect(() => {
    setShowHolidayClasses(false);
  }, [selected]);
  const dayHolidays = collectDayHolidays(events, selected, dayClasses);
  const otherDayEvents = dayEvents.filter((e) => !isHolidayEvent(e));
  const allHolidayCancelled =
    dayHolidays.length > 0 && dayClasses.length > 0 && dayClasses.every((c) => c.status === 'cancelled');

  const relTitle =
    selected === today
      ? 'Today'
      : selected === addDays(today, 1)
      ? 'Tomorrow'
      : selected === addDays(today, -1)
      ? 'Yesterday'
      : fmtWeekday(selected);
  const monthEvents = shownEvents
    .filter((e) => e.start <= `${mk}-31` && e.end >= `${mk}-01`)
    .sort((a, b) => a.start.localeCompare(b.start));
  const upcoming = shownEvents
    .filter((e) => e.end >= today)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 3);
  const summary = [
    dayClasses.length ? plural(dayClasses.length, 'class', 'classes') : null,
    dayEvents.length ? plural(dayEvents.length, 'event', 'events') : null,
  ]
    .filter(Boolean)
    .join(' · ');

  // This month's attendance, from the classes already loaded for the grid.
  const stats = { present: 0, absent: 0, toMark: 0, firstToMark: null };
  grid.forEach((d) => {
    if (d.slice(0, 7) !== mk) return;
    allClassesOn(d).forEach((c) => {
      if (c.status === 'present') stats.present += 1;
      else if (c.status === 'absent') stats.absent += 1;
      else if (c.status === 'pending' && d < today) {
        stats.toMark += 1;
        stats.firstToMark = stats.firstToMark || d;
      }
    });
  });
  const attendedOf = stats.present + stats.absent;
  const pct = attendedOf ? Math.round((stats.present / attendedOf) * 100) : null;
  const tiles = [
    { key: 'present', label: 'present', value: stats.present, solid: colors.okSolid, text: colors.okFg },
    { key: 'absent', label: 'absent', value: stats.absent, solid: colors.badSolid, text: colors.badFg },
    {
      key: 'toMark',
      label: 'to mark',
      value: stats.toMark,
      solid: colors.warnSolid,
      text: colors.warnFg,
      // Jumps to the oldest unmarked day in this month
      onPress: stats.firstToMark
        ? () => {
            select(stats.firstToMark);
            setView('month');
          }
        : null,
    },
    { key: 'events', label: 'events', value: monthEvents.length, solid: colors.accent, text: colors.ink },
  ];

  // Search covers every event, plus classes in the months already loaded.
  const q = (query || '').trim().toLowerCase();
  const results = [];
  if (q) {
    events.forEach((e) => {
      if (`${e.title} ${evTone(e).label}`.toLowerCase().includes(q)) results.push({ key: `e${e.id}`, date: e.start, title: e.title, sub: `${evTone(e).label} · ${rangeText(e)}`, color: toneFor(colors, evTone(e).toneKey).solid });
    });
    const seen = new Set();
    Object.entries(months).forEach(([key, month]) => {
      if (!key.startsWith(`${setupId}|`)) return;
      Object.entries(month.days).forEach(([d, list]) =>
        list.forEach((c) => {
          const id = `c${d}${c.id}`;
          if (d < today || seen.has(id) || !`${c.name} ${c.code} ${c.room} ${c.type}`.toLowerCase().includes(q)) return;
          seen.add(id);
          results.push({ key: id, date: d, title: c.name || c.code, sub: [fmtDm(d), c.start, c.room].filter(Boolean).join(' · '), color: c.color || colors.accent });
        })
      );
    });
    results.sort((a, b) => (a.date < today) - (b.date < today) || a.date.localeCompare(b.date));
  }

  const openResult = (res) => {
    closeSearch();
    pick(res.date);
  };
  const iconBtn = [styles.navIconBtn, tile(colors, dark)];
  const iconColor = dark ? colors.ink : colors.accent;
  // Full month name shown above the dates. A week that crosses two months names both.
  const heading = (() => {
    if (view !== 'week') return fmtMonthYear(view === 'day' ? selected : `${mk}-01`);
    const a = gridDays[0];
    const b = gridDays[gridDays.length - 1];
    if (a.slice(0, 7) === b.slice(0, 7)) return fmtMonthYear(a);
    const from = a.slice(0, 4) === b.slice(0, 4) ? MONTHS_LONG[Number(a.slice(5, 7)) - 1] : fmtMonthYear(a);
    return `${from} – ${fmtMonthYear(b)}`;
  })();
  const monthWeeks = [0, 1, 2, 3, 4, 5].filter((w) => grid[w * 7].slice(0, 7) === mk || grid[w * 7 + 6].slice(0, 7) === mk);

  return (
    <View style={styles.page}>
      <PageHeader
        title="Calendar"
        subtitle={setup?.name}
        status={
          <SyncStatusPill
            syncing={monthSyncing || evSyncing}
            offline={offline}
            queuedCount={queuedCount}
            flushing={flushing}
            onRetry={refreshAfterChange}
          />
        }
        action={<PrimaryBtn icon={Plus} label="Add event" onPress={() => startAdd(selected)} />}
      />

      <SetupEndedPrompt
        setup={setup}
        onArchived={() => reloadSetup?.()}
        onDeleted={() => reloadSetup?.()}
      />

      <View style={[styles.seg, tile(colors, dark)]}>
        {VIEW_TABS.map(({ key, label, icon: Icon, color }) => {
          const on = view === key;
          const fg = on ? onSolidOf(dark) : colors.body;
          return (
            <TouchableOpacity
              key={key}
              onPress={() => setView(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${label} view`}
              hitSlop={{ top: 6, bottom: 6 }}
              style={[styles.segBtn, on && { backgroundColor: solidOf(colors, dark) }]}
            >
              <Icon size={13} color={on ? fg : color} />
              <Text numberOfLines={1} style={[styles.segText, { color: fg }]}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Panel>
        {loading ? <MonthProgressBar trackColor={colors.track} barColor={colors.accent} /> : null}

        <View style={styles.inner}>
          <View style={styles.monthBar}>
            <TouchableOpacity
              onPress={() => setJump((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel="Jump to month"
              accessibilityState={{ expanded: jump }}
              style={styles.titleBtn}
            >
              <Text style={[styles.monthTitle, { color: colors.ink, flexGrow: 0, flexShrink: 1, flexBasis: 'auto' }]} numberOfLines={1}>
                {title}
              </Text>
              <ChevronDown size={18} color={colors.muted} style={{ transform: [{ rotate: jump ? '180deg' : '0deg' }] }} />
            </TouchableOpacity>
            <View style={styles.navBtns}>
              <TouchableOpacity onPress={() => (query === null ? setQuery('') : closeSearch())} accessibilityRole="button" accessibilityLabel={query === null ? 'Search' : 'Close search'} hitSlop={SLOP} style={iconBtn}>
                {query === null ? <Search size={16} color={iconColor} /> : <X size={16} color={iconColor} />}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => go(-1)} accessibilityRole="button" accessibilityLabel="Previous" hitSlop={SLOP} style={iconBtn}>
                <ChevronLeft size={17} color={iconColor} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => select(today)}
                disabled={onToday}
                accessibilityLabel="Go to today"
                style={[styles.todayBtn, onToday ? [tile(colors, dark), { opacity: 0.5 }] : { backgroundColor: solidOf(colors, dark) }]}
              >
                <Text style={[styles.todayBtnText, { color: onToday ? colors.ink : onSolidOf(dark) }]}>Today</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => go(1)} accessibilityRole="button" accessibilityLabel="Next" hitSlop={SLOP} style={iconBtn}>
                <ChevronRight size={17} color={iconColor} />
              </TouchableOpacity>
            </View>
          </View>

          {query !== null ? (
            <View style={{ marginTop: 10, gap: 6 }}>
              <TextInput
                value={query}
                onChangeText={(v) => {
                  setQuery(v);
                  setAllResults(false);
                }}
                autoFocus
                returnKeyType="search"
                onSubmitEditing={() => results[0] && openResult(results[0])}
                onKeyPress={(e) => e.nativeEvent.key === 'Escape' && closeSearch()}
                accessibilityLabel="Search events, subjects and rooms"
                placeholder="Search events, subjects, rooms"
                placeholderTextColor={colors.muted}
                style={[styles.input, tile(colors, dark), { color: colors.ink }]}
              />
              {(allResults ? results : results.slice(0, 8)).map((r) => (
                <TouchableOpacity
                  key={r.key}
                  onPress={() => openResult(r)}
                  accessibilityRole="button"
                  style={[styles.result, tint(r.color, dark)]}
                >
                  <View style={[styles.dayClassBar, { backgroundColor: r.color }]} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.dayClassName, { color: colors.ink }]}>{r.title}</Text>
                    <Text numberOfLines={1} style={[styles.dayClassMeta, { color: colors.muted }]}>{r.sub}</Text>
                  </View>
                  <ChevronRight size={15} color={colors.muted} />
                </TouchableOpacity>
              ))}
              {results.length > 8 && !allResults ? (
                <TouchableOpacity onPress={() => setAllResults(true)} accessibilityRole="button" style={styles.moreBtn}>
                  <Text style={[styles.moreBtnText, { color: accentText(colors, dark) }]}>Show all {results.length} results</Text>
                </TouchableOpacity>
              ) : null}
              {q && !results.length ? <Text style={[styles.empty, { color: colors.muted }]}>No matches for “{query.trim()}”. Classes are searched in loaded months, from today on.</Text> : null}
            </View>
          ) : null}

          {/* Filters double as the colour legend */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filters}>
            {['classes', ...TYPES].map((k) => {
              const off = !!hidden[k];
              const color = k === 'classes' ? colors.accent : toneFor(colors, EV[k].toneKey).solid;
              return (
                <TouchableOpacity
                  key={k}
                  onPress={() => setHidden((h) => ({ ...h, [k]: !h[k] }))}
                  accessibilityRole="button"
                  accessibilityState={{ selected: !off }}
                  accessibilityLabel={`${off ? 'Show' : 'Hide'} ${k === 'classes' ? 'classes' : EV[k].label}`}
                  hitSlop={SLOP}
                  style={[styles.filter, off ? [tile(colors, dark), { opacity: 0.5 }] : tint(color, dark)]}
                >
                  <View style={[styles.filterDot, { borderColor: color, backgroundColor: off ? 'transparent' : color }]} />
                  <Text style={[styles.legendText, { color: off ? colors.muted : colors.ink }, off && { textDecorationLine: 'line-through' }]}>{k === 'classes' ? 'Classes' : EV[k].label}</Text>
                </TouchableOpacity>
              );
            })}
            {anyHidden ? (
              <TouchableOpacity onPress={() => setHidden({})} accessibilityRole="button" hitSlop={SLOP} style={styles.filter}>
                <Text style={[styles.legendText, { color: accentText(colors, dark) }]}>Show all</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>

          {jump ? <MonthPicker key={`${cursor.y}`} cursor={cursor} today={today} colors={colors} onPick={jumpTo} /> : null}

          {failed || evError ? (
            <View style={[styles.warnBar, tint(colors.warnSolid, dark)]}>
              <Text style={[styles.warnText, { color: colors.warnFg }]}>
                {failed ? cur.message : "Couldn't load holidays and events."}
              </Text>
              {failed ? (
                <TouchableOpacity onPress={() => loadMonth(cacheKey, grid)} style={styles.retryRow}>
                  <RefreshCw size={13} color={colors.warnFg} />
                  <Text style={[styles.retryLink, { color: colors.warnFg }]}>Retry</Text>
                </TouchableOpacity>
              ) : null}
              {evError ? (
                <TouchableOpacity onPress={loadEvents} style={styles.retryRow}>
                  <RefreshCw size={13} color={colors.warnFg} />
                  <Text style={[styles.retryLink, { color: colors.warnFg }]}>Reload events</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          <View ref={surface} {...pan.current.panHandlers} style={Platform.OS === 'web' ? { touchAction: 'pan-y', userSelect: 'none', overflow: 'hidden' } : { overflow: 'hidden' }}>
            {loading && Object.keys(cur?.days || {}).length === 0 ? (
              <View style={{ paddingVertical: 8 }}>
                <PageSpinner compact label="Loading calendar" sub="Syncing your month schedule and holidays…" />
              </View>
            ) : null}
            <Animated.View style={{ transform: [{ translateX: slide }] }}>
              {view !== 'year' ? (
                <Text accessibilityRole="header" style={[styles.monthHeading, { color: colors.ink, borderBottomColor: lineOf(colors, dark) }]}>
                  {heading}
                </Text>
              ) : null}
              {view === 'year' ? (
                <YearView
                  year={cursor.y}
                  today={today}
                  events={shownEvents}
                  colors={colors}
                  onMonth={(y, m) => {
                    jumpTo(y, m);
                    setView('month');
                  }}
                />
              ) : view === 'month' ? (
                <View style={{ marginTop: 10 }}>
                  <View style={{ flexDirection: 'row' }}>
                    {WEEK.map((w, i) => (
                      <Text key={w} style={[styles.mDow, { color: i >= 5 ? colors.muted : colors.body }]}>{w}</Text>
                    ))}
                  </View>
                  {monthWeeks.map((w) => (
                    <WeekRow
                      key={grid[w * 7]}
                      days={grid.slice(w * 7, w * 7 + 7)}
                      mk={mk}
                      height={Math.round(level)}
                      selected={selected}
                      today={today}
                      classesOn={classesOn}
                      events={shownEvents}
                      onPick={tapMonthDay}
                      onAdd={startAdd}
                      colors={colors}
                    />
                  ))}
                </View>
              ) : view === 'week' || view === 'day' ? (
                <TimeGrid
                  days={gridDays}
                  hourH={level}
                  today={today}
                  now={now}
                  selected={selected}
                  classesOn={classesOn}
                  events={shownEvents}
                  onPick={pick}
                  onSelect={view === 'week' ? focusDay : (d) => pick(d)}
                  onAdd={startAdd}
                  colors={colors}
                />
              ) : (
                <View style={{ gap: 8, marginTop: 12 }}>
                  {loading && !agendaDays.length ? (
                    [0, 1, 2].map((i) => <View key={i} style={[styles.skelRow, tile(colors, dark)]} />)
                  ) : agendaDays.length ? (
                    agendaDays.map((d, i) => (
                      <View key={d} style={{ gap: 6 }}>
                        {i === 0 || dowMon(d) === 0 || diffDays(agendaDays[i - 1], d) > 6 ? (
                          <Text style={[styles.agendaWeek, { color: colors.muted }]}>
                            WEEK OF {fmtDm(addDays(d, -dowMon(d))).toUpperCase()}
                          </Text>
                        ) : null}
                        <DayBlock
                          date={d}
                          classes={classesOn(d)}
                          events={eventsOn(d)}
                          today={today}
                          zoom={Math.round(level)}
                          colors={colors}
                          onPress={pick}
                          active={d === today}
                        />
                      </View>
                    ))
                  ) : (
                    <Text style={[styles.empty, { color: colors.muted }]}>{anyHidden ? 'Nothing to show. Some items are filtered out.' : `Nothing scheduled in ${MONTHS_LONG[cursor.m]}.`}</Text>
                  )}
                </View>
              )}
            </Animated.View>
          </View>

          <View style={styles.footer}>
            {range ? (
              <View style={[styles.zoomBox, tile(colors, dark)]}>
                <TouchableOpacity onPress={() => zoomTo(level - range.step)} disabled={level <= range.min} accessibilityLabel="Zoom out" style={[styles.zoomBtn, { opacity: level <= range.min ? 0.35 : 1 }]}>
                  <ZoomOut size={16} color={colors.ink} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => zoomTo(range.base)} accessibilityLabel="Reset zoom" style={styles.zoomValue}>
                  <Text style={[styles.zoomText, { color: colors.ink }]}>
                    {kind === 'agenda' ? ['Compact', 'Normal', 'Detail'][level] : `${Math.round((level / range.base) * 100)}%`}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => zoomTo(level + range.step)} disabled={level >= range.max} accessibilityLabel="Zoom in" style={[styles.zoomBtn, { opacity: level >= range.max ? 0.35 : 1 }]}>
                  <ZoomIn size={16} color={colors.ink} />
                </TouchableOpacity>
              </View>
            ) : null}
            <View style={styles.legend}>
              {[
                ['present', STATUS.present.label, DOT.present],
                ['absent', STATUS.absent.label, DOT.absent],
                ['excused', STATUS.excused.label, DOT.excused],
                ['unmarked', STATUS.unmarked.label, DOT.not_counted],
                ['pending', STATUS.pending.label, null],
              ].map(([k, label, c]) => (
                <View key={k} style={styles.legendItem}>
                  <View style={[styles.dot, c ? { backgroundColor: c } : { borderWidth: 1.5, borderColor: colors.muted }]} />
                  <Text style={[styles.legendText, { color: colors.body }]}>{label}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </Panel>

      {/* Selected day, shown right under the month grid */}
      {view === 'month' ? (
        <Panel>
          <View style={[styles.inner, { gap: 7 }]}>
            <View style={styles.dayPanelHead}>
              <TouchableOpacity style={{ flex: 1, minWidth: 0 }} onPress={() => pick(selected)} accessibilityRole="button" accessibilityLabel={`Open ${fmtLong(selected)}`}>
                <Text numberOfLines={1} style={[styles.listTitle, { color: colors.ink }]}>{relTitle}, {fmtDm(selected)}</Text>
                <Text style={[styles.dayClassMeta, { color: colors.muted, textTransform: 'none' }]}>{summary || 'Nothing scheduled'} · Open ›</Text>
              </TouchableOpacity>
              <PrimaryBtn icon={Plus} label="Add" a11y={`Add event on ${fmtDm(selected)}`} onPress={() => startAdd(selected)} />
            </View>
            <HolidayBanner
              holidays={dayHolidays}
              cancelledCount={allHolidayCancelled ? dayClasses.length : 0}
              showClasses={showHolidayClasses}
              onToggleClasses={allHolidayCancelled ? () => setShowHolidayClasses((v) => !v) : undefined}
            />
            {otherDayEvents.map((e) => (
              <EventCard key={`${selected}-${e.id}`} e={e} colors={colors} onDelete={onEventDelete} />
            ))}
            {selected < today && dayClasses.some((c) => attForClass(c)?.hasErp && (!c.status || c.status === 'pending')) ? (
              <View style={[styles.dayErpBanner, tint(toneFor(colors, 'warn').solid, dark)]}>
                <AlertTriangle size={14} color={toneFor(colors, 'warn').tx} style={{ marginTop: 1 }} />
                <Text style={[styles.dayErpBannerText, { color: toneFor(colors, 'warn').tx }]}>
                  ERP match active on classes below — marking a pending past class adds to your ERP-matched count.
                </Text>
              </View>
            ) : null}
            {dayClasses.length === 0 ? (
              dayHolidays.length === 0 ? (
                <FreeDayBanner isToday={selected === today} isWeekend={isWeekendIso(selected)} />
              ) : null
            ) : (!allHolidayCancelled || showHolidayClasses) ? (
              dayClasses.map((c) => (
                <ClassRow
                  key={c.id}
                  c={c}
                  date={selected}
                  today={today}
                  colors={colors}
                  att={attForClass(c)}
                  overallAtt={overallAtt}
                  busy={busyOccId === c.id}
                  onMark={handleClassMark}
                />
              ))
            ) : null}
          </View>
        </Panel>
      ) : null}

      {view !== 'year' && cur?.status === 'ready' ? (
        <Panel style={styles.statsCard}>
          <View style={styles.statsHead}>
            <Text style={[styles.listTitle, { color: colors.ink }]}>{MONTHS_LONG[cursor.m]} attendance</Text>
            <Text style={[styles.dayHeadMeta, { color: pct === null ? colors.muted : colors.ink }]}>
              {pct === null ? 'Nothing marked yet' : `${pct}% present`}
            </Text>
          </View>
          <View style={styles.statsRow}>
            {tiles.map((t) => (
              <TouchableOpacity
                key={t.key}
                onPress={t.onPress}
                disabled={!t.onPress}
                accessibilityLabel={`${t.value} ${t.label}${t.onPress ? ', show the first one' : ''}`}
                style={[styles.statTile, tint(t.solid, dark)]}
              >
                <Text style={[styles.statValue, { color: t.text }]}>{t.value}</Text>
                <Text numberOfLines={1} style={[styles.statLabel, { color: colors.muted }]}>
                  {t.label}
                  {t.onPress ? ' ›' : ''}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {pct !== null ? (
            <View style={[styles.statTrack, { backgroundColor: alpha(colors.badSolid, 0.35, colors.track) }]}>
              <View style={{ height: '100%', width: `${pct}%`, backgroundColor: colors.okSolid }} />
            </View>
          ) : null}
        </Panel>
      ) : null}

      {upcoming.length ? (
        <View style={{ gap: 6 }}>
          <Text style={[styles.sectionLabel, { color: colors.muted }]}>UP NEXT</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {upcoming.map((e) => {
              const t = toneFor(colors, evTone(e).toneKey);
              const Icon = evTone(e).icon;
              return (
                <TouchableOpacity key={e.id} accessibilityRole="button" onPress={() => pick(e.start < today ? today : e.start)} style={[styles.nextCard, tint(t.solid, dark)]}>
                  <View style={[styles.eventEdge, { backgroundColor: t.solid }]} />
                  <View style={styles.nextTop}>
                    <Icon size={15} color={t.tx} />
                    <Text style={[styles.countdown, { color: t.tx }]}>{e.start <= today ? 'Now' : inDays(diffDays(today, e.start))}</Text>
                  </View>
                  <Text numberOfLines={1} style={[styles.dayClassName, { color: colors.ink }]}>{e.title}</Text>
                  <Text style={[styles.dayClassMeta, { color: colors.muted }]}>{rangeText(e)}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {view !== 'year' ? (
        <Panel>
          <View style={[styles.inner, { gap: 10 }]}>
            <Text style={[styles.listTitle, { color: colors.ink, flex: 0 }]}>Events in {MONTHS_LONG[cursor.m]}</Text>
            {monthEvents.length ? (
              monthEvents.map((e) => (
                <TouchableOpacity key={e.id} activeOpacity={0.8} onPress={() => pick(e.start < `${mk}-01` ? `${mk}-01` : e.start)}>
                  <EventCard e={e} colors={colors} />
                </TouchableOpacity>
              ))
            ) : (
              <Text style={{ fontSize: 13, color: colors.muted }}>No events to show. Tap + or long-press a day to add one.</Text>
            )}
          </View>
        </Panel>
      ) : null}

      {/* Floating on web. On phones the page scrolls, so the button sits under the grid instead. */}
      {Platform.OS === 'web' ? (
        <TouchableOpacity onPress={() => startAdd(selected)} accessibilityRole="button" accessibilityLabel="Add event" style={[styles.fab, { backgroundColor: solidOf(colors, dark) }]}>
          <Plus size={24} color={onSolidOf(dark)} />
        </TouchableOpacity>
      ) : null}

      {toast ? (
        <View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.toast, Platform.OS === 'web' && styles.toastWeb, { backgroundColor: toast.bad ? colors.badSolid || '#F43F5E' : colors.ink }]}>
          {toast.bad ? <AlertCircle size={16} color={inkOn(colors.badSolid || '#F43F5E')} /> : <CheckCircle2 size={16} color={colors.surface} />}
          <Text numberOfLines={2} style={[styles.toastText, { color: toast.bad ? inkOn(colors.badSolid || '#F43F5E') : colors.surface }]}>{toast.text}</Text>
        </View>
      ) : null}

      <Modal
        open={open && !pendingMark}
        onClose={() => {
          setOpen(false);
          setMode('day');
        }}
        title={mode === 'add' ? 'New event' : relTitle}
      >
        {mode === 'add' ? (
          <AddEventForm
            key={`${selected}-${addType}`}
            date={selected}
            initialType={addType}
            setupId={setupId}
            colors={colors}
            onCancel={() => {
              setAddType('other');
              setMode('day');
            }}
            onSaved={onEventSaved}
          />
        ) : (
        <View style={{ gap: 12 }}>
          <View style={styles.modalSubRow}>
            <Text style={[styles.modalDateText, { color: colors.body }]}>
              {fmtLong(selected)}
              {summary ? ` · ${summary}` : ''}
            </Text>
            <View style={styles.modalStepBtns}>
              <TouchableOpacity
                onPress={() => select(addDays(selected, -1))}
                accessibilityRole="button"
                accessibilityLabel="Previous day"
                hitSlop={SLOP}
                style={[styles.stepBtn, tile(colors, dark)]}
              >
                <ChevronLeft size={16} color={colors.ink} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => select(addDays(selected, 1))}
                accessibilityRole="button"
                accessibilityLabel="Next day"
                hitSlop={SLOP}
                style={[styles.stepBtn, tile(colors, dark)]}
              >
                <ChevronRight size={16} color={colors.ink} />
              </TouchableOpacity>
            </View>
          </View>

          {dayEvents.map((e) => (
            <EventCard key={e.id} e={e} colors={colors} onDelete={onEventDelete} />
          ))}

          {failed && !dayClasses.length ? (
            <View style={[styles.emptyDialogBox, tile(colors, dark)]}>
              <Text style={[styles.emptyDialogTitle, { color: colors.ink }]}>Couldn't load classes</Text>
              <Text style={[styles.emptyDialogSub, { color: colors.body }]}>
                Check your connection and try again.
              </Text>
              <PrimaryBtn icon={RefreshCw} label="Try again" onPress={() => loadMonth(cacheKey, grid)} style={{ marginTop: 12 }} />
            </View>
          ) : loading && !dayClasses.length ? (
            <View style={{ gap: 8 }}>
              {[0, 1].map((i) => (
                <View key={i} style={[styles.skelRow, tile(colors, dark)]} />
              ))}
            </View>
          ) : dayClasses.length ? (
            <View style={{ gap: 8 }}>
              {selected < today && dayClasses.some((c) => attForClass(c)?.hasErp && (!c.status || c.status === 'pending')) ? (
                <View style={[styles.dayErpBanner, tint(toneFor(colors, 'warn').solid, dark)]}>
                  <AlertTriangle size={14} color={toneFor(colors, 'warn').tx} style={{ marginTop: 1 }} />
                  <Text style={[styles.dayErpBannerText, { color: toneFor(colors, 'warn').tx }]}>
                    ERP match active on classes below — marking a pending past class adds to your ERP-matched count.
                  </Text>
                </View>
              ) : null}
              {dayClasses.map((c) => (
                <ClassRow
                  key={c.id}
                  c={c}
                  date={selected}
                  today={today}
                  colors={colors}
                  att={attForClass(c)}
                  overallAtt={overallAtt}
                  busy={busyOccId === c.id}
                  onMark={handleClassMark}
                />
              ))}
            </View>
          ) : dayEvents.length ? null : (
            <View style={[styles.emptyDialogBox, tile(colors, dark)]}>
              <View style={[styles.emptyDialogIcon, { backgroundColor: colors.brandBg }]}>
                <Sparkles size={20} color={accentText(colors, dark)} />
              </View>
              <Text style={[styles.emptyDialogTitle, { color: colors.ink }]}>No classes</Text>
              <Text style={[styles.emptyDialogSub, { color: colors.body }]}>
                Nothing scheduled this day.
              </Text>
            </View>
          )}

          <TouchableOpacity
            onPress={() => setMode('add')}
            accessibilityRole="button"
            style={[styles.addDayBtn, { backgroundColor: solidOf(colors, dark) }]}
          >
            <Plus size={16} color={onSolidOf(dark)} />
            <Text style={[styles.btnText, { color: onSolidOf(dark) }]}>Add event on {fmtDm(selected)}</Text>
          </TouchableOpacity>
        </View>
        )}
      </Modal>

      <Modal
        open={Boolean(pendingMark)}
        onClose={() => setPendingMark(null)}
        title="Mark cancelled class?"
      >
        {pendingMark ? (() => {
          const { c, date, status, subjPreview, ovPreview } = pendingMark;
          const statusLabel = STATUS[status]?.label || status;
          const subjAfterPct = status === 'present' ? round1(subjPreview?.present) : round1(subjPreview?.absent);
          const subjBeforePct = round1(subjPreview?.current);
          const ovAfterPct = status === 'present' ? round1(ovPreview?.present) : round1(ovPreview?.absent);
          const ovBeforePct = round1(ovPreview?.current);

          return (
            <View style={{ gap: 12 }}>
              <View style={[styles.confirmBox, tile(colors, dark)]}>
                <Text style={[styles.className, { color: colors.ink }]}>{c.name || c.code}</Text>
                <Text style={[styles.impactText, { color: colors.muted }]}>
                  {fmtLong(date)} · Marking as {statusLabel}
                </Text>
              </View>

              <Text style={[styles.impactText, { color: colors.body }]}>
                This class was cancelled by one of your calendar events. If you mark it, it will count towards your attendance again.
              </Text>

              {(subjAfterPct != null || ovAfterPct != null) ? (
                <View style={[styles.confirmBox, tile(colors, dark)]}>
                  {subjAfterPct != null ? (
                    <View style={styles.confirmRow}>
                      <Text style={[styles.confirmLabel, { color: colors.muted }]}>Subject attendance</Text>
                      <Text style={[styles.confirmValue, { color: colors.ink }]}>
                        {subjBeforePct != null ? `${subjBeforePct}% → ${subjAfterPct}%` : `${subjAfterPct}%`}
                      </Text>
                    </View>
                  ) : null}
                  {ovAfterPct != null ? (
                    <View style={styles.confirmRow}>
                      <Text style={[styles.confirmLabel, { color: colors.muted }]}>Overall attendance</Text>
                      <Text style={[styles.confirmValue, { color: colors.ink }]}>
                        {ovBeforePct != null ? `${ovBeforePct}% → ${ovAfterPct}%` : `${ovAfterPct}%`}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.confirmActions}>
                <TouchableOpacity
                  onPress={() => setPendingMark(null)}
                  accessibilityRole="button"
                  style={[styles.confirmCancelBtn, tile(colors, dark)]}
                >
                  <Text style={[styles.btnText, { color: colors.ink }]}>Cancel</Text>
                </TouchableOpacity>
                <PrimaryBtn
                  label="Mark anyway"
                  onPress={confirmPendingMark}
                  style={{ flex: 1, minHeight: 42 }}
                />
              </View>
            </View>
          );
        })() : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  topProgress: {
    height: 3,
    width: '100%',
  },
  topProgressBar: {
    height: '100%',
    width: 140,
    borderRadius: 999,
  },
  inner: { padding: 14 },
  panel: { borderRadius: 22, overflow: 'hidden' },
  statsCard: { padding: 14, gap: 10 },
  statsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 2 },
  statsRow: { flexDirection: 'row', gap: 6 },
  statTile: { flex: 1, borderRadius: 12, paddingVertical: 8, alignItems: 'center' },
  statValue: { fontSize: 18, lineHeight: 22, fontWeight: '800', letterSpacing: -0.3 },
  statLabel: { fontSize: 11.5, fontWeight: '600' },
  statTrack: { height: 6, borderRadius: 999, overflow: 'hidden' },
  monthHeading: { textAlign: 'center', fontSize: 17, fontWeight: '800', letterSpacing: 0.3, marginTop: 10, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  monthTitle: { flex: 1, fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  navBtns: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  navIconBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  todayBtn: { height: 36, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center' },
  todayBtnText: { fontSize: 12.5, fontWeight: '700' },
  warnBar: { marginTop: 8, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  warnText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  retryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  retryLink: {
    fontSize: 12.5,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  dotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 3,
    marginTop: 4,
  },
  dot: { width: 7, height: 7, borderRadius: 999 },
  moreDots: { fontSize: 10.5, fontWeight: '700' },
  modalSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modalDateText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
  },
  modalStepBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventCard: { borderRadius: 12, paddingVertical: 8, paddingLeft: 12, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 9, overflow: 'hidden' },
  eventEdge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  eventIconBox: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  eventTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  eventTitle: { fontSize: 13.5, fontWeight: '700' },
  eventBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  eventBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  eventRange: { fontSize: 12.5, marginTop: 2 },
  classRow: { borderRadius: 12, overflow: 'hidden', flexDirection: 'column', gap: 8, paddingVertical: 9, paddingLeft: 12, paddingRight: 10 },
  classRowTop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  classRightCol: { alignItems: 'flex-end', gap: 4, flexShrink: 0 },
  erpBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  erpBadgeText: { fontSize: 10.5, fontWeight: '700' },
  impactBox: { borderRadius: 9, paddingHorizontal: 9, paddingVertical: 6, gap: 2 },
  impactText: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  erpHintRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  erpHintText: { flex: 1, fontSize: 11.5, fontWeight: '700', lineHeight: 15.5 },
  dayErpBanner: { borderRadius: 11, paddingHorizontal: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dayErpBannerText: { flex: 1, fontSize: 12.5, fontWeight: '700', lineHeight: 17 },
  confirmBox: { borderRadius: 12, padding: 11, gap: 6 },
  confirmRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  confirmLabel: { fontSize: 12.5, fontWeight: '600' },
  confirmValue: { fontSize: 13, fontWeight: '800' },
  confirmActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  confirmCancelBtn: { minHeight: 42, paddingHorizontal: 16, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  classEdge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  timeBox: { width: 46, alignItems: 'flex-end' },
  timeStart: { fontSize: 13.5, fontWeight: '800' },
  timeEnd: { fontSize: 11.5 },
  className: { fontSize: 14, fontWeight: '700' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  metaText: { flexShrink: 1, fontSize: 12, textTransform: 'capitalize' },
  stPill: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 22, paddingHorizontal: 8, borderRadius: 999 },
  stPillText: { fontSize: 11.5, fontWeight: '700' },
  emptyDialogBox: { borderRadius: 16, paddingVertical: 22, paddingHorizontal: 14, alignItems: 'center' },
  emptyDialogIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyDialogTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptyDialogSub: {
    fontSize: 13,
    marginTop: 3,
  },
  skelRow: { height: 54, borderRadius: 16 },
  titleBtn: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  seg: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 2 },
  segBtn: { flex: 1, height: 38, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  segText: { flexShrink: 1, fontSize: 12, fontWeight: '700' },
  zoomBox: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, padding: 2 },
  zoomBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  mPicker: { marginTop: 8, borderRadius: 16, padding: 12, gap: 10 },
  mPickerHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mPickerYear: { fontSize: 16, fontWeight: '800' },
  mPickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mPickerCell: { width: '23.4%', height: 38, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  mPickerText: { fontSize: 13, fontWeight: '700' },
  dayBlock: { flexDirection: 'row', gap: 10, borderRadius: 12, padding: 9 },
  dayBadge: { width: 46, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, alignSelf: 'flex-start' },
  dayBadgeDow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  dayBadgeNum: { fontSize: 19, fontWeight: '800', letterSpacing: -0.4 },
  dayHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  dayHeadText: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  dayHeadMeta: { fontSize: 12, fontWeight: '600' },
  dayEv: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  dayEvText: { flex: 1, fontSize: 12, fontWeight: '700' },
  dayClass: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 26 },
  dayClassBar: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  dayClassTime: { width: 44, fontSize: 12.5, fontWeight: '700' },
  dayClassName: { fontSize: 14, fontWeight: '600' },
  dayClassMeta: { fontSize: 12, textTransform: 'capitalize' },
  dayStatus: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  dayStatusText: { fontSize: 11.5, fontWeight: '700' },
  agendaWeek: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.7, marginTop: 4 },
  delBtn: { minWidth: 32, height: 32, paddingHorizontal: 8, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  delConfirmText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  legend: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 6, paddingHorizontal: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { fontSize: 12, fontWeight: '600' },
  listTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.3 },
  addLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 36, paddingHorizontal: 12, borderRadius: 12 },
  addLinkText: { fontSize: 12.5, fontWeight: '700' },
  toast: { position: 'absolute', bottom: 18, alignSelf: 'center', maxWidth: '92%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 },
  toastText: { flexShrink: 1, fontSize: 13.5, fontWeight: '700' },
  toastWeb: { position: 'fixed', bottom: 88, zIndex: 50 },
  moreBtn: { minHeight: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  moreBtnText: { fontSize: 13, fontWeight: '700' },
  addDayBtn: { height: 44, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  formLabel: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.7 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  typeChip: { flexGrow: 1, flexBasis: '22%', minWidth: 72, height: 40, borderRadius: 11, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  typeText: { fontSize: 13, fontWeight: '700' },
  input: { height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 13, fontSize: 15 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 12, paddingHorizontal: 11, paddingVertical: 9 },
  previewDot: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  formBtns: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1, height: 46, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  btnText: { fontSize: 14, fontWeight: '700' },
  mDow: { flex: 1, textAlign: 'center', fontSize: 11.5, fontWeight: '700', paddingBottom: 6 },
  mRow: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  mCell: { flex: 1, minWidth: 0, overflow: 'hidden', borderRadius: 10, borderWidth: 1, paddingHorizontal: 2, paddingTop: 2 },
  mNum: { alignSelf: 'center', width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  mNumText: { fontSize: 12.5, fontWeight: '700' },
  mDots: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 3, marginTop: 4 },
  mClass: { height: 15, marginBottom: 1, borderLeftWidth: 2.5, borderRadius: 3, paddingHorizontal: 2, justifyContent: 'center' },
  mClassText: { fontSize: 10.5, lineHeight: 13, fontWeight: '700' },
  mMore: { fontSize: 10.5, fontWeight: '700', textAlign: 'center' },
  barText: { fontSize: 10.5, lineHeight: 13, fontWeight: '700' },
  struck: { textDecorationLine: 'line-through', opacity: 0.6 },
  tHead: { flex: 1, alignItems: 'center', gap: 2, paddingBottom: 6 },
  tDow: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  tNum: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tNumText: { fontSize: 15, fontWeight: '800' },
  allDay: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 4 },
  tHour: { fontSize: 11, fontWeight: '600' },
  tLine: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  tCol: { flex: 1, minWidth: 0, borderLeftWidth: StyleSheet.hairlineWidth },
  tBlock: { position: 'absolute', paddingHorizontal: 1 },
  tBlockIn: { flex: 1, overflow: 'hidden', borderRadius: 7, borderWidth: StyleSheet.hairlineWidth, borderLeftWidth: 3, paddingHorizontal: 4, paddingVertical: 2 },
  tBlockNarrow: { borderLeftWidth: 2, paddingHorizontal: 2 },
  tBlockTop: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  tName: { flex: 1, fontSize: 11.5, fontWeight: '800' },
  tMeta: { fontSize: 10.5, textTransform: 'capitalize' },
  nowLine: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: '#F43F5E' },
  nowDot: { position: 'absolute', left: -4, top: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: '#F43F5E' },
  yearGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  yearMonth: { padding: 3 },
  yearTile: { borderRadius: 12, paddingHorizontal: 4, paddingVertical: 8 },
  filterScroll: { marginTop: 8, flexGrow: 0 },
  dayPanelHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionLabel: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.7, paddingHorizontal: 4 },
  nextCard: { width: 150, borderRadius: 12, overflow: 'hidden', paddingVertical: 9, paddingLeft: 12, paddingRight: 9, gap: 3 },
  nextTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  yearName: { fontSize: 14, fontWeight: '800', marginBottom: 6, paddingHorizontal: 4 },
  yearDays: { flexDirection: 'row', flexWrap: 'wrap' },
  yearCell: { width: '14.28%', height: 22, alignItems: 'center', justifyContent: 'center' },
  yearDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  yearNum: { fontSize: 10.5, fontWeight: '600' },
  range: { borderRadius: 16, padding: 10, gap: 6 },
  rangeTitle: { fontSize: 14, fontWeight: '800' },
  rangeGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  rangeDow: { width: '14.28%', textAlign: 'center', fontSize: 11.5, fontWeight: '700' },
  rangeCell: { width: '14.28%', height: 36, alignItems: 'center', justifyContent: 'center' },
  rangeHint: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  filters: { flexDirection: 'row', gap: 5 },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 11, borderRadius: 999 },
  filterDot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 12, paddingHorizontal: 11, paddingVertical: 8 },
  countdown: { fontSize: 12, fontWeight: '800' },
  empty: { fontSize: 13, paddingVertical: 12, textAlign: 'center' },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10 },
  zoomValue: { minWidth: 58, height: 36, alignItems: 'center', justifyContent: 'center' },
  zoomText: { fontSize: 12, fontWeight: '700' },
  fab: { position: 'fixed', right: 18, bottom: 22, width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#000000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
});