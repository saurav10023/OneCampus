import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  HelpCircle,
  X,
} from 'lucide-react-native';
import { asList, attendanceApi, errMsg, getCachedSetupOverview, occurrencesApi } from '@/api/endpoints';
import { getCached, hydratePersistedValue, isSameSnapshot, scheduleIdle, setCached } from '@/lib/appCache';
import {
  enqueueOfflineMark,
  flushOfflineQueue,
  getNetworkOffline,
  isNetworkOfflineError,
  overlayQueuedMarksOnAttendance,
  overlayQueuedMarksOnClasses,
  useOfflineQueue,
  useOnReconnect,
} from '@/lib/offlineQueue';
import { Link, useNavigate, useOutletContext, useSearchParams } from '@/lib/router';
import { usePullToRefresh, useScroll } from '@/ScrollToTop';
import { isVisibleClass, todayInZone } from '@/lib/dates';
import {
  STATUS_META,
  adviceOf,
  overallOf,
  plural,
  readRow,
  rowsOf,
  semesterPlan,
  shiftCounts,
  statusDelta,
  statusOf,
} from '@/lib/attendance';
import { triggerMarkHaptic } from '@/lib/haptics';
import { scheduleReminderSync } from '@/lib/notifications';
import { syncHomeWidget } from '@/lib/widgetSync';
import { useRemainingClasses } from '@/lib/useRemainingClasses';
import { Alert, Modal, PageHeader, PageSpinner, ProgressBar } from '@/components/Ui';
import { SkeletonCards } from '@/components/Ux';
import AttendanceClassRow, { AdviceLine, EVENT_KIND, KINDS, MarkButtons } from '@/components/AttendanceClassRow';
import OfficialConnectPrompt from '@/components/OfficialConnectPrompt';
import SetupEndedPrompt from '@/components/SetupEndedPrompt';
import SyncStatusPill from '@/components/SyncStatusPill';
import { FadeIn } from '@/components/AuthKit';
import Ring from '@/components/Ring';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

/* ───────── Smoked Liquid Glass (dark) / Soft Clay (light) matching Frontend ───────── */
const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.10)';
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';

/* Card shell surface (matches Frontend .oc-card) */
const cardSurface = (colors, dark) => ({
  borderWidth: 1,
  backgroundColor: dark ? (colors.cardSurface || '#0D1017') : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});

/* Inset control / row surface (matches Frontend --inset + --line / --line-soft) */
const surface = (colors, dark, pressed, soft = false) => ({
  borderWidth: 1,
  backgroundColor: pressed ? colors.hover : colors.inset,
  borderColor: soft ? colors.lineSoft : colors.line,
});

/* '#3B82F6' + 0.12 → 'rgba(59,130,246,0.12)'. Non-hex colours use the fallback. */
const alpha = (c, a, fallback) => {
  const m = typeof c === 'string' && /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/* Situation colour: chips, tiles, banners */
const tinted = (color, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: alpha(color, dark ? (pressed ? 0.22 : 0.12) : pressed ? 0.14 : 0.08, '#F1F5F9'),
  borderColor: alpha(color, dark ? 0.30 : 0.24, 'rgba(15,23,42,0.08)'),
});

const tileBg = (colors, dark) => (dark ? 'rgba(255,255,255,0.06)' : colors.brandBg);

/* Recessed placeholder block used by the loading skeletons */
const well = (colors) => ({
  backgroundColor: colors.inset,
  borderWidth: 1,
  borderColor: colors.lineSoft,
});

/* Card shell: smoked glass in dark, clay in light */
const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  return <View style={[cardSurface(colors, dark), styles.panel, style]}>{children}</View>;
};

const DAY = 86400000;
const WINDOW = 14;
const ymd = (d) => (d ? String(d).slice(0, 10) : '');
const parse = (s) => new Date(`${s}T00:00:00Z`);
const shift = (s, n) => new Date(parse(s).getTime() + n * DAY).toISOString().slice(0, 10);

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const longDate = (s) => {
  if (!s) return '';
  const d = parse(s);
  return `${DAYS_LONG[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
};

const shortDate = (s) => {
  if (!s) return '';
  const d = parse(s);
  return `${DAYS_SHORT[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
};

const weekdayShort = (s) => (s ? DAYS_SHORT[parse(s).getUTCDay()] : '');
const dayNumber = (s) => (s ? parse(s).getUTCDate() : '');

const rangeLabel = (a, b) => {
  if (!a || !b) return '';
  const d1 = parse(a);
  const d2 = parse(b);
  const m1 = MONTHS_SHORT[d1.getUTCMonth()];
  const m2 = MONTHS_SHORT[d2.getUTCMonth()];
  const y = d2.getUTCFullYear();
  return m1 === m2 ? `${m1} ${y}` : `${m1} - ${m2} ${y}`;
};

const toMin = (t) => {
  const [h, m] = String(t || '0:0').split(':').map(Number);
  return h * 60 + (m || 0);
};

const untilText = (now, start) => {
  const d = toMin(start) - toMin(now);
  if (d <= 0) return 'now';
  if (d < 60) return `in ${d} min`;
  return `in ${Math.floor(d / 60)}h${d % 60 ? ` ${d % 60}m` : ''}`;
};

const SHORT = { mass_bunk: 'Bunk', calendar_event: 'Off', class_cancel: 'Cancel' };

const idOf = (x) => (x && typeof x === 'object' ? x.id ?? x._id : x);
const rowKey = (r) => String(r?.id ?? r?._id ?? idOf(r?.subjectId) ?? idOf(r?.subject) ?? '');
const classKey = (c) => String(idOf(c?.subject) ?? idOf(c?.subjectId) ?? '');
const occIdOf = (c) => c?.id ?? c?._id;
const statusText = (s) =>
  ({ present: 'Present', absent: 'Absent', excused: "Don't count", cancelled: 'Cancelled', not_counted: 'Not counted' }[s] || 'Not marked');

const buildBanners = (day) => {
  const out = [];
  for (const ev of day?.events || []) {
    const kind = EVENT_KIND[ev.type] || 'event';
    const start = ymd(ev.startDate);
    const end = ymd(ev.endDate);
    const multi = end && start && end > start;
    out.push({
      key: `e-${ev._id || ev.id || ev.title}`,
      kind,
      title: ev.title || KINDS[kind].label,
      text: [
        multi ? `${shortDate(start)} to ${shortDate(end)}.` : '',
        ev.affectsClasses ? 'Classes are cancelled.' : kind === 'quiz' || kind === 'exam' ? '' : 'Classes run as usual.',
      ]
        .filter(Boolean)
        .join(' '),
      chip: ev.affectsClasses ? 'Classes off' : KINDS[kind].label,
    });
  }

  const groups = {};
  for (const c of day?.classes || []) {
    const t = c.cancelledBy?.type;
    if (t !== 'mass_bunk' && t !== 'class_cancel') continue;
    const g = (groups[t] ||= { kind: t, count: 0, reason: '', official: false });
    g.count += 1;
    g.reason ||= c.reason || '';
    g.official ||= c.lock === 'official_cancellation';
  }
  for (const g of Object.values(groups)) {
    out.push({
      key: g.kind,
      kind: g.kind,
      title: g.kind === 'mass_bunk' ? 'Mass bunk' : 'Class cancelled',
      text: [
        g.official ? 'Announced by your CR.' : '',
        g.reason ? (/[.!?]$/.test(g.reason) ? g.reason : `${g.reason}.`) : '',
        "Cancelled classes don't change your percentage.",
      ]
        .filter(Boolean)
        .join(' '),
      chip: `${plural(g.count, 'class')} off`,
    });
  }
  return out;
};

const buildInfo = (occ) => {
  const map = {};
  for (const o of occ || []) {
    if (o.status === 'not_counted') continue;
    const d = ymd(o.date);
    const i = (map[d] ||= { total: 0, active: 0, cancelled: 0, causes: {} });
    i.total += 1;
    if (o.status === 'cancelled') {
      i.cancelled += 1;
      const k = o.cancelledBy?.type || 'calendar_event';
      i.causes[k] = (i.causes[k] || 0) + 1;
    } else {
      i.active += 1;
    }
  }
  for (const i of Object.values(map)) {
    i.kind = ['mass_bunk', 'class_cancel', 'calendar_event'].find((k) => i.causes[k]) || null;
  }
  return map;
};

const useDay = (setupId, date, enabled = true, setup = null) => {
  const isTodaySlot = !date;
  const cacheKey = isTodaySlot ? `setup:${setupId}:today` : date ? `setup:${setupId}:day:${date}` : null;
  const filterDay = useCallback(
    (v) => {
      if (!v) return null;
      if (isTodaySlot && setup?.timezone && v.date && v.date !== todayInZone(setup.timezone)) return null;
      return {
        ...v,
        classes: (v.classes || []).filter((c) => isVisibleClass(c, setup, v.date)),
      };
    },
    [isTodaySlot, setup]
  );
  const readCachedDay = () => {
    if (!cacheKey || !enabled) return null;
    const v = getCached(cacheKey)?.value || null;
    return filterDay(v);
  };
  const [day, setDay] = useState(readCachedDay);
  const [loading, setLoading] = useState(() => (cacheKey && enabled ? !readCachedDay() : enabled));
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState('');
  const dayRef = useRef(day);
  dayRef.current = day;
  const seq = useRef(0);

  useEffect(() => {
    if (!cacheKey || !enabled || dayRef.current) return undefined;
    let alive = true;
    hydratePersistedValue(cacheKey).then((val) => {
      if (!alive || dayRef.current) return;
      const usable = filterDay(val);
      if (usable) {
        setDay(usable);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [cacheKey, enabled, filterDay]);

  const load = useCallback(async () => {
    if (!enabled) return;
    const mine = ++seq.current;
    setSyncing(true);
    try {
      if (isTodaySlot) await flushOfflineQueue().catch(() => {});
      const d = await occurrencesApi.today(setupId, date || undefined);
      if (mine !== seq.current) return;
      const filtered = d
        ? { ...d, classes: (d.classes || []).filter((c) => isVisibleClass(c, setup, d.date)) }
        : d;
      if (cacheKey && d) {
        setCached(
          cacheKey,
          d,
          isTodaySlot
            ? { persist: true }
            : { persist: true, maxPrefixKeys: 3, prefixGroup: `setup:${setupId}:day:` }
        );
      }
      setDay((prev) => (isSameSnapshot(prev, filtered) ? prev : filtered));
      setOffline(false);
      setError('');
    } catch (e) {
      if (mine === seq.current) {
        const offlineHit = isNetworkOfflineError(e);
        setOffline(offlineHit);
        if (!dayRef.current || !offlineHit) {
          setError(errMsg(e, "We couldn't load your classes. Check your connection and try again."));
        }
      }
    } finally {
      if (mine === seq.current) {
        setLoading(false);
        setSyncing(false);
      }
    }
  }, [setupId, date, enabled, cacheKey, isTodaySlot, setup]);

  useEffect(() => {
    if (!enabled) return;
    const cached = readCachedDay();
    if (cached) {
      setDay((prev) => (isSameSnapshot(prev, cached) ? prev : cached));
      setLoading(false);
    } else {
      setLoading((prev) => prev || true);
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, enabled, cacheKey]);

  useOnReconnect(() => {
    if (enabled) load();
  });

  const patchStatus = useCallback((occId, status) => {
    setDay((prev) =>
      prev?.classes
        ? {
            ...prev,
            classes: prev.classes.map((c) => ((c.id ?? c._id) === occId ? { ...c, status } : c)),
          }
        : prev
    );
  }, []);

  return { day, loading, syncing, offline, error, reload: load, patchStatus };
};

const useStrip = (setupId, start, setup = null) => {
  const [occ, setOcc] = useState(null);
  const [loading, setLoading] = useState(Boolean(start));
  const [error, setError] = useState('');
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!start) return;
    const mine = ++seq.current;
    try {
      const res = await occurrencesApi.range(setupId, { from: start, to: shift(start, WINDOW - 1) });
      if (mine !== seq.current) return;
      setOcc(asList(res, 'occurrences').filter((c) => isVisibleClass(c, setup)));
      setError('');
    } catch (e) {
      if (mine === seq.current) {
        setError(errMsg(e, "We couldn't load the day slider. Try the arrows again."));
      }
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [setupId, start, setup]);

  useEffect(() => {
    if (!start) return;
    setLoading(true);
    load();
  }, [load, start]);

  const info = useMemo(() => buildInfo(occ), [occ]);
  return { info, loading, error, reload: load };
};

/* ------------------------------ small pieces ------------------------------ */

const Pulse = ({ style }) => {
  const v = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[style, { opacity: v }]} />;
};

const Skeleton = ({ colors }) => {
  const { dark } = useThemeTokens();
  return (
    <View style={{ gap: 6 }}>
      {[0, 1].map((i) => (
        <Pulse key={i} style={[styles.skelRow, well(colors, dark)]} />
      ))}
    </View>
  );
};

const IconBtn = ({ icon: Icon, onPress, disabled, label, colors }) => {
  const { dark } = useThemeTokens();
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
        { opacity: disabled ? 0.4 : 1 },
        pressed && { transform: [{ scale: 0.96 }] },
      ]}
    >
      <Icon size={16} color={colors.body} />
    </Pressable>
  );
};

const PrimaryBtn = ({ label, onPress, style }) => {
  const { colors } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.primaryBtn,
        { backgroundColor: colors.accent, opacity: pressed ? 0.88 : 1 },
        style,
      ]}
    >
      <Text style={[styles.smallBtnText, { color: '#FFFFFF' }]}>{label}</Text>
    </Pressable>
  );
};

const SmallBtn = ({ children, onPress, colors, tone }) => {
  const { dark } = useThemeTokens();
  const accent = tone === 'accent';
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.smallBtn,
        accent
          ? { backgroundColor: pressed ? colors.hover : colors.brandBg, borderColor: colors.brandLine }
          : surface(colors, dark, pressed),
      ]}
    >
      <Text style={[styles.smallBtnText, { color: accent ? (dark ? colors.brandFg : colors.brandFg) : colors.ink }]}>{children}</Text>
    </Pressable>
  );
};

/* Event / cancellation banner — light: colour wash; dark: glass + coloured edge and icon */
const Banner = ({ b, colors }) => {
  const { dark } = useThemeTokens();
  const K = KINDS[b.kind] || KINDS.event;
  const Icon = K.icon;
  const tone = toneFor(colors, K.toneKey);
  return (
    <View style={[styles.banner, tinted(tone.solid, dark)]}>
      <View style={[styles.edge, { backgroundColor: tone.solid }]} />
      <View style={[styles.bannerIcon, { backgroundColor: alpha(tone.solid, dark ? 0.22 : 0.16, tone.bg) }]}>
        <Icon size={15} color={dark ? tone.solid : tone.tx} />
      </View>
      <View style={styles.flex1}>
        <View style={styles.bannerTop}>
          <Text style={[styles.bannerTitle, { color: dark ? colors.ink : tone.tx }]} numberOfLines={1}>
            {b.title}
          </Text>
          {b.chip ? (
            <View
              style={[
                styles.bannerChip,
                tinted(tone.solid, dark),
              ]}
            >
              <Text style={[styles.bannerChipText, { color: tone.tx }]} numberOfLines={1}>
                {b.chip}
              </Text>
            </View>
          ) : null}
        </View>
        {b.text ? <Text style={[styles.bannerText, { color: dark ? colors.body : tone.tx }]}>{b.text}</Text> : null}
      </View>
    </View>
  );
};

const statusColorOf = (colors, status) =>
  status === 'present'
    ? colors.okSolid
    : status === 'absent'
      ? colors.badSolid
      : status === 'excused'
        ? colors.infoSolid
        : colors.track;

const DayBlock = ({
  variant,
  heading,
  date,
  state,
  todayStr,
  busyId,
  bulkBusy = null,
  onBulkMark = null,
  onMark,
  onOpen,
  onJump,
  colors,
  adviceFor,
  collapsible = false,
  open = true,
  onToggle,
  rowRefs = null,
  rowYRef = null,
}) => {
  const navigate = useNavigate();
  const { dark } = useThemeTokens();
  const { day } = state;
  const waiting = !day && !state.error;
  const shown = ymd(day?.date) || date;
  const future = Boolean(todayStr && shown && shown > todayStr);
  const classes = day?.classes || [];
  const active = classes.filter((c) => c.status !== 'cancelled' && c.status !== 'not_counted');
  const pendingActive = active.filter((c) => !c.lock && (!c.status || c.status === 'pending'));
  const marked = active.filter((c) => c.status !== 'pending').length;
  const criticalItems = adviceFor
    ? active.filter((c) => {
        const a = adviceFor(c);
        return a?.pending && a.toneKey === 'bad';
      })
    : [];
  const critical = criticalItems.length;
  const criticalNames = [...new Set(
    criticalItems.map((c) => c.subject?.code || c.subject?.name || c.name || c.code).filter(Boolean)
  )];
  const allOff = classes.length > 0 && active.length === 0;
  const banners = buildBanners(day);
  const next = variant === 'today' ? day?.nextClass : null;
  const firstTime = active.length ? active.map((c) => c.plannedStartTime).sort()[0] : null;
  const isToday = variant === 'today';
  const showBody = !collapsible || open;

  const titleBlock = (
    <>
      <View style={styles.flex1}>
        {isToday ? (
          <View style={styles.titleRow}>
            <View style={[styles.todayPill, { backgroundColor: colors.brandBg, borderWidth: 1, borderColor: colors.brandLine }]}>
              <Text style={[styles.eyebrow, { color: colors.accentSoft }]}>Today</Text>
            </View>
            <Text numberOfLines={1} style={[styles.todayTitle, { color: colors.ink }]}>
              {longDate(shown) || heading}
            </Text>
          </View>
        ) : (
          <View style={styles.otherTitleCol}>
            <Text style={[styles.otherTitle, { color: colors.ink }]}>
              {heading}
            </Text>
            {longDate(shown) ? (
              <Text numberOfLines={1} style={[styles.dayDate, { color: colors.muted }]}>
                {longDate(shown)}
              </Text>
            ) : null}
          </View>
        )}
      </View>

      <View style={styles.dayRight}>
        {!isToday && day && active.length > 0 ? (
          <View style={[styles.summaryPill, surface(colors, dark)]}>
            <Text numberOfLines={1} style={[styles.daySummary, { color: colors.body }]}>
              {plural(active.length, 'class')}
              {firstTime ? ` · ${firstTime}` : ''}
            </Text>
          </View>
        ) : null}
        {collapsible ? (
          open ? <ChevronUp size={16} color={colors.muted} /> : <ChevronDown size={16} color={colors.muted} />
        ) : null}
      </View>
    </>
  );

  return (
    <View>
      <View style={styles.dayHdr}>
        {collapsible ? (
          <Pressable
            onPress={onToggle}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={`${heading}, ${open ? 'collapse' : 'expand'}`}
            style={styles.dayHdrTop}
          >
            {titleBlock}
          </Pressable>
        ) : (
          <View style={styles.dayHdrTop}>{titleBlock}</View>
        )}

        {!isToday && critical > 0 ? (
          <View style={[styles.dayCriticalPill, { backgroundColor: colors.badBg, borderColor: colors.badLine }]}>
            <AlertTriangle size={12} color={colors.badIcon} />
            <Text numberOfLines={2} style={[styles.dayCriticalText, { color: colors.badFg }]}>
              {`${critical} critical${criticalNames.length ? `: ${criticalNames.join(', ')}` : ''}`}
            </Text>
          </View>
        ) : null}

        {showBody && next && day?.now ? (
          <View style={[styles.nextPill, surface(colors, dark, false, true)]}>
            <View style={[styles.nextTile, { backgroundColor: tileBg(colors, dark), borderWidth: 1, borderColor: dark ? colors.line : colors.brandLine }]}>
              <CalendarClock size={14} color={colors.accentSoft} />
            </View>
            <View style={styles.flex1}>
              <Text style={[styles.nextVal, { color: colors.ink }]} numberOfLines={1}>
                <Text style={[styles.nextLabel, { color: colors.accentSoft }]}>NEXT  </Text>
                {next.subject?.name || 'Class'}{' '}
                <Text style={{ color: colors.accentSoft }}>{untilText(day.now, next.plannedStartTime)}</Text>
              </Text>
            </View>
          </View>
        ) : null}

        {showBody && isToday && active.length > 0 ? (
          <View style={styles.progressWrap}>
            <View style={styles.segRow}>
              {active.map((c, idx) => (
                <View
                  key={occIdOf(c) || `seg-${idx}`}
                  style={[
                    styles.seg,
                    {
                      backgroundColor:
                        !c.status || c.status === 'pending' ? colors.track : statusColorOf(colors, c.status),
                    },
                  ]}
                />
              ))}
            </View>
            <View style={styles.progressMeta}>
              <Text numberOfLines={1} style={[styles.progressCount, { color: colors.muted }]}>
                {marked} of {active.length} marked
                {marked < active.length ? ' · tap a button to update' : ''}
                {critical > 0 ? <Text style={{ color: colors.badFg, fontWeight: '700' }}> · {critical} critical</Text> : null}
              </Text>
              {marked === active.length ? (
                <View style={styles.doneRow}>
                  <Check size={12} color={colors.okFg} />
                  <Text style={[styles.allDone, { color: colors.okFg }]}>All done</Text>
                </View>
              ) : null}
            </View>
            {pendingActive.length > 0 && onBulkMark ? (
              <View style={styles.catchupRow}>
                <Text style={[styles.catchupLabel, { color: colors.body }]}>
                  {plural(pendingActive.length, 'pending class')} left
                </Text>
                <View style={styles.catchupBtns}>
                  <Pressable
                    disabled={Boolean(bulkBusy)}
                    onPress={() => onBulkMark('present')}
                    accessibilityRole="button"
                    accessibilityLabel={`Mark all ${pendingActive.length} pending classes today present`}
                    style={({ pressed }) => [
                      styles.bulkChip,
                      {
                        backgroundColor: colors.okBtn,
                        borderColor: colors.okBtn,
                        opacity: bulkBusy ? 0.55 : pressed ? 0.88 : 1,
                      },
                    ]}
                  >
                    <Check size={12} color="#FFFFFF" strokeWidth={2.6} />
                    <Text style={[styles.bulkChipText, { color: '#FFFFFF' }]}>
                      {bulkBusy === 'present' ? 'Marking…' : 'All Present'}
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={Boolean(bulkBusy)}
                    onPress={() => onBulkMark('absent')}
                    accessibilityRole="button"
                    accessibilityLabel={`Mark all ${pendingActive.length} pending classes today absent`}
                    style={({ pressed }) => [
                      styles.bulkChip,
                      {
                        backgroundColor: colors.badBtn,
                        borderColor: colors.badBtn,
                        opacity: bulkBusy ? 0.55 : pressed ? 0.88 : 1,
                      },
                    ]}
                  >
                    <X size={12} color="#FFFFFF" strokeWidth={2.6} />
                    <Text style={[styles.bulkChipText, { color: '#FFFFFF' }]}>
                      {bulkBusy === 'absent' ? 'Marking…' : 'All Absent'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {showBody ? (
        <View style={styles.dayBody}>
          {waiting ? (
            <Skeleton colors={colors} />
          ) : !day ? null : (
            <>
              {banners.map((b) => (
                <Banner key={b.key} b={b} colors={colors} />
              ))}

              {day && day.isWithinSetup === false ? (
                <Text style={[styles.outsideText, { color: colors.muted }]}>
                  This date is outside your semester, so classes here are not counted.
                </Text>
              ) : null}

              {classes.length > 0 ? (
                classes.map((c, idx) => {
                  const occId = occIdOf(c);
                  const nextId = next ? occIdOf(next) : null;
                  return (
                    <View
                      key={occId || `cls-${idx}`}
                      ref={(el) => {
                        if (!rowRefs || !occId) return;
                        if (el) rowRefs.current[occId] = el;
                        else delete rowRefs.current[occId];
                      }}
                      collapsable={false}
                      onLayout={(e) => {
                        if (rowYRef && occId) rowYRef.current[occId] = e.nativeEvent.layout.y;
                      }}
                    >
                      <AttendanceClassRow
                        c={c}
                        future={future}
                        busy={Boolean(occId && busyId === occId)}
                        next={Boolean(nextId && occId && occId === nextId)}
                        onMark={onMark}
                        onOpen={onOpen ? (cls) => onOpen(cls, shown, future) : undefined}
                        colors={colors}
                        advice={adviceFor ? adviceFor(c) : null}
                      />
                    </View>
                  );
                })
              ) : (
                <View style={[styles.emptyDay, surface(colors, dark, false, true)]}>
                  <View style={[styles.emptyTile, { backgroundColor: tileBg(colors, dark), borderWidth: 1, borderColor: dark ? colors.line : colors.brandLine }]}>
                    <CalendarClock size={16} color={colors.accentSoft} />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={[styles.emptyDayTitle, { color: colors.ink }]}>
                      No classes {isToday ? 'today' : variant === 'tomorrow' ? 'tomorrow' : 'on this day'}
                    </Text>
                    <Text style={[styles.emptyDayText, { color: colors.muted }]}>
                      {day?.nextDay
                        ? `Next class day: ${shortDate(ymd(day.nextDay.date))} (${plural(day.nextDay.classCount, 'class')}).`
                        : 'Add weekly classes in your timetable to see them here.'}
                    </Text>
                  </View>
                  <View style={styles.noShrink}>
                    {day?.nextDay ? (
                      <SmallBtn colors={colors} onPress={() => onJump(ymd(day.nextDay.date))}>
                        View
                      </SmallBtn>
                    ) : (
                      <PrimaryBtn label="Timetable" onPress={() => navigate('/timetable')} />
                    )}
                  </View>
                </View>
              )}

              {allOff ? (
                <Text style={[styles.outsideText, { color: colors.muted }]}>
                  Every class on this day is cancelled, so there is nothing to mark.
                </Text>
              ) : null}
            </>
          )}
        </View>
      ) : null}
    </View>
  );
};

const DayChip = ({ date, info, selected, isToday, onSelect, colors }) => {
  const { dark } = useThemeTokens();
  const total = info?.total || 0;
  const full = total > 0 && info.active === 0;
  const kind = info?.kind;
  const K = kind ? KINDS[kind] : null;
  const Icon = K?.icon;
  const kTone = K ? toneFor(colors, K.toneKey) : null;

  const onSel = dark ? ON_SOLID : '#FFFFFF';
  const ink = selected ? onSel : colors.ink;
  const sub = selected ? onSel : full && kTone ? kTone.tx : colors.muted;

  const look = (pressed) => {
    if (selected) {
      const fill = dark ? SOLID : colors.accent;
      return { backgroundColor: fill, borderColor: fill, borderWidth: 1, opacity: pressed ? 0.88 : 1 };
    }
    const base = full && kTone ? tinted(kTone.solid, dark, pressed) : surface(colors, dark, pressed, true);
    return [base, isToday && { borderWidth: 1, borderColor: colors.brandRing, backgroundColor: colors.brandBg }];
  };

  return (
    <Pressable
      onPress={() => onSelect(date)}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={`${shortDate(date)}${isToday ? ', today' : ''}`}
      style={({ pressed }) => [styles.dayChip, look(pressed)]}
    >
      <Text numberOfLines={1} style={[styles.chipWeek, { color: sub }]}>
        {isToday ? 'Today' : weekdayShort(date)}
      </Text>
      <Text style={[styles.chipNum, { color: ink }]}>{dayNumber(date)}</Text>
      {total === 0 ? (
        <Text style={[styles.chipSub, { color: sub }]}>-</Text>
      ) : full ? (
        <View style={styles.chipOffRow}>
          {Icon ? <Icon size={10} color={sub} /> : null}
          <Text numberOfLines={1} style={[styles.chipSubBold, { color: sub }]}>
            {SHORT[kind] || 'Off'}
          </Text>
        </View>
      ) : (
        <View style={styles.chipOffRow}>
          {info.cancelled > 0 ? (
            <View style={[styles.chipDot, { backgroundColor: kTone?.solid || colors.badSolid }]} />
          ) : null}
          <Text numberOfLines={1} style={[styles.chipSub, { color: sub }]}>
            {info.active} {info.active === 1 ? 'class' : 'classes'}
          </Text>
        </View>
      )}
    </Pressable>
  );
};

/* -------------------------------- Dashboard -------------------------------- */

const Dashboard = () => {
  const outlet = useOutletContext() || {};
  const { setup, reload: reloadSetup } = outlet;
  const { colors, dark } = useThemeTokens();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { scrollToRef } = useScroll();
  const todaySectionRef = useRef(null);
  const todayYRef = useRef(0);
  const rowRefs = useRef({});
  const rowYRef = useRef({});
  const setupId = setup?._id;
  const target = setup?.targetPercentage ?? 75;

  const cachedOv = getCachedSetupOverview(setupId, false);
  const [rawOv, setRawOv] = useState(() => cachedOv || null);
  const [busyId, setBusyId] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(null);
  const [backlogDays, setBacklogDays] = useState([]);
  const [markError, setMarkError] = useState('');
  const [pendingOverride, setPendingOverride] = useState(null);
  const [inspect, setInspect] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [winStart, setWinStart] = useState(null);
  const [selected, setSelected] = useState(null);
  const [tomorrowOpen, setTomorrowOpen] = useState(false);
  const queue = useOfflineQueue(setupId);

  useEffect(() => {
    if (!setupId || rawOv) return undefined;
    let alive = true;
    hydratePersistedValue(`setup:${setupId}:overview:false`).then((val) => {
      if (alive && val) setRawOv((prev) => prev || val);
    });
    return () => {
      alive = false;
    };
  }, [setupId, rawOv]);

  const [overallOverride, setOverallOverride] = useState(null);
  const [subjectRowsOverride, setSubjectRowsOverride] = useState(null);

  const effectiveOv = useMemo(
    () => overlayQueuedMarksOnAttendance(setupId, rawOv, queue.items),
    [setupId, rawOv, queue.items]
  );
  const overall = overallOverride || (effectiveOv ? overallOf(effectiveOv) : null);
  const subjectRows = useMemo(
    () => subjectRowsOverride || (effectiveOv ? rowsOf(effectiveOv).map(readRow) : []),
    [subjectRowsOverride, effectiveOv]
  );
  const setOverall = useCallback((fn) => {
    setOverallOverride((prev) => {
      const base = prev || (effectiveOv ? overallOf(effectiveOv) : null);
      return typeof fn === 'function' ? fn(base) : fn;
    });
  }, [effectiveOv]);
  const setSubjectRows = useCallback((fn) => {
    setSubjectRowsOverride((prev) => {
      const base = prev || (effectiveOv ? rowsOf(effectiveOv).map(readRow) : []);
      return typeof fn === 'function' ? fn(base) : fn;
    });
  }, [effectiveOv]);

  const rawToday = useDay(setupId, null, true, setup);
  const today = useMemo(() => {
    if (!rawToday.day || !queue.items.length) return rawToday;
    return {
      ...rawToday,
      day: {
        ...rawToday.day,
        classes: overlayQueuedMarksOnClasses(setupId, rawToday.day.classes, queue.items),
      },
    };
  }, [rawToday, setupId, queue.items]);
  const todayStr = today.day?.isToday && today.day.date ? ymd(today.day.date) : null;
  const tomorrowStr = todayStr ? shift(todayStr, 1) : null;
  const tomorrow = useDay(setupId, tomorrowStr, Boolean(tomorrowStr), setup);
  const detail = useDay(setupId, selected, Boolean(selected), setup);
  const strip = useStrip(setupId, winStart, setup);
  const remaining = useRemainingClasses(setup, { subjects: subjectRows, enabled: overall !== null });
  const todayDateRef = useRef(todayStr || '');
  todayDateRef.current = todayStr || '';

  useEffect(() => {
    if (!setupId || !today.day) return;
    syncHomeWidget(setupId, {
      setup,
      todayClasses: today.day.classes,
      overallPct: overall?.pct,
    });
  }, [setupId, setup, today.day, overall?.pct]);

  useEffect(() => {
    if (searchParams.get('help') === '1') {
      setHelpOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('help');
      setSearchParams(next, { replace: true });
      return;
    }
    if (searchParams.get('focus') === 'mark') {
      const t = setTimeout(() => {
        const firstPending = (today.day?.classes || []).find(
          (c) => !c.lock && (!c.status || c.status === 'pending')
        );
        const firstId = firstPending ? occIdOf(firstPending) : null;
        const targetRef = (firstId && rowRefs.current[firstId]) || todaySectionRef;
        const fallbackY = todayYRef.current + (firstId ? rowYRef.current[firstId] || 0 : 0);
        scrollToRef(targetRef, firstPending ? -80 : -10, fallbackY);
      }, 140);
      if (typeof t.unref === 'function') t.unref();
      const next = new URLSearchParams(searchParams);
      next.delete('focus');
      setSearchParams(next, { replace: true });
      return () => clearTimeout(t);
    }
    return undefined;
  }, [searchParams, setSearchParams, scrollToRef, today.day?.classes]);

  const loadOverall = useCallback(async () => {
    try {
      await flushOfflineQueue().catch(() => {});
      const ov = await attendanceApi.overview(setupId);
      setRawOv((prev) => (isSameSnapshot(prev, ov) ? prev : ov));
      setOverallOverride(null);
      setSubjectRowsOverride(null);
    } catch {
      /* keep previous */
    }
  }, [setupId]);

  const loadBacklog = useCallback(async ({ force = false } = {}) => {
    if (!todayStr) return;
    const bKey = `setup:${setupId}:backlog:${todayStr}`;
    const cached = !force ? getCached(bKey)?.value || (await hydratePersistedValue(bKey)) : null;
    if (cached) {
      setBacklogDays(cached);
      if (!force) {
        // Still refresh live in background when online
      }
    }
    try {
      const res = await occurrencesApi.range(setupId, {
        from: shift(todayStr, -7),
        to: shift(todayStr, -1),
      });
      const byDate = {};
      for (const c of asList(res, 'occurrences')) {
        if (!c || c.lock) continue;
        if (!isVisibleClass(c, setup)) continue;
        if (c.status && c.status !== 'pending') continue;
        const d = ymd(c.date);
        if (!d || d >= todayStr) continue;
        if (!byDate[d]) byDate[d] = [];
        byDate[d].push(c);
      }
      const next = Object.keys(byDate)
        .sort((a, b) => b.localeCompare(a))
        .map((date) => ({ date, classes: byDate[date] }));
      setCached(bKey, next, { persist: true });
      setBacklogDays((prev) => (isSameSnapshot(prev, next) ? prev : next));
    } catch {
      /* keep previous */
    }
  }, [setupId, todayStr, setup]);

  useEffect(() => {
    loadOverall();
  }, [loadOverall]);

  useOnReconnect(() => {
    loadOverall();
    loadBacklog({ force: true });
  });

  useEffect(() => {
    const syncMidnight = () => {
      const liveDate = todayDateRef.current;
      if (liveDate && liveDate !== todayInZone(setup?.timezone)) {
        today.reload();
        tomorrow.reload();
        strip.reload();
        loadOverall();
      }
    };
    const timer = setInterval(syncMidnight, 60000);
    if (typeof timer.unref === 'function') timer.unref();
    const sub = AppState?.addEventListener?.('change', (state) => {
      if (state === 'active') {
        today.reload();
        loadOverall();
      }
    });
    return () => {
      clearInterval(timer);
      sub?.remove?.();
    };
  }, [setup?.timezone, today, tomorrow, strip, loadOverall]);

  useEffect(() => {
    if (!todayStr) return undefined;
    return scheduleIdle(() => {
      loadBacklog();
    });
  }, [loadBacklog, todayStr]);

  useEffect(() => {
    if (todayStr && !winStart) setWinStart(todayStr);
  }, [todayStr, winStart]);

  useEffect(() => {
    if (selected || !todayStr || !tomorrow.day) return;
    const nextDay = tomorrow.day.nextDay?.date ? ymd(tomorrow.day.nextDay.date) : shift(todayStr, 2);
    setSelected(nextDay);
    if (nextDay > shift(todayStr, WINDOW - 1)) setWinStart(shift(nextDay, -2));
  }, [selected, todayStr, tomorrow.day]);

  /* Skip advice per class, normalized across both id and populated subjectId/name shapes. */
  const bySubject = useMemo(() => {
    const m = {};
    for (const r of subjectRows) {
      const k = rowKey(r);
      if (k) m[k] = r;
    }
    return m;
  }, [subjectRows]);

  const remainingReady =
    remaining.status === 'ready' && Object.keys(remaining.bySubject || {}).length > 0;

  const adviceFor = useCallback(
    (c) => {
      if (!c || c.lock === 'official_cancellation' || c.lock === 'outside_range' || c.status === 'cancelled' || c.status === 'not_counted') {
        return null;
      }
      const cid = classKey(c);
      const s =
        (cid && bySubject[cid]) ||
        subjectRows.find(
          (r) =>
            (r.code && c.subject?.code && r.code === c.subject.code) ||
            (r.name && c.subject?.name && r.name === c.subject.name)
        ) ||
        (subjectRows.length ? (overall ? { attended: 0, held: 0, target } : null) : overall);
      const rem = remainingReady && cid ? (remaining.bySubject[cid] ?? s?.left ?? 0) : (s?.left ?? null);
      const adv = adviceOf(s, target, c.attendanceUnits || 1, rem);
      if (!adv) return null;
      return { ...adv, pending: !c.status || c.status === 'pending' };
    },
    [bySubject, subjectRows, overall, target, remainingReady, remaining.bySubject]
  );

  const critical = useMemo(
    () =>
      subjectRows
        .filter((r) => {
          const t = Number(r.target ?? target);
          const left = remaining.status === 'ready' ? remaining.bySubject[String(r.id)] || 0 : null;
          const plan = left != null && r.held > 0 ? semesterPlan(r.attended, r.held, left, t) : null;
          return statusOf(r.pct, t) === 'below' || (plan != null && left > 0 && !plan.canReach);
        })
        .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0)),
    [subjectRows, target, remaining.status, remaining.bySubject]
  );

  usePullToRefresh(async () => {
    await Promise.all([
      today.reload(),
      tomorrow.reload(),
      detail.reload(),
      strip.reload(),
      loadOverall(),
      loadBacklog({ force: true }),
    ]);
  });

  const patchCounts = useCallback((c, dAtt, dHeld, dLeft = 0) => {
    if (!dAtt && !dHeld && !dLeft) return;
    const cid = classKey(c);
    setOverall((o) => shiftCounts(o, dAtt, dHeld, dLeft));
    setSubjectRows((list) =>
      list.map((r) => {
        const match =
          (cid && rowKey(r) === cid) ||
          (r.code && c.subject?.code && r.code === c.subject.code) ||
          (r.name && c.subject?.name && r.name === c.subject.name);
        return match ? shiftCounts(r, dAtt, dHeld, dLeft) : r;
      })
    );
  }, [setOverall, setSubjectRows]);

  const refreshAfterMark = useCallback(
    async ({ occDate = '', includeOverride = false } = {}) => {
      const jobs = [loadOverall()];
      if (!occDate || !todayStr || occDate === todayStr) jobs.push(today.reload());
      if (tomorrowStr && occDate === tomorrowStr) jobs.push(tomorrow.reload());
      if (selected && (!occDate || occDate === selected)) jobs.push(detail.reload());
      if (includeOverride) jobs.push(strip.reload());
      if (occDate && todayStr && occDate < todayStr) jobs.push(loadBacklog({ force: true }));
      await Promise.all(jobs);
    },
    [loadOverall, loadBacklog, today, tomorrow, detail, strip, todayStr, tomorrowStr, selected]
  );

  const markSeqRef = useRef({});

  const applyMark = async (c, status, override = false) => {
    const occId = occIdOf(c);
    if (!occId) return;
    const prevStatus = c.status || 'pending';
    const nextStatus = !c.lock && prevStatus === status ? 'pending' : status;
    const { dAtt, dHeld, dLeft: rawDLeft } = statusDelta(prevStatus, nextStatus, c.attendanceUnits || 1);
    const occDate = ymd(c.date);
    const dLeft = !todayStr || !occDate || occDate >= todayStr ? rawDLeft : 0;
    const mySeq = (markSeqRef.current[occId] || 0) + 1;
    markSeqRef.current[occId] = mySeq;

    setMarkError('');
    today.patchStatus(occId, nextStatus);
    tomorrow.patchStatus(occId, nextStatus);
    detail.patchStatus(occId, nextStatus);
    patchCounts(c, dAtt, dHeld, dLeft);
    setInspect((cur) => (cur && occIdOf(cur.c) === occId ? { ...cur, c: { ...cur.c, status: nextStatus } } : cur));

    const queueMark = () =>
      enqueueOfflineMark({
        setupId,
        occurrenceId: occId,
        status: nextStatus,
        override,
        date: occDate || todayStr || '',
        subjectId: classKey(c),
        ruleId: c.recurringRuleId || c.ruleId || '',
        startTime: c.plannedStartTime || c.startTime || '',
        className: c.subject?.name || c.name || '',
        attendanceUnits: c.attendanceUnits || 1,
        prevStatus,
      });

    const isLocalOcc = String(occId).startsWith('pred:') || String(occId).startsWith('temp:');
    if (getNetworkOffline() || isLocalOcc) {
      queueMark();
      if (!getNetworkOffline()) flushOfflineQueue().catch(() => {});
      return;
    }

    try {
      if (nextStatus === 'pending') await occurrencesApi.clear(setupId, occId);
      else await occurrencesApi.mark(setupId, occId, nextStatus, override);
      if (markSeqRef.current[occId] === mySeq) {
        refreshAfterMark({ occDate, includeOverride: override }).catch(() => {});
      }
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        queueMark();
        return;
      }
      if (markSeqRef.current[occId] === mySeq) {
        today.patchStatus(occId, prevStatus);
        tomorrow.patchStatus(occId, prevStatus);
        detail.patchStatus(occId, prevStatus);
        patchCounts(c, -dAtt, -dHeld, -dLeft);
        setInspect((cur) => (cur && occIdOf(cur.c) === occId ? { ...cur, c: { ...cur.c, status: prevStatus } } : cur));
        setMarkError(errMsg(e, "We couldn't save your attendance. Please try again."));
      }
    }
  };

  const markAllTodayPending = async (status) => {
    const pendingClasses = (today.day?.classes || []).filter((c) => !c.lock && (!c.status || c.status === 'pending'));
    const pendingIds = pendingClasses.map(occIdOf).filter(Boolean);
    if (!pendingIds.length || bulkBusy) return;
    setBulkBusy(status);
    setMarkError('');

    const applied = [];
    for (const item of pendingClasses) {
      const id = occIdOf(item);
      if (!id) continue;
      const { dAtt, dHeld, dLeft: rawDLeft } = statusDelta(item.status || 'pending', status, item.attendanceUnits || 1);
      const itemDate = ymd(item.date);
      const dLeft = !todayStr || !itemDate || itemDate >= todayStr ? rawDLeft : 0;
      today.patchStatus(id, status);
      patchCounts(item, dAtt, dHeld, dLeft);
      applied.push({ item, id, dAtt, dHeld, dLeft, prevStatus: item.status || 'pending', itemDate });
    }

    const queueBulkOffline = () => {
      for (const a of applied) {
        enqueueOfflineMark({
          setupId,
          occurrenceId: a.id,
          status,
          date: a.itemDate || todayStr || '',
          subjectId: classKey(a.item),
          ruleId: a.item.recurringRuleId || a.item.ruleId || '',
          startTime: a.item.plannedStartTime || a.item.startTime || '',
          className: a.item.subject?.name || a.item.name || '',
          attendanceUnits: a.item.attendanceUnits || 1,
          prevStatus: a.prevStatus,
        });
      }
    };

    const hasLocalOnly = pendingIds.some((id) => String(id).startsWith('pred:') || String(id).startsWith('temp:'));
    if (getNetworkOffline() || hasLocalOnly) {
      queueBulkOffline();
      setBulkBusy(null);
      if (!getNetworkOffline()) flushOfflineQueue().catch(() => {});
      return;
    }

    try {
      await occurrencesApi.bulkMark(setupId, { occurrenceIds: pendingIds, status });
      refreshAfterMark({ occDate: todayStr || '' }).catch(() => {});
    } catch (e) {
      if (isNetworkOfflineError(e)) {
        queueBulkOffline();
        return;
      }
      for (const a of applied) {
        today.patchStatus(a.id, a.prevStatus);
        patchCounts(a.item, -a.dAtt, -a.dHeld, -a.dLeft);
      }
      setMarkError(errMsg(e, "We couldn't update today's classes. Please try again."));
    } finally {
      setBulkBusy(null);
    }
  };

  const mark = (c, status) => {
    if (c.lock === 'official_cancellation' || c.lock === 'outside_range') return;
    if (c.lock === 'cancelled_by_cause') {
      if (status === c.status) return;
      setPendingOverride({ c, status });
      return;
    }
    triggerMarkHaptic();
    applyMark(c, status);
    scheduleReminderSync(setupId);
    syncHomeWidget(setupId);
    const prevStatus = c.status || 'pending';
    const isMarking = prevStatus !== status && status !== 'pending';
    if (isMarking) {
      const list = today.day?.classes || [];
      const curId = occIdOf(c);
      const idx = list.findIndex((x) => occIdOf(x) === curId);
      const isPending = (x) => !x.lock && (!x.status || x.status === 'pending');
      const nextPending =
        list.slice(idx + 1).find(isPending) || list.find((x) => occIdOf(x) !== curId && isPending(x));
      const nextId = nextPending ? occIdOf(nextPending) : null;
      if (nextId) {
        requestAnimationFrame(() => {
          scrollToRef(rowRefs.current[nextId], -80, todayYRef.current + (rowYRef.current[nextId] || 0));
        });
      }
    }
  };

  const confirmOverride = async () => {
    const p = pendingOverride;
    setPendingOverride(null);
    if (p) await applyMark(p.c, p.status, true);
  };

  const selectDate = (d) => {
    setSelected(d);
    if (winStart && (d < winStart || d > shift(winStart, WINDOW - 1))) setWinStart(shift(d, -2));
  };

  const days = winStart ? Array.from({ length: WINDOW }, (_, i) => shift(winStart, i)) : [];
  const upcoming = days.filter((d) => todayStr && d >= todayStr && strip.info[d]?.cancelled > 0).slice(0, 5);

  const overallStatus = statusOf(overall?.pct, target);
  const overallTone = STATUS_META[overallStatus].tone;
  const statusColor =
    overallTone === 'green'
      ? colors.okFg
      : overallTone === 'amber'
        ? colors.warnFg
        : overallTone === 'red'
          ? colors.badFg
          : colors.muted;
  const statusBg =
    overallTone === 'green'
      ? colors.okBg
      : overallTone === 'amber'
        ? colors.warnBg
        : overallTone === 'red'
          ? colors.badBg
          : colors.inset;
  const statusLine =
    overallTone === 'green'
      ? colors.okLine
      : overallTone === 'amber'
        ? colors.warnLine
        : overallTone === 'red'
          ? colors.badLine
          : colors.lineSoft;

  const error = today.error || tomorrow.error || detail.error || markError;

  if (today.loading && !today.day) {
    return (
      <View style={styles.page}>
        <PageSpinner compact label="Loading dashboard" sub="Fetching today's classes and attendance…">
          <SkeletonCards count={3} height={96} />
        </PageSpinner>
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <PageHeader
        title="Dashboard"
        subtitle={[setup.name, [setup.branch, setup.section].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}
        status={
          <SyncStatusPill
            syncing={today.syncing}
            offline={today.offline}
            queuedCount={queue.count}
            flushing={queue.flushing}
            onRetry={today.reload}
          />
        }
        action={
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setHelpOpen(true)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="How attendance marking works"
              style={({ pressed }) => [styles.iconBtn, surface(colors, dark, pressed)]}
            >
              <HelpCircle size={16} color={colors.body} />
            </Pressable>
          </View>
        }
      />

      {error ? <Alert type="error">{error}</Alert> : null}

      <View style={styles.stack}>
        <OfficialConnectPrompt
          setup={setup}
          onConnected={async () => {
            await reloadSetup?.();
            await Promise.all([today.reload(), tomorrow.reload(), detail.reload(), strip.reload(), loadOverall(), loadBacklog()]);
          }}
        />
        <SetupEndedPrompt setup={setup} onArchived={() => reloadSetup?.()} onDeleted={() => reloadSetup?.()} />

        {/* Overall */}
        <FadeIn delay={40}>
          <Panel style={styles.overallCard}>
            <View style={styles.overallHdr}>
              <Text style={[styles.sectionLabel, { color: colors.muted }]}>Overall attendance</Text>
              <Link to="/attendance">
                <View style={[styles.detailsPill, surface(colors, dark)]}>
                  <Text style={[styles.detailsLink, { color: colors.accentSoft }]}>Planner</Text>
                  <ArrowRight size={13} color={colors.accentSoft} />
                </View>
              </Link>
            </View>
            {overall?.pct != null ? (
              <>
                <View style={styles.ringRow}>
                  <Ring value={overall.pct} target={target} tone={overallTone} size={74}>
                    <Text style={[styles.ringPct, { color: colors.ink }]} numberOfLines={1}>
                      {overall.pct}%
                    </Text>
                  </Ring>
                  <View style={styles.ringInfo}>
                    <View style={[styles.statusPill, { backgroundColor: statusBg, borderWidth: 1, borderColor: statusLine }]}>
                      <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                      <Text style={[styles.statusText, { color: statusColor }]}>{STATUS_META[overallStatus].label}</Text>
                    </View>
                    <Text style={[styles.overallSub, { color: colors.body }]}>
                      Attended <Text style={styles.bold}>{overall.attended}</Text> of{' '}
                      <Text style={styles.bold}>{overall.held}</Text> classes
                      <Text style={{ color: colors.muted }}> · target {target}%</Text>
                    </Text>
                  </View>
                </View>
                <View style={{ marginTop: 12 }}>
                  <ProgressBar value={overall.pct} target={target} />
                </View>
              </>
            ) : (
              <Text style={[styles.emptyOverall, { color: colors.muted }]}>
                Mark your classes to see your attendance percentage here.
              </Text>
            )}
            {critical.length > 0 ? (
              <Pressable
                onPress={() => navigate('/attendance')}
                accessibilityRole="button"
                accessibilityLabel={`${plural(critical.length, 'critical subject')}, open attendance`}
                style={({ pressed }) => [
                  styles.criticalBar,
                  {
                    backgroundColor: colors.badBg,
                    borderWidth: 1,
                    borderColor: colors.badLine,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <View style={[styles.edge, { backgroundColor: colors.badSolid }]} />
                <AlertTriangle size={16} color={colors.badIcon} />
                <View style={styles.flex1}>
                  <Text style={[styles.criticalTitle, { color: colors.badFg }]} numberOfLines={1}>
                    {plural(critical.length, 'critical subject')}
                  </Text>
                  <Text style={[styles.criticalNames, { color: colors.body }]} numberOfLines={1}>
                    {critical
                      .slice(0, 2)
                      .map((r) => (r.pct == null ? r.name : `${r.name} ${r.pct}%`))
                      .join(', ')}
                    {critical.length > 2 ? ` +${critical.length - 2} more` : ''}
                  </Text>
                </View>
                <ChevronRight size={15} color={colors.badFg} />
              </Pressable>
            ) : null}
          </Panel>
        </FadeIn>

        {/* Today */}
        <View
          ref={todaySectionRef}
          collapsable={false}
          onLayout={(e) => {
            todayYRef.current = e.nativeEvent.layout.y;
          }}
        >
          <FadeIn delay={80}>
            <Panel style={styles.dayCard}>
              <DayBlock
                variant="today"
                heading="Today"
                date={todayStr}
                state={today}
                todayStr={todayStr}
                busyId={busyId}
                bulkBusy={bulkBusy}
                onBulkMark={markAllTodayPending}
                onMark={mark}
                onOpen={(c, d, future) => setInspect({ c, date: d, future })}
                onJump={selectDate}
                colors={colors}
                adviceFor={adviceFor}
                rowRefs={rowRefs}
                rowYRef={rowYRef}
              />
            </Panel>
          </FadeIn>
        </View>

        {/* Unmarked backlog (last 7 days) */}
        {backlogDays.length > 0 ? (() => {
          const totalBacklog = backlogDays.reduce((s, d) => s + d.classes.length, 0);
          return (
            <FadeIn delay={100}>
              <Panel style={styles.overallCard}>
                <View style={styles.overallHdr}>
                  <View style={styles.backlogHeadLeft}>
                    <View style={[styles.comingIcon, { backgroundColor: colors.warnBg, borderWidth: 1, borderColor: colors.warnLine }]}>
                      <Clock size={14} color={colors.warnIcon} />
                    </View>
                    <View style={styles.flex1}>
                      <Text style={[styles.otherTitle, { color: colors.ink }]}>
                        Unmarked backlog ({totalBacklog})
                      </Text>
                      <Text style={[styles.comingSub, { color: colors.muted }]}>
                        Last 7 days · tap a date to mark here or open Calendar
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => navigate('/calendar', { state: { focusDate: backlogDays[backlogDays.length - 1].date } })}
                    accessibilityRole="button"
                    accessibilityLabel="Review unmarked backlog in Calendar"
                    style={({ pressed }) => [styles.detailsPill, surface(colors, dark, pressed)]}
                  >
                    <CalendarDays size={13} color={colors.accentSoft} />
                    <Text style={[styles.detailsLink, { color: colors.accentSoft }]}>Calendar</Text>
                  </Pressable>
                </View>
                <View style={styles.backlogChips}>
                  {backlogDays.map((b) => (
                    <Pressable
                      key={b.date}
                      onPress={() => selectDate(b.date)}
                      accessibilityRole="button"
                      accessibilityLabel={`Jump to ${shortDate(b.date)}, ${plural(b.classes.length, 'unmarked class')}`}
                      style={({ pressed }) => [
                        styles.backlogChip,
                        surface(colors, dark, pressed, true),
                        selected === b.date && { borderColor: colors.accentSoft },
                      ]}
                    >
                      <Text style={[styles.backlogChipText, { color: colors.ink }]}>
                        {shortDate(b.date)}
                      </Text>
                      <View style={[styles.backlogPill, { backgroundColor: colors.warnBg, borderWidth: 1, borderColor: colors.warnLine }]}>
                        <Text style={[styles.backlogPillText, { color: colors.warnFg }]}>{b.classes.length}</Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              </Panel>
            </FadeIn>
          );
        })() : null}

        {/* Tomorrow */}
        {tomorrowStr ? (
          <FadeIn delay={120}>
            <Panel style={styles.dayCard}>
              <DayBlock
                variant="tomorrow"
                heading="Tomorrow"
                date={tomorrowStr}
                state={tomorrow}
                todayStr={todayStr}
                busyId={busyId}
                onMark={mark}
                onOpen={(c, d, future) => setInspect({ c, date: d, future })}
                onJump={selectDate}
                colors={colors}
                adviceFor={adviceFor}
                collapsible
                open={tomorrowOpen}
                onToggle={() => setTomorrowOpen((o) => !o)}
              />
            </Panel>
          </FadeIn>
        ) : null}

        {/* Browse */}
        <FadeIn delay={160}>
          <Panel style={styles.dayCard}>
            <View style={styles.sliderTop}>
              <View style={styles.flex1}>
                <Text numberOfLines={1} style={[styles.otherTitle, { color: colors.ink }]}>
                  Browse other days
                </Text>
                {winStart ? (
                  <Text numberOfLines={1} style={[styles.dayDate, { color: colors.muted }]}>
                    {rangeLabel(winStart, shift(winStart, WINDOW - 1))}
                  </Text>
                ) : null}
              </View>
              <View style={styles.sliderBtns}>
                {todayStr && winStart !== todayStr ? (
                  <SmallBtn colors={colors} tone="accent" onPress={() => setWinStart(todayStr)}>
                    Today
                  </SmallBtn>
                ) : null}
                <IconBtn
                  icon={ChevronLeft}
                  label="Previous week"
                  disabled={!winStart}
                  onPress={() => setWinStart((w) => shift(w, -7))}
                  colors={colors}
                />
                <IconBtn
                  icon={ChevronRight}
                  label="Next week"
                  disabled={!winStart}
                  onPress={() => setWinStart((w) => shift(w, 7))}
                  colors={colors}
                />
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripContent}>
              {days.length === 0 || (strip.loading && Object.keys(strip.info).length === 0)
                ? Array.from({ length: 7 }, (_, i) => (
                    <Pulse key={i} style={[styles.dayChipSkel, well(colors, dark)]} />
                  ))
                : days.map((d) => (
                    <DayChip
                      key={d}
                      date={d}
                      info={strip.info[d]}
                      selected={d === selected}
                      isToday={d === todayStr}
                      onSelect={selectDate}
                      colors={colors}
                    />
                  ))}
            </ScrollView>

            {strip.error ? <Text style={[styles.stripError, { color: colors.warnFg }]}>{strip.error}</Text> : null}

            {selected ? (
              <View style={[styles.detailWrap, { borderTopColor: dark ? LINE : colors.lineSoft }]}>
                <DayBlock
                  variant="detail"
                  heading={selected === todayStr ? 'Today' : selected === tomorrowStr ? 'Tomorrow' : shortDate(selected)}
                  date={selected}
                  state={detail}
                  todayStr={todayStr}
                  busyId={busyId}
                  onMark={mark}
                  onOpen={(c, d, future) => setInspect({ c, date: d, future })}
                  onJump={selectDate}
                  colors={colors}
                  adviceFor={adviceFor}
                />
              </View>
            ) : null}
          </Panel>
        </FadeIn>

        {/* Coming up */}
        {upcoming.length > 0 ? (
          <FadeIn delay={200}>
            <Panel style={styles.overallCard}>
              <Text style={[styles.otherTitle, { color: colors.ink }]}>Coming up</Text>
              <Text style={[styles.comingSub, { color: colors.muted }]}>
                Cancelled classes in the next two weeks. Tap to view.
              </Text>
              <View style={styles.comingList}>
                {upcoming.map((d) => {
                  const i = strip.info[d];
                  const K = KINDS[i.kind] || KINDS.calendar_event;
                  const Icon = K.icon;
                  const kTone = toneFor(colors, K.toneKey);
                  const full = i.active === 0;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => selectDate(d)}
                      accessibilityRole="button"
                      accessibilityLabel={`${K.label}, ${shortDate(d)}`}
                      style={({ pressed }) => [
                        styles.comingItem,
                        surface(colors, dark, pressed, true),
                      ]}
                    >
                      <View style={[styles.edge, { backgroundColor: kTone.solid }]} />
                      <View style={[styles.comingIcon, { backgroundColor: alpha(kTone.solid, dark ? 0.22 : 0.16, kTone.bg) }]}>
                        <Icon size={14} color={dark ? kTone.solid : kTone.tx} />
                      </View>
                      <View style={styles.flex1}>
                        <Text style={[styles.comingTitle, { color: colors.ink }]} numberOfLines={1}>
                          {K.label}
                        </Text>
                        <Text style={[styles.comingMeta, { color: colors.muted }]} numberOfLines={1}>
                          {shortDate(d)} · {full ? 'all classes off' : `${plural(i.cancelled, 'class')} off`}
                        </Text>
                      </View>
                      <ChevronRight size={15} color={colors.faint} />
                    </Pressable>
                  );
                })}
              </View>
            </Panel>
          </FadeIn>
        ) : null}
      </View>

      <Modal
        open={Boolean(inspect)}
        onClose={() => setInspect(null)}
        title={inspect?.c?.subject?.name || inspect?.c?.name || 'Class details'}
      >
        {inspect?.c ? (() => {
          const ic = inspect.c;
          const adv = adviceFor(ic);
          const locked = ic.lock === 'official_cancellation' || ic.lock === 'outside_range' || ic.status === 'not_counted';
          const factList = [
            ['Date', longDate(inspect.date) || inspect.date],
            ['Time', `${ic.plannedStartTime || ic.start || ''}–${ic.plannedEndTime || ic.end || ''}`],
            ['Type', ic.classType || ic.type],
            ['Room', ic.room],
            ['Faculty', ic.professor],
            ['Units', ic.attendanceUnits > 1 ? `${ic.attendanceUnits} units` : null],
            ['Status', statusText(ic.status)],
          ].filter(([, v]) => v);

          return (
            <View style={{ gap: 12 }}>
              {adv ? (
                <View style={[styles.detailAdviceBox, surface(colors, dark)]}>
                  <AdviceLine advice={adv} colors={colors} />
                </View>
              ) : null}
              <View style={[styles.detailCardBox, surface(colors, dark)]}>
                {factList.map(([k, v], idx) => (
                  <View
                    key={k}
                    style={[
                      styles.detailFactRow,
                      idx > 0 && { borderTopWidth: HAIR, borderTopColor: dark ? LINE : colors.line },
                    ]}
                  >
                    <Text style={[styles.detailFactKey, { color: colors.muted }]}>{k}</Text>
                    <Text style={[styles.detailFactVal, { color: colors.ink }]}>{v}</Text>
                  </View>
                ))}
              </View>
              {!locked ? (
                <MarkButtons
                  c={ic}
                  future={inspect.future}
                  busy={Boolean(occIdOf(ic) && busyId === occIdOf(ic))}
                  onMark={(item, st) => {
                    if (item.lock === 'cancelled_by_cause') setInspect(null);
                    mark(item, st);
                  }}
                  colors={colors}
                />
              ) : null}
            </View>
          );
        })() : null}
      </Modal>

      <Modal open={Boolean(pendingOverride)} onClose={() => setPendingOverride(null)} title="Mark this cancelled class?">
        <View style={{ gap: 14 }}>
          <Text style={[styles.modalBody, { color: colors.body }]}>
            This class was cancelled by one of your calendar events. If you mark it, it will count towards your attendance again.
          </Text>
          <View style={styles.modalActions}>
            <Pressable
              onPress={() => setPendingOverride(null)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.secondaryBtn,
                surface(colors, dark, pressed),
              ]}
            >
              <Text style={[styles.secondaryText, { color: colors.ink }]}>Keep it cancelled</Text>
            </Pressable>
            <PrimaryBtn label="Mark anyway" onPress={confirmOverride} style={styles.modalPrimary} />
          </View>
        </View>
      </Modal>

      <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="How marking works">
        <View style={{ gap: 10 }}>
          {[
            ['Present', 'Adds to both attended and held classes, raising your percentage.', colors.okSolid],
            ['Absent', 'Adds to held classes only, lowering your percentage.', colors.badSolid],
            ["Don't count (Excused)", 'Excluded from held and attended counts so your percentage stays unchanged.', colors.infoSolid],
            ['Tap again to undo', 'Tapping an active mark clears it back to pending.', colors.accent],
          ].map(([titleText, descText, dotColor]) => (
            <View key={titleText} style={[styles.detailCardBox, surface(colors, dark), { padding: 12, gap: 4 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }} />
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>{titleText}</Text>
              </View>
              <Text style={{ fontSize: 13, lineHeight: 18, color: colors.body }}>{descText}</Text>
            </View>
          ))}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 14,
  },
  flex1: { flex: 1, minWidth: 0 },
  noShrink: { flexShrink: 0 },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  edge: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3.5, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  stack: { gap: 14 },
  panel: { borderRadius: 22, overflow: 'hidden' },

  sectionLabel: { fontSize: 11.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.7 },
  todayPill: { minHeight: 24, paddingHorizontal: 10, borderRadius: 999, justifyContent: 'center' },
  eyebrow: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },

  overallCard: { padding: 16 },
  overallHdr: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailsPill: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 30, paddingHorizontal: 11, borderRadius: 12 },
  detailsLink: { fontSize: 12.5, fontWeight: '600' },
  detailAdviceBox: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  detailCardBox: { borderRadius: 16, paddingHorizontal: 14 },
  detailFactRow: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 10 },
  detailFactKey: { width: 70, fontSize: 12, fontWeight: '600' },
  detailFactVal: { flex: 1, fontSize: 13.5, fontWeight: '500', textTransform: 'capitalize' },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10 },
  ringInfo: { flex: 1, minWidth: 0, gap: 6 },
  ringPct: { fontSize: 16, fontWeight: '700', letterSpacing: -0.3, textAlign: 'center' },
  statusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 12, fontWeight: '600' },
  overallSub: { fontSize: 13, lineHeight: 18 },
  bold: { fontWeight: '700' },
  criticalBar: {
    marginTop: 12,
    overflow: 'hidden',
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 12,
  },
  criticalTitle: { fontSize: 13.5, fontWeight: '700' },
  criticalNames: { fontSize: 12, marginTop: 1 },
  emptyOverall: { fontSize: 13, marginTop: 8, lineHeight: 18 },

  dayCard: { padding: 0 },
  dayHdr: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  dayHdrTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 28 },
  titleRow: { flexDirection: 'row', alignItems: 'center', columnGap: 8, minWidth: 0 },
  otherTitleCol: { gap: 2, minWidth: 0 },
  dayRight: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  todayTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3, flexShrink: 1 },
  otherTitle: { fontSize: 16.5, fontWeight: '700', letterSpacing: -0.2 },
  dayDate: { fontSize: 12.5 },
  summaryPill: {
    minHeight: 26,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  daySummary: { fontSize: 11.5, fontWeight: '600' },
  dayCriticalPill: {
    marginTop: 8,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  dayCriticalText: { flexShrink: 1, fontSize: 12, fontWeight: '600' },

  nextPill: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nextTile: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  nextLabel: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.6 },
  nextVal: { fontSize: 13, fontWeight: '600' },

  progressWrap: { marginTop: 10, gap: 6 },
  progressMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  progressCount: { flex: 1, minWidth: 0, fontSize: 12, fontWeight: '500' },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 0 },
  allDone: { fontSize: 12, fontWeight: '600' },
  segRow: { flexDirection: 'row', gap: 3 },
  seg: { flex: 1, height: 5, borderRadius: 999 },
  catchupRow: {
    marginTop: 4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catchupLabel: { fontSize: 12, fontWeight: '600' },
  catchupBtns: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  bulkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 32,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  bulkChipText: { fontSize: 12, fontWeight: '600' },
  backlogHeadLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  backlogChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  backlogChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 34,
    paddingLeft: 11,
    paddingRight: 7,
    paddingVertical: 5,
    borderRadius: 12,
  },
  backlogChipText: { fontSize: 12.5, fontWeight: '600' },
  backlogPill: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  backlogPillText: { fontSize: 11, fontWeight: '700' },

  dayBody: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },

  skelRow: { height: 64, borderRadius: 16, borderWidth: 1 },

  banner: {
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bannerIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  bannerTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  bannerTitle: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  bannerChip: { paddingHorizontal: 8, paddingVertical: 1, borderRadius: 999, borderWidth: 1, flexShrink: 0 },
  bannerChipText: { fontSize: 10.5, fontWeight: '600' },
  bannerText: { fontSize: 12, lineHeight: 16, marginTop: 2 },

  outsideText: { fontSize: 12, lineHeight: 16 },

  emptyDay: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  emptyTile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  emptyDayTitle: { fontSize: 14, fontWeight: '700' },
  emptyDayText: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },

  sliderTop: {
    paddingHorizontal: 16,
    paddingTop: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sliderBtns: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  iconBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  smallBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtnText: { fontSize: 12.5, fontWeight: '600' },

  stripContent: { paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
  dayChip: {
    width: 58,
    minHeight: 68,
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayChipSkel: { width: 58, height: 68, borderRadius: 12 },
  chipWeek: { fontSize: 11, fontWeight: '600' },
  chipNum: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3, marginVertical: 1 },
  chipSub: { fontSize: 10 },
  chipSubBold: { fontSize: 10, fontWeight: '700' },
  chipOffRow: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' },
  chipDot: { width: 5, height: 5, borderRadius: 3 },
  stripError: { fontSize: 12, paddingHorizontal: 16, paddingBottom: 8 },
  detailWrap: { borderTopWidth: 1 },

  comingSub: { fontSize: 12, marginTop: 2, lineHeight: 16 },
  comingList: { marginTop: 10, gap: 6 },
  comingItem: {
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
  },
  comingIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  comingTitle: { fontSize: 13.5, fontWeight: '600' },
  comingMeta: { fontSize: 12, marginTop: 1 },

  modalBody: { fontSize: 13.5, lineHeight: 19 },
  modalActions: { flexDirection: 'row', gap: 8 },
  primaryBtn: { minHeight: 38, borderRadius: 12, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  modalPrimary: { flex: 1, height: 42 },
  secondaryBtn: {
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 13.5, fontWeight: '600' },
});

export default Dashboard;