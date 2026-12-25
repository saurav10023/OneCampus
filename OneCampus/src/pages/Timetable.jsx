import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Grid3x3,
  LayoutGrid,
  ListTodo,
  Lock,
  MapPin,
  Settings2,
  User,
} from 'lucide-react-native';
import { occurrencesApi, errMsg } from '@/api/endpoints';
import { useOutletContext, useSearchParams } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { addDays, dayLabel, isVisibleClass, nowMinutesInZone, todayInZone } from '@/lib/dates';
import { dayNum } from '@/lib/dateui';
import { Alert, Modal, PageHeader, PageSpinner } from '@/components/Ui';
import { FadeIn, Skeleton } from '@/components/Ux';
import OfficialConnectPrompt from '@/components/OfficialConnectPrompt';
import SetupEndedPrompt from '@/components/SetupEndedPrompt';
import RulesPanel from './timetable/RulesPanel';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

/* ═════════ Smoked liquid glass (dark) / Soft clay (light) matching Frontend ═════════ */
const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.10)';
const RIM = 'rgba(255,255,255,0.18)';
const FILL = '#0C1018';
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';

const cardSurface = (colors, dark) => ({
  borderWidth: 1,
  backgroundColor: dark ? (colors.cardSurface || '#0D1017') : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});

const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: pressed ? colors.hover : colors.inset,
  borderColor: colors.line,
});

const alpha = (c, a, fallback) => {
  const m = typeof c === 'string' && /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const tinted = (color, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: alpha(color, dark ? (pressed ? 0.22 : 0.12) : pressed ? 0.14 : 0.08, '#F1F5F9'),
  borderColor: alpha(color, dark ? 0.30 : 0.24, 'rgba(15,23,42,0.08)'),
});

/* Card shell: smoked obsidian in dark, clay in light */
const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  return <View style={[cardSurface(colors, dark), styles.panel, style]}>{children}</View>;
};

/* Stronger colour wash for classes, days and tiles */
const vivid = (color, dark, pressed) => ({
  backgroundColor: alpha(color, dark ? (pressed ? 0.3 : 0.2) : pressed ? 0.22 : 0.13, '#F1F5F9'),
  borderWidth: HAIR,
  borderColor: alpha(color, dark ? 0.45 : 0.32, LINE),
});

const PALETTE = ['#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#06B6D4', '#8B5CF6', '#EF4444', '#84CC16'];
const DAY_COLORS = ['#EF4444', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B', '#10B981', '#06B6D4']; // Sun..Sat

/* ═════════ Data helpers ═════════ */
const VIEWS = [
  { key: 'rules', label: 'Weekly classes', icon: Grid3x3, color: '#8B5CF6' },
  { key: 'week', label: 'Week', icon: LayoutGrid, color: '#3B82F6' },
  { key: 'day', label: 'Day', icon: ListTodo, color: '#10B981' },
];
const DEFAULT_VIEW = 'rules';

const STATUS = {
  present: { label: 'Present', tone: 'ok' },
  absent: { label: 'Absent', tone: 'bad' },
  excused: { label: 'Excused', tone: 'info' },
  cancelled: { label: 'Cancelled', tone: 'mute' },
  pending: { label: 'Not marked', tone: 'warn' },
};
const statusOf = (s) => STATUS[s] || (s ? { label: s, tone: 'mute' } : STATUS.pending);

const LOCKS = {
  official_cancellation: 'Cancelled by your CR',
  cancelled_by_cause: 'Cancelled by a calendar event',
  outside_range: 'Outside semester',
};

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LONG_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekdayIndex = (iso) => new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).getUTCDay();
const dayColor = (iso) => DAY_COLORS[weekdayIndex(iso)] || DAY_COLORS[1];
const weekdayShort = (iso) => (iso ? SHORT_DAYS[weekdayIndex(iso)] || '' : '');
const toMin = (t) => {
  const [h, m] = String(t || '0:0').split(':').map(Number);
  return h * 60 + (m || 0);
};
const nowMin = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const fmtMins = (m) => {
  if (m <= 0) return '';
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`;
};
const duration = (a, b) => fmtMins(toMin(b) - toMin(a));
const sortClasses = (list = []) => [...list].sort((a, b) => toMin(a.plannedStartTime) - toMin(b.plannedStartTime));
/* A subject's own colour, or a stable palette colour when it has none (or only the default indigo) */
const colorOf = (c) => {
  const own = c.subject?.color;
  if (/^#[0-9a-f]{6}$/i.test(own || '') && own.toUpperCase() !== '#6366F1') return own;
  const name = c.subject?.name || 'Class';
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};
const countText = (n) => `${n} class${n === 1 ? '' : 'es'}`;
const isCancelled = (c) => c.status === 'cancelled' || c.lock === 'official_cancellation';
const subjectKey = (c) => c.subject?.name || 'Class';
const shortName = (c) => {
  if (c.subject?.code) return c.subject.code;
  const name = subjectKey(c);
  const words = name.split(/\s+/).filter((w) => !/^(and|of|the|&)$/i.test(w));
  return words.length > 1 ? words.map((w) => w[0]).join('').toUpperCase() : name;
};

/* "now" / "next" tags for today. Cancelled classes are never tagged. */
const tagClasses = (list, isToday, now) => {
  const out = {};
  if (!isToday) return out;
  const active = list.filter((c) => !isCancelled(c));
  const live = active.find((c) => toMin(c.plannedStartTime) <= now && now < toMin(c.plannedEndTime));
  if (live) out[live.id] = 'now';
  const next = active.find((c) => toMin(c.plannedStartTime) > now);
  if (next) out[next.id] = 'next';
  return out;
};

/* Re-renders every 30s so "now", "next" and countdowns stay correct */
const useClock = (timezone) => {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    if (typeof t.unref === 'function') t.unref();
    return () => clearInterval(t);
  }, [timezone]);
  return nowMinutesInZone(timezone);
};

/* ═════════ Small glass building blocks ═════════ */
const IconBtn = ({ icon: Icon, label, onPress, disabled }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.iconBtn,
        surface(colors, dark, pressed),
        disabled && { opacity: 0.4 },
        pressed && { transform: [{ scale: 0.96 }] },
      ]}
    >
      <Icon size={16} color={dark ? colors.ink : colors.accent} />
    </Pressable>
  );
};

const SmallBtn = ({ icon: Icon, label, onPress, accent }) => {
  const { colors, dark } = useThemeTokens();
  const color = !accent ? colors.ink : dark ? ON_SOLID : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.smallBtn,
        accent ? { backgroundColor: dark ? SOLID : colors.accent, opacity: pressed ? 0.88 : 1 } : surface(colors, dark, pressed),
      ]}
    >
      {Icon ? <Icon size={14} color={color} /> : null}
      <Text style={[styles.smallBtnText, { color }]}>{label}</Text>
    </Pressable>
  );
};

const Pill = ({ label, color, textColor, icon: Icon, dot }) => {
  const { colors, dark } = useThemeTokens();
  const tx = textColor || (dark ? colors.ink : colors.accent);
  return (
    <View style={[styles.pill, tinted(color || colors.accent, dark)]}>
      {dot ? <View style={[styles.statusDot, { backgroundColor: tx }]} /> : null}
      {Icon ? <Icon size={10} color={tx} /> : null}
      <Text style={[styles.pillText, { color: tx }]}>{label}</Text>
    </View>
  );
};

const EmptyBox = ({ icon: Icon, title, text, children }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[styles.empty, surface(colors, dark)]}>
      <View style={[styles.emptyIcon, { backgroundColor: alpha(colors.accent, dark ? 0.22 : 0.12, colors.brandBg) }]}>
        <Icon size={18} color={colors.accent} />
      </View>
      <Text style={[styles.rowName, { color: colors.ink }]}>{title}</Text>
      <Text style={[styles.sub, styles.center, { color: colors.muted }]}>{text}</Text>
      {children}
    </View>
  );
};

const ActionRow = ({ icon: Icon, label, sub, onPress, expanded }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      style={({ pressed }) => [styles.action, surface(colors, dark, pressed)]}
    >
      <View style={[styles.actionIcon, { backgroundColor: alpha(colors.accent, dark ? 0.28 : 0.14, colors.brandBg) }]}>
        <Icon size={16} color={colors.accent} />
      </View>
      <View style={styles.flex}>
        <Text style={[styles.rowName, { color: colors.ink }]}>{label}</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>{sub}</Text>
      </View>
      {expanded === undefined ? (
        <ChevronRight size={16} color={colors.muted} />
      ) : (
        <ChevronDown size={18} color={colors.muted} style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }} />
      )}
    </Pressable>
  );
};

/* Segmented view selector, as on Setups. Each view keeps its own icon colour. */
const ViewTabs = ({ value, onChange }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[styles.tabs, surface(colors, dark)]}>
      {VIEWS.map(({ key, label, icon: Icon, color: hue }) => {
        const on = key === value;
        const color = !on ? colors.body : dark ? ON_SOLID : '#FFFFFF';
        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            hitSlop={{ top: 6, bottom: 6 }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [
              styles.tab,
              key === 'rules' && styles.tabWide,
              on ? { backgroundColor: dark ? SOLID : colors.accent } : pressed && { backgroundColor: dark ? LINE : colors.inset },
            ]}
          >
            <Icon size={13} color={on ? color : hue} />
            <Text numberOfLines={1} style={[styles.tabText, { color }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
};

/* ═════════ Live "now / next" card ═════════ */
const NowCard = ({ day, now, onPick }) => {
  const { colors, dark } = useThemeTokens();
  if (!day) return null;
  const list = sortClasses(day.classes).filter((c) => !isCancelled(c));
  if (!list.length) return null;

  const tags = tagClasses(list, true, now);
  const live = list.find((c) => tags[c.id] === 'now');
  const next = list.find((c) => tags[c.id] === 'next');
  const c = live || next;

  if (!c) {
    return (
      <View style={[styles.doneBox, surface(colors, dark)]}>
        <Coffee size={15} color={colors.accent} />
        <Text style={[styles.sub, { color: colors.body }]}>All classes are over for today.</Text>
      </View>
    );
  }

  const start = toMin(c.plannedStartTime);
  const end = toMin(c.plannedEndTime);
  const progress = live && end > start ? Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100)) : 0;
  const when = live ? `ends in ${fmtMins(end - now)}` : `starts in ${fmtMins(start - now)}`;
  const color = colorOf(c);

  return (
    <Pressable
      onPress={() => onPick(c, day)}
      accessibilityRole="button"
      accessibilityLabel={`${live ? 'Current' : 'Next'} class ${subjectKey(c)}, ${when}`}
      style={({ pressed }) => [styles.nowCard, vivid(color, dark, pressed)]}
    >
      <View style={[styles.edge, { backgroundColor: color }]} />
      <View style={styles.between}>
        <Text style={[styles.eyebrow, { color: dark ? colors.ink : colors.accent }]}>
          {live ? 'NOW' : 'UP NEXT'} · {when}
        </Text>
        <ChevronRight size={15} color={colors.muted} />
      </View>
      <Text numberOfLines={1} style={[styles.nowTitle, { color: colors.ink }]}>
        {subjectKey(c)}
      </Text>
      <Text numberOfLines={1} style={[styles.sub, { color: colors.body }]}>
        {[`${c.plannedStartTime}–${c.plannedEndTime}`, c.room, c.professor].filter(Boolean).join(' · ')}
      </Text>
      {live ? (
        <View style={[styles.track, { backgroundColor: dark ? LINE : colors.track }]}>
          <View style={[styles.fill, { backgroundColor: color, width: `${progress}%` }]} />
        </View>
      ) : null}
    </Pressable>
  );
};

/* ═════════ Day selector strip ═════════ */
const DayStrip = ({ days, selected, onSelect }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={styles.stripGrid}>
      {days.map((d) => {
        const on = d.date === selected;
        const list = d.classes || [];
        const allOff = list.length > 0 && list.every(isCancelled);
        const off = toneFor(colors, 'mute');
        const dots = list.slice(0, 4);
        const onColor = '#FFFFFF';
        return (
          <Pressable
            key={d.date}
            onPress={() => onSelect(d.date)}
            accessibilityRole="button"
            accessibilityLabel={`${dayLabel(d.date, true)}, ${countText(list.length)}`}
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [
              styles.stripBtn,
              on
                ? { backgroundColor: dayColor(d.date), borderWidth: HAIR, borderColor: dayColor(d.date) }
                : allOff
                ? tinted(off.solid, dark, pressed)
                : vivid(dayColor(d.date), dark, pressed),
              d.isToday && !on && { borderWidth: 1.5, borderColor: dayColor(d.date), borderTopColor: dayColor(d.date) },
            ]}
          >
            <Text style={[styles.stripWeek, { color: on ? onColor : colors.body }]}>
              {weekdayShort(d.date)}
            </Text>
            <Text style={[styles.stripNum, { color: on ? onColor : colors.ink }]}>{dayNum(d.date)}</Text>
            <View style={styles.stripDots}>
              {dots.length === 0 ? (
                <View style={[styles.emptyDot, { backgroundColor: on ? onColor : dark ? RIM : colors.lineStrong, opacity: 0.6 }]} />
              ) : (
                dots.map((c) => (
                  <View key={c.id} style={[styles.classDot, { backgroundColor: on ? '#FFFFFF' : colorOf(c) }]} />
                ))
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
};

/* ═════════ Day view: class card ═════════ */
const ClassRow = ({ c, tag, onPress }) => {
  const { colors, dark } = useThemeTokens();
  const st = statusOf(c.status);
  const stTone = toneFor(colors, st.tone);
  const lock = LOCKS[c.lock];
  const cancelled = isCancelled(c);
  const dur = duration(c.plannedStartTime, c.plannedEndTime);
  const hasPills = tag || c.classType || c.group || c.oneOff || c.attendanceUnits > 1 || lock;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${subjectKey(c)}, ${c.plannedStartTime} to ${c.plannedEndTime}, ${st.label}`}
      style={({ pressed }) => [
        styles.rowCard,
        vivid(colorOf(c), dark, pressed),
        tag && { borderWidth: 1, borderColor: colorOf(c), borderTopColor: colorOf(c) },
        cancelled && { opacity: 0.65 },
      ]}
    >
      <View style={[styles.edge, { backgroundColor: colorOf(c) }]} />
      <View style={styles.rowTitleRow}>
        <Text numberOfLines={1} style={[styles.rowName, styles.flex, { color: colors.ink }, cancelled && styles.struck]}>
          {subjectKey(c)}
        </Text>
        <Pill label={st.label} color={stTone.solid} textColor={stTone.tx} dot />
      </View>

      <View style={styles.rowMeta}>
        {dur ? <Text style={[styles.metaStrong, { color: colors.body }]}>{dur}</Text> : null}
        {c.room ? (
          <View style={styles.metaChip}>
            <MapPin size={11} color={colors.muted} />
            <Text style={[styles.metaTxt, { color: colors.muted }]}>{c.room}</Text>
          </View>
        ) : null}
        {c.professor ? (
          <View style={styles.metaChip}>
            <User size={11} color={colors.muted} />
            <Text style={[styles.metaTxt, { color: colors.muted }]}>{c.professor}</Text>
          </View>
        ) : null}
      </View>

      {hasPills ? (
        <View style={styles.rowPills}>
          {tag ? <Pill label={tag === 'now' ? 'NOW' : 'NEXT'} /> : null}
          {c.classType ? <Pill label={c.classType} color={colors.infoSolid} textColor={colors.infoFg} /> : null}
          {c.group ? <Pill label={c.group} /> : null}
          {c.oneOff ? <Pill label="Extra class" color={colors.warnSolid} textColor={colors.warnFg} /> : null}
          {c.attendanceUnits > 1 ? <Pill label={`${c.attendanceUnits} units`} /> : null}
          {lock ? <Pill label={lock} icon={Lock} color={colors.badSolid} textColor={colors.badFg} /> : null}
        </View>
      ) : null}
    </Pressable>
  );
};

/* Day list with "break" markers between classes */
const DayList = ({ list, tags, day, onPick }) => {
  const { colors, dark } = useThemeTokens();
  let lastEnd = null;
  return (
    <View style={{ gap: 6 }}>
      {list.map((c, i) => {
        const off = isCancelled(c);
        const gap = !off && lastEnd !== null ? toMin(c.plannedStartTime) - lastEnd : 0;
        if (!off) lastEnd = Math.max(lastEnd ?? 0, toMin(c.plannedEndTime));
        return (
          <FadeIn key={c.id} delay={Math.min(i, 6) * 30} style={{ gap: 6 }}>
            {gap >= 15 ? (
              <View style={styles.breakRow}>
                <View style={[styles.breakLine, { backgroundColor: dark ? LINE : colors.line }]} />
                <Coffee size={11} color={colors.muted} />
                <Text style={[styles.metaTxt, { color: colors.muted }]}>{fmtMins(gap)} break</Text>
                <View style={[styles.breakLine, { backgroundColor: dark ? LINE : colors.line }]} />
              </View>
            ) : null}
            <View style={styles.timeRow}>
              <View style={styles.timeCol}>
                <Text style={[styles.timeStart, { color: off ? colors.muted : colors.ink }]}>{c.plannedStartTime}</Text>
                <Text style={[styles.timeEnd, { color: colors.muted }]}>{c.plannedEndTime}</Text>
              </View>
              <View style={styles.rail}>
                <View
                  style={[
                    styles.railDot,
                    { borderColor: colorOf(c), backgroundColor: tags[c.id] === 'now' ? colorOf(c) : 'transparent' },
                  ]}
                />
                <View style={[styles.railLine, { backgroundColor: dark ? LINE : colors.line }]} />
              </View>
              <View style={styles.flex}>
                <ClassRow c={c} tag={tags[c.id]} onPress={() => onPick(c, day)} />
              </View>
            </View>
          </FadeIn>
        );
      })}
    </View>
  );
};

/* ═════════ Week view ═════════ */
const WeekItem = ({ c, tag, onPress }) => {
  const { colors, dark } = useThemeTokens();
  const st = statusOf(c.status);
  const stTone = toneFor(colors, st.tone);
  const cancelled = isCancelled(c);
  const meta = [c.room, c.group, c.oneOff ? 'Extra' : null].filter(Boolean).join(' · ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${subjectKey(c)}, ${c.plannedStartTime}, ${st.label}`}
      style={({ pressed }) => [
        styles.weekItem,
        vivid(colorOf(c), dark, pressed),
        tag && { borderWidth: 1, borderColor: colorOf(c), borderTopColor: colorOf(c) },
        cancelled && { opacity: 0.55 },
      ]}
    >
      <View style={styles.weekTimeCol}>
        <Text style={[styles.weekStart, { color: colors.ink }]}>{c.plannedStartTime}</Text>
        <Text style={[styles.weekEnd, { color: colors.muted }]}>{c.plannedEndTime}</Text>
      </View>
      <View style={[styles.weekBar, { backgroundColor: colorOf(c) }]} />
      <View style={styles.flex}>
        <Text numberOfLines={1} style={[styles.weekSubj, { color: colors.ink }, cancelled && styles.struck]}>
          {subjectKey(c)}
        </Text>
        {meta ? (
          <Text numberOfLines={1} style={[styles.weekMeta, { color: colors.muted }]}>
            {meta}
          </Text>
        ) : null}
      </View>
      {tag ? (
        <Text style={[styles.weekTag, { color: dark ? colors.ink : colors.accent }]}>{tag === 'now' ? 'NOW' : 'NEXT'}</Text>
      ) : null}
      {c.lock ? <Lock size={11} color={colors.muted} /> : null}
      <View style={[styles.legendDot, { backgroundColor: stTone.solid }]} />
    </Pressable>
  );
};

const WeekList = ({ days, now, onPick, onOpenDay }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <FadeIn style={{ gap: 8 }}>
      {days.map((d, i) => {
        const list = sortClasses(d.classes);
        const tags = tagClasses(list, d.isToday, now);
        const today = !!d.isToday;
        return (
          <FadeIn key={d.date} delay={i * 25}>
            <Panel style={[styles.weekDayCard, today && { borderWidth: HAIR, borderColor: dark ? RIM : colors.accent }]}>
              <Pressable
                onPress={() => onOpenDay(d.date)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${dayLabel(d.date, true)}`}
                style={({ pressed }) => [
                  styles.dateRail,
                  today ? { backgroundColor: dayColor(d.date) } : vivid(dayColor(d.date), dark, pressed),
                ]}
              >
                <Text style={[styles.stripWeek, { color: today ? '#FFFFFF' : colors.body }]}>
                  {weekdayShort(d.date)}
                </Text>
                <Text style={[styles.stripNum, { color: today ? '#FFFFFF' : colors.ink }]}>{dayNum(d.date)}</Text>
              </Pressable>

              <View style={styles.weekDayList}>
                {list.length === 0 ? (
                  <Text style={[styles.weekEmptyDay, { color: colors.muted }]}>Free day</Text>
                ) : (
                  list.map((c) => <WeekItem key={c.id} c={c} tag={tags[c.id]} onPress={() => onPick(c, d)} />)
                )}
              </View>
            </Panel>
          </FadeIn>
        );
      })}

      <View style={styles.legendRow}>
        {Object.keys(STATUS).map((k) => (
          <View key={k} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: toneFor(colors, STATUS[k].tone).solid }]} />
            <Text style={[styles.legendText, { color: colors.muted }]}>{STATUS[k].label}</Text>
          </View>
        ))}
      </View>
    </FadeIn>
  );
};

/* ═════════ Weekly grid: the whole week on one screen ═════════ */
const WeeklyGrid = ({ days, now, onPick }) => {
  const { colors, dark } = useThemeTokens();
  const { width } = useWindowDimensions();
  const [focus, setFocus] = useState(null);

  const slots = [...new Set(days.flatMap((d) => d.classes.map((c) => c.plannedStartTime)))].sort((a, b) => toMin(a) - toMin(b));
  const subjects = {};
  days.forEach((d) =>
    d.classes.forEach((c) => {
      const k = subjectKey(c);
      subjects[k] = subjects[k] || { color: colorOf(c), count: 0 };
      subjects[k].count += 1;
    })
  );
  const names = Object.keys(subjects);
  const total = Object.values(subjects).reduce((n, x) => n + x.count, 0);
  const active = focus && subjects[focus] ? focus : null; // ignore a removed subject

  return (
    <Panel style={{ padding: 10 }}>
      <View style={styles.gridTitleRow}>
        <Text style={[styles.sectionTitle, { color: colors.ink }]}>Your week</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>
          {countText(total)} · {names.length} subject{names.length === 1 ? '' : 's'}
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        bounces={false}
        contentContainerStyle={days.length > 5 && width < 520 ? { minWidth: 430 } : styles.gridFull}
      >
        <View style={styles.gridInner}>
          <View style={styles.gridRow}>
            <View style={styles.gridTime} />
            {days.map((d) => (
              <View
                key={d.date}
                style={[
                  styles.gridHead,
                  d.isToday ? { backgroundColor: dayColor(d.date) } : vivid(dayColor(d.date), dark),
                ]}
              >
                <Text style={[styles.gridHeadText, { color: d.isToday ? '#FFFFFF' : colors.ink }]}>
                  {weekdayShort(d.date)}
                </Text>
              </View>
            ))}
          </View>

          {slots.map((slot) => (
            <View key={slot} style={[styles.gridRow, styles.gridSlot, { borderTopColor: dark ? LINE : colors.line }]}>
              <View style={styles.gridTime}>
                <Text style={[styles.gridTimeText, { color: colors.accent }]}>{slot}</Text>
              </View>
              {days.map((d) => (
                <View
                  key={d.date}
                  style={[styles.gridCol, d.isToday && { backgroundColor: dark ? FILL : alpha(colors.accent, 0.06, colors.inset) }]}
                >
                  {d.classes
                    .filter((c) => c.plannedStartTime === slot)
                    .map((c) => {
                      const live = d.isToday && !isCancelled(c) && toMin(c.plannedStartTime) <= now && now < toMin(c.plannedEndTime);
                      return (
                        <Pressable
                          key={c.id}
                          onPress={() => onPick(c, d)}
                          accessibilityRole="button"
                          accessibilityLabel={`${subjectKey(c)}, ${weekdayShort(d.date)} ${c.plannedStartTime} to ${c.plannedEndTime}`}
                          style={({ pressed }) => [
                            styles.gridCell,
                            vivid(colorOf(c), dark, pressed),
                            { borderTopWidth: 3, borderTopColor: colorOf(c) },
                            live && { borderWidth: 1.5, borderColor: colorOf(c), borderTopColor: colorOf(c) },
                            active && active !== subjectKey(c) && { opacity: 0.25 },
                          ]}
                        >
                          <Text numberOfLines={1} style={[styles.gridName, { color: colors.ink }]}>{shortName(c)}</Text>
                          {c.room ? <Text numberOfLines={1} style={[styles.gridMeta, { color: colors.body }]}>{c.room}</Text> : null}
                          <Text numberOfLines={1} style={[styles.gridMeta, { color: colors.muted }]}>
                            {duration(c.plannedStartTime, c.plannedEndTime)}
                          </Text>
                        </Pressable>
                      );
                    })}
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>

      <Text style={[styles.eyebrow, styles.keyLabel, { color: colors.muted }]}>TAP A SUBJECT TO HIGHLIGHT IT</Text>
      <View style={styles.keyRow}>
        {Object.entries(subjects).map(([name, x]) => (
          <Pressable
            key={name}
            onPress={() => setFocus(active === name ? null : name)}
            accessibilityRole="button"
            accessibilityState={{ selected: active === name }}
            style={({ pressed }) => [styles.keyChip, vivid(x.color, dark, pressed), active === name && { borderWidth: 1.5, borderColor: x.color, borderTopColor: x.color }]}
          >
            <View style={[styles.legendDot, { backgroundColor: x.color }]} />
            <Text style={[styles.legendText, { color: colors.body }]}>{name} · {x.count}/wk</Text>
          </Pressable>
        ))}
      </View>
    </Panel>
  );
};

/* ═════════ Class details sheet ═════════ */
const ClassSheet = ({ pick, onClose, onOpenDay, onManage }) => {
  const { colors, dark } = useThemeTokens();
  if (!pick) return null;
  const { c, day, weekly } = pick;
  const st = statusOf(c.status);
  const stTone = toneFor(colors, st.tone);
  const hue = colorOf(c);
  const icons = { Day: CalendarDays, Room: MapPin, Professor: User, Type: LayoutGrid, Units: ListTodo, Note: Lock };
  const facts = [
    ['Day', weekly ? `Every ${LONG_DAYS[weekdayIndex(day.date)]}` : dayLabel(day.date, true)],
    ['Room', c.room],
    ['Professor', c.professor],
    ['Type', [c.classType, c.group].filter(Boolean).join(' · ')],
    ['Units', c.attendanceUnits > 1 ? String(c.attendanceUnits) : null],
    ['Note', LOCKS[c.lock]],
  ].filter(([, v]) => v);

  return (
    <Modal open onClose={onClose} title={subjectKey(c)}>
      <View style={{ gap: 10 }}>
        <View style={[styles.hero, vivid(hue, dark)]}>
          <View style={[styles.edge, { backgroundColor: hue }]} />
          <View style={styles.flex}>
            <Text style={[styles.heroTime, { color: colors.ink }]}>
              {c.plannedStartTime}–{c.plannedEndTime}
            </Text>
            <Text style={[styles.sub, { color: colors.body }]}>{duration(c.plannedStartTime, c.plannedEndTime)}</Text>
          </View>
          {!weekly ? <Pill label={st.label} color={stTone.solid} textColor={stTone.tx} dot /> : null}
        </View>
        <View style={[styles.factBox, surface(colors, dark)]}>
          {facts.map(([k, v], i) => {
            const Icon = icons[k];
            return (
              <View key={k} style={[styles.factRow, i > 0 && { borderTopWidth: HAIR, borderTopColor: dark ? LINE : colors.line }]}>
                <Icon size={14} color={hue} />
                <Text style={[styles.factKey, { color: colors.muted }]}>{k}</Text>
                <Text style={[styles.factVal, { color: colors.ink }]}>{v}</Text>
              </View>
            );
          })}
        </View>
        <ActionRow icon={ListTodo} label="Open this day" sub={`All classes on ${dayLabel(day.date)}`} onPress={() => onOpenDay(day.date)} />
        <ActionRow icon={Settings2} label="Edit or remove" sub="Opens your class list" onPress={onManage} />
      </View>
    </Modal>
  );
};

/* ═════════ Screen ═════════ */
const Timetable = () => {
  const { setup, reload: reloadSetup } = useOutletContext() || {};
  const { colors, dark } = useThemeTokens();
  const [params, setParams] = useSearchParams();
  const now = useClock(setup?.timezone);

  const wanted = params.get('view');
  const view = VIEWS.some((v) => v.key === wanted) ? wanted : DEFAULT_VIEW;
  const setView = (key) => setParams({ view: key }, { replace: true });

  const [date, setDate] = useState(null);
  const [week, setWeek] = useState(null);
  const weekRef = useRef(week);
  weekRef.current = week;
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [base, setBase] = useState(null); // current week, drives the weekly grid
  const [baseError, setBaseError] = useState('');
  const [version, setVersion] = useState(0); // bumps after classes change
  const [manage, setManage] = useState(false);
  const [sheet, setSheet] = useState(null);
  const pendingDay = useRef(null);
  const wantToday = useRef(false);
  const requestId = useRef(0); // drops slow, out-of-date responses

  const load = useCallback(async () => {
    if (!setup?._id) return;
    const id = ++requestId.current;
    setError('');
    setBusy(true);
    try {
      const data = await occurrencesApi.week(setup._id, date);
      if (id === requestId.current) {
        const filtered = data
          ? {
              ...data,
              days: (data.days || []).map((d) => ({
                ...d,
                classes: (d.classes || []).filter((c) => isVisibleClass(c, setup, d.date)),
              })),
            }
          : data;
        setWeek(filtered);
      }
    } catch (e) {
      if (id === requestId.current) setError(errMsg(e, 'Could not load the week'));
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setBusy(false);
      }
    }
  }, [setup, date]);

  useEffect(() => {
    if (view !== 'rules') load();
  }, [load, view, version]);

  const loadBase = useCallback(async () => {
    if (!setup?._id) return;
    setBaseError('');
    try {
      const data = await occurrencesApi.week(setup._id, null);
      const filtered = data
        ? {
            ...data,
            days: (data.days || []).map((d) => ({
              ...d,
              classes: (d.classes || []).filter((c) => isVisibleClass(c, setup, d.date)),
            })),
          }
        : data;
      setBase(filtered);
    } catch (e) {
      setBaseError(errMsg(e, 'Could not load your weekly schedule'));
    }
  }, [setup]);

  useEffect(() => {
    const checkDay = () => {
      const todayDay = (weekRef.current?.days || []).find((d) => d.isToday);
      if (todayDay && todayDay.date !== todayInZone(setup?.timezone)) {
        if (view === 'rules') loadBase();
        else load();
      }
    };
    const timer = setInterval(checkDay, 60000);
    if (typeof timer.unref === 'function') timer.unref();
    const sub = AppState?.addEventListener?.('change', (state) => {
      if (state === 'active') checkDay();
    });
    return () => {
      clearInterval(timer);
      sub?.remove?.();
    };
  }, [load, loadBase, view, setup?.timezone]);

  useEffect(() => {
    if (view === 'rules') loadBase();
  }, [loadBase, view, version]);

  usePullToRefresh(() => (view === 'rules' ? loadBase() : load()));

  // Recurring classes only: one-off classes are not part of the weekly pattern.
  const weekly = useMemo(
    () =>
      (base?.days || [])
        .map((d) => ({ ...d, classes: sortClasses((d.classes || []).filter((c) => !c.oneOff)) }))
        .filter((d) => d.classes.length),
    [base]
  );

  useEffect(() => {
    if (!week?.days?.length) return;
    const dates = week.days.map((d) => d.date);
    const today = week.days.find((d) => d.isToday)?.date;
    if (wantToday.current && today) {
      wantToday.current = false;
      setSelected(today);
      return;
    }
    if (pendingDay.current && dates.includes(pendingDay.current)) {
      setSelected(pendingDay.current);
      pendingDay.current = null;
      return;
    }
    setSelected((prev) =>
      prev && dates.includes(prev) ? prev : today || week.days.find((d) => d.classes?.length)?.date || dates[0]
    );
  }, [week]);

  const goWeek = (delta) => {
    if (!week) return;
    wantToday.current = false;
    pendingDay.current = selected ? addDays(selected, delta * 7) : null; // keep the same weekday
    setDate(addDays(week.weekStart, delta * 7));
  };

  const goDay = (delta) => {
    if (!selected || !week) return;
    const next = addDays(selected, delta);
    if (week.days.some((d) => d.date === next)) setSelected(next);
    else {
      pendingDay.current = next;
      setDate(next);
    }
  };

  const goToday = () => {
    pendingDay.current = null;
    const today = week?.days?.find((d) => d.isToday)?.date;
    if (today) setSelected(today);
    else wantToday.current = true;
    setDate(null);
  };

  /* Swipe left / right on the Day view to change day */
  const goDayRef = useRef(goDay);
  goDayRef.current = goDay;
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > 50) goDayRef.current(g.dx < 0 ? 1 : -1);
        },
      }),
    []
  );

  const stats = useMemo(() => {
    const all = (week?.days || []).flatMap((d) => d.classes || []);
    const count = (s) => all.filter((c) => c.status === s).length;
    const present = count('present');
    const absent = count('absent');
    const excused = count('excused');
    const actionable = all.length - count('cancelled');
    const marked = present + absent + excused;
    return {
      total: all.length,
      present,
      absent,
      toMark: Math.max(0, actionable - marked),
      pct: actionable ? Math.round((marked / actionable) * 100) : 0,
    };
  }, [week]);

  const day = week?.days?.find((d) => d.date === selected);
  const dayClasses = useMemo(() => sortClasses(day?.classes), [day]);
  const tags = tagClasses(dayClasses, day?.isToday, now);
  const isCurrentWeek = !!week?.days?.some((d) => d.isToday);
  const weekEmpty = week && week.days.every((d) => !d.classes?.length);

  const pickClass = (c, d) => setSheet({ c, day: d });

  const openDay = (iso) => {
    wantToday.current = false;
    if (week?.days?.some((d) => d.date === iso)) setSelected(iso);
    else {
      pendingDay.current = iso;
      setDate(iso);
    }
    setView('day');
  };

  const summary = [
    { label: 'classes', value: stats.total, color: colors.ink, wash: colors.accent },
    { label: 'present', value: stats.present, color: colors.okFg, wash: colors.okSolid },
    { label: 'absent', value: stats.absent, color: colors.badFg, wash: colors.badSolid },
    { label: 'to mark', value: stats.toMark, color: colors.warnFg, wash: colors.warnSolid },
  ];

  return (
    <View style={styles.page}>
      <PageHeader title="Timetable" subtitle={setup.name} />
      <OfficialConnectPrompt
        setup={setup}
        onConnected={async () => {
          await reloadSetup?.();
          setWeek(null);
          setLoading(true);
          setVersion((v) => v + 1);
        }}
      />
      <SetupEndedPrompt setup={setup} onArchived={() => reloadSetup?.()} onDeleted={() => reloadSetup?.()} />
      <ViewTabs value={view} onChange={setView} />

      {view === 'rules' ? (
        <FadeIn style={{ gap: 8 }}>
          {baseError ? (
            <View style={{ gap: 8 }}>
              <Alert type="error">{baseError}</Alert>
              <SmallBtn label="Try again" onPress={loadBase} accent />
            </View>
          ) : null}
          {!base && !baseError ? (
            <PageSpinner compact label="Loading weekly schedule" sub="Preparing your timetable grid…">
              <Skeleton height={200} />
            </PageSpinner>
          ) : null}

          {weekly.length ? (
            <>
              <WeeklyGrid days={weekly} now={now} onPick={(c, d) => setSheet({ c, day: d, weekly: true })} />
              <NowCard day={base?.days?.find((d) => d.isToday)} now={now} onPick={pickClass} />
              <ActionRow
                icon={Settings2}
                label="Manage classes"
                sub="Add, edit or remove weekly classes"
                expanded={manage}
                onPress={() => setManage((v) => !v)}
              />
            </>
          ) : null}

          {/* With nothing scheduled yet, the editor is shown straight away */}
          {manage || (!weekly.length && (base || baseError)) ? (
            <RulesPanel
              setup={setup}
              onChanged={() => {
                setWeek(null);
                setLoading(true);
                setManage(true);
                setVersion((v) => v + 1);
              }}
            />
          ) : null}
        </FadeIn>
      ) : (
        <View style={{ gap: 10 }}>
          <View style={styles.toolbar}>
            <IconBtn icon={ChevronLeft} label="Previous week" onPress={() => goWeek(-1)} disabled={!week} />
            <View style={styles.rangeBox}>
              <Text numberOfLines={1} style={[styles.weekRange, { color: colors.ink }]}>
                {week ? `${dayLabel(week.weekStart)} – ${dayLabel(week.weekEnd)}` : 'Loading…'}
              </Text>
              {busy && week ? <ActivityIndicator size="small" color={colors.accent} /> : null}
            </View>
            <IconBtn icon={ChevronRight} label="Next week" onPress={() => goWeek(1)} disabled={!week} />
            {/* Highlighted when you are away from the current week */}
            <SmallBtn icon={CalendarDays} label="Today" onPress={goToday} accent={!!week && !isCurrentWeek} />
          </View>

          {error ? (
            <View style={{ gap: 8 }}>
              <Alert type="error">{error}</Alert>
              <SmallBtn label="Try again" onPress={load} accent />
            </View>
          ) : null}

          {loading && !week ? (
            <PageSpinner compact label="Loading timetable" sub="Organizing this week's classes…">
              <View style={{ gap: 8 }}>
                <Skeleton height={48} />
                <Skeleton height={74} />
                <Skeleton height={74} />
              </View>
            </PageSpinner>
          ) : !week ? null : weekEmpty ? (
            <EmptyBox
              icon={CalendarPlus}
              title="No classes this week"
              text="Either it is a break, or you have not added your weekly classes yet. Add them once and every week is filled in for you."
            >
              <SmallBtn icon={Settings2} label="Set up weekly classes" onPress={() => setView('rules')} accent />
            </EmptyBox>
          ) : (
            <>
              <Panel style={styles.summaryCard}>
                <View style={styles.summaryRow}>
                  {summary.map((s) => (
                    <View key={s.label} style={[styles.summaryItem, vivid(s.wash, dark)]}>
                      <Text style={[styles.summaryVal, { color: s.color }]}>{s.value}</Text>
                      <Text numberOfLines={1} style={[styles.summaryLbl, { color: colors.muted }]}>{s.label}</Text>
                    </View>
                  ))}
                </View>
                <View style={styles.markedRow}>
                  <View style={[styles.track, styles.flex, { backgroundColor: dark ? LINE : colors.track }]}>
                    <View style={[styles.fill, { backgroundColor: stats.pct === 100 ? colors.okSolid : colors.accent, width: `${stats.pct}%` }]} />
                  </View>
                  <Text style={[styles.metaTxt, { color: colors.muted }]}>{stats.pct}% marked</Text>
                </View>
              </Panel>

              {view === 'day' ? (
                <FadeIn style={{ gap: 10 }}>
                  <DayStrip days={week.days} selected={selected} onSelect={setSelected} />

                  {day ? (
                    <View style={styles.swipeArea} {...swipe.panHandlers}>
                      <View style={styles.between}>
                        <View style={styles.dayTitleRow}>
                          <Text style={[styles.sectionTitle, { color: colors.ink }]}>{dayLabel(day.date, true)}</Text>
                          {day.isToday ? <Pill label="Today" /> : null}
                          <Text style={[styles.sub, { color: colors.muted }]}>
                            {dayClasses.length ? countText(dayClasses.length) : 'Nothing scheduled'}
                          </Text>
                        </View>
                        <View style={styles.arrows}>
                          <IconBtn icon={ChevronLeft} label="Previous day" onPress={() => goDay(-1)} />
                          <IconBtn icon={ChevronRight} label="Next day" onPress={() => goDay(1)} />
                        </View>
                      </View>

                      {day.isToday ? <NowCard day={day} now={now} onPick={pickClass} /> : null}

                      {dayClasses.length === 0 ? (
                        <EmptyBox icon={CalendarDays} title="A free day" text="Swipe, or use the arrows to check another day." />
                      ) : (
                        <DayList list={dayClasses} tags={tags} day={day} onPick={pickClass} />
                      )}
                    </View>
                  ) : null}
                </FadeIn>
              ) : (
                <WeekList days={week.days} now={now} onPick={pickClass} onOpenDay={openDay} />
              )}
            </>
          )}
        </View>
      )}

      <ClassSheet
        pick={sheet}
        onClose={() => setSheet(null)}
        onOpenDay={(iso) => {
          setSheet(null);
          openDay(iso);
        }}
        onManage={() => {
          setSheet(null);
          setManage(true);
          setView('rules');
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  tabs: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 3 },
  tab: { flex: 1, height: 34, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 6 },
  tabWide: { flex: 1.5 },
  tabText: { flexShrink: 1, fontSize: 12, fontWeight: '700' },
  flex: { flex: 1, minWidth: 0 },
  panel: { borderRadius: 22, overflow: 'hidden' },
  center: { textAlign: 'center' },
  struck: { textDecorationLine: 'line-through' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  edge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },

  /* type */
  sectionTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.3 },
  eyebrow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
  sub: { fontSize: 11.5, lineHeight: 16, fontWeight: '500' },
  rowName: { fontSize: 13.5, fontWeight: '700' },

  /* controls */
  iconBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  smallBtn: { minHeight: 36, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  smallBtnText: { fontSize: 12.5, fontWeight: '700' },
  pill: { minHeight: 22, borderRadius: 999, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4 },
  pillText: { fontSize: 11, fontWeight: '700' },
  statusDot: { width: 6, height: 6, borderRadius: 999 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 10 },
  actionIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  empty: { borderRadius: 16, padding: 18, alignItems: 'center', gap: 8 },
  emptyIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  /* now card */
  nowCard: { borderRadius: 16, overflow: 'hidden', paddingLeft: 14, paddingRight: 12, paddingVertical: 12, gap: 3 },
  nowTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4 },
  doneBox: { borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },

  /* toolbar + summary */
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rangeBox: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  weekRange: { flexShrink: 1, fontSize: 13.5, fontWeight: '600' },
  summaryRow: { flexDirection: 'row', gap: 6 },
  summaryItem: { flex: 1, borderRadius: 10, paddingVertical: 4, alignItems: 'center' },
  summaryVal: { fontSize: 16, lineHeight: 20, fontWeight: '800', letterSpacing: -0.3 },
  summaryLbl: { fontSize: 10.5, fontWeight: '600' },
  track: { height: 4, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },

  /* day strip (flex so seven days fit a phone) */
  stripGrid: { flexDirection: 'row', gap: 5 },
  stripBtn: { flex: 1, height: 60, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stripWeek: { fontSize: 10.5, fontWeight: '700' },
  stripNum: { fontSize: 17, lineHeight: 21, fontWeight: '800', letterSpacing: -0.3 },
  stripDots: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 7 },
  emptyDot: { width: 4, height: 4, borderRadius: 999 },
  classDot: { width: 5, height: 5, borderRadius: 999 },

  summaryCard: { padding: 9, gap: 7 },
  markedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  /* day view */
  timeRow: { flexDirection: 'row', gap: 6 },
  timeCol: { width: 36, alignItems: 'flex-end', paddingTop: 8 },
  timeStart: { fontSize: 12, fontWeight: '800' },
  timeEnd: { fontSize: 10.5 },
  rail: { width: 10, alignItems: 'center', paddingTop: 11 },
  railDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
  railLine: { flex: 1, width: 1.5, marginTop: 3 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, overflow: 'hidden', paddingLeft: 14, paddingRight: 12, paddingVertical: 12 },
  heroTime: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  swipeArea: { gap: 8, minHeight: 240 },
  dayTitleRow: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  arrows: { flexDirection: 'row', gap: 6 },
  breakRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 58, paddingRight: 8 },
  breakLine: { flex: 1, height: HAIR },
  rowCard: { borderRadius: 12, overflow: 'hidden', paddingLeft: 13, paddingRight: 9, paddingVertical: 8, gap: 5 },
  rowTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  rowMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  metaStrong: { fontSize: 12.5, fontWeight: '600' },
  metaTxt: { fontSize: 11.5 },
  rowPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },

  /* week view */
  weekDayCard: { flexDirection: 'row', alignItems: 'stretch' },
  dateRail: { width: 50, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  weekDayList: { flex: 1, padding: 6, gap: 4, justifyContent: 'center' },
  weekItem: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 5, paddingHorizontal: 6, borderRadius: 10 },
  weekTimeCol: { width: 36, alignItems: 'flex-end' },
  weekStart: { fontSize: 12, fontWeight: '700' },
  weekEnd: { fontSize: 10.5 },
  weekBar: { width: 3, alignSelf: 'stretch', borderRadius: 999 },
  weekSubj: { fontSize: 13.5, fontWeight: '600' },
  weekMeta: { fontSize: 11 },
  weekTag: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 },
  weekEmptyDay: { fontSize: 12.5, paddingVertical: 8, paddingHorizontal: 8 },

  /* weekly grid */
  gridFull: { width: '100%' },
  gridInner: { width: '100%' },
  gridTitleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 8 },
  gridRow: { flexDirection: 'row', gap: 3 },
  gridSlot: { borderTopWidth: HAIR, paddingVertical: 3 },
  gridTime: { width: 40 },
  gridTimeText: { fontSize: 11, fontWeight: '700', marginTop: 4 },
  gridHead: { flex: 1, alignItems: 'center', borderRadius: 8, paddingVertical: 4, marginBottom: 4 },
  gridHeadText: { fontSize: 11, fontWeight: '800' },
  gridCol: { flex: 1, minWidth: 0, gap: 3, borderRadius: 8 },
  gridCell: { flexGrow: 1, minHeight: 52, borderRadius: 8, paddingHorizontal: 3, paddingVertical: 4, alignItems: 'center', justifyContent: 'center' },
  gridName: { fontSize: 11.5, fontWeight: '800' },
  gridMeta: { fontSize: 10.5 },
  keyLabel: { marginTop: 10, marginBottom: 6, paddingHorizontal: 4 },
  keyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  keyChip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 9, minHeight: 28 },

  /* class sheet */
  factBox: { borderRadius: 12, paddingHorizontal: 12 },
  factRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9 },
  factKey: { width: 68, fontSize: 12.5 },
  factVal: { flex: 1, fontSize: 13, fontWeight: '600' },

  /* legend */
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 999 },
  legendText: { fontSize: 11.5 },
});

export default Timetable;