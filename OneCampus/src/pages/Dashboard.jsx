import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from 'lucide-react-native';
import { asList, attendanceApi, errMsg, occurrencesApi } from '@/api/endpoints';
import { Link, useNavigate, useOutletContext } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import {
  STATUS_META,
  adviceOf,
  overallOf,
  plural,
  readRow,
  rowsOf,
  shiftCounts,
  statusDelta,
  statusOf,
} from '@/lib/attendance';
import { useRemainingClasses } from '@/lib/useRemainingClasses';
import { Alert, Button, Card, Modal, PageSpinner, ProgressBar } from '@/components/Ui';
import AttendanceClassRow, { AdviceLine, EVENT_KIND, KINDS, MarkButtons } from '@/components/AttendanceClassRow';
import { FadeIn } from '@/components/AuthKit';
import Ring from '@/components/Ring';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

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

const useDay = (setupId, date, enabled = true) => {
  const [day, setDay] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!enabled) return;
    const mine = ++seq.current;
    try {
      const d = await occurrencesApi.today(setupId, date || undefined);
      if (mine !== seq.current) return;
      setDay(d);
      setError('');
    } catch (e) {
      if (mine === seq.current) {
        setError(errMsg(e, "We couldn't load your classes. Check your connection and try again."));
      }
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [setupId, date, enabled]);

  useEffect(() => {
    if (!enabled) return;
    setLoading(true);
    load();
  }, [load, enabled]);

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

  return { day, loading, error, reload: load, patchStatus };
};

const useStrip = (setupId, start) => {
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
      setOcc(asList(res, 'occurrences'));
      setError('');
    } catch (e) {
      if (mine === seq.current) {
        setError(errMsg(e, "We couldn't load the day slider. Try the arrows again."));
      }
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [setupId, start]);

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

const Skeleton = ({ colors }) => (
  <View style={{ gap: 6 }}>
    {[0, 1].map((i) => (
      <Pulse key={i} style={[styles.skelRow, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]} />
    ))}
  </View>
);

const IconBtn = ({ icon: Icon, onPress, disabled, label, colors }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    hitSlop={6}
    accessibilityRole="button"
    accessibilityLabel={label}
    style={({ pressed }) => [
      styles.iconBtn,
      { backgroundColor: pressed ? colors.line : colors.inset, opacity: disabled ? 0.45 : 1 },
    ]}
  >
    <Icon size={16} color={colors.ink} />
  </Pressable>
);

const SmallBtn = ({ children, onPress, colors, tone }) => (
  <Pressable
    onPress={onPress}
    hitSlop={4}
    accessibilityRole="button"
    style={({ pressed }) => [
      styles.smallBtn,
      { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
    ]}
  >
    <Text style={[styles.smallBtnText, { color: tone === 'accent' ? colors.accent : colors.ink }]}>{children}</Text>
  </Pressable>
);

const Banner = ({ b, colors }) => {
  const K = KINDS[b.kind] || KINDS.event;
  const Icon = K.icon;
  const tone = toneFor(colors, K.toneKey);
  return (
    <View style={[styles.banner, { backgroundColor: tone.bg, borderColor: tone.bd }]}>
      <View style={[styles.bannerIcon, { backgroundColor: tone.solid }]}>
        <Icon size={15} color={tone.on} />
      </View>
      <View style={styles.flex1}>
        <View style={styles.bannerTop}>
          <Text style={[styles.bannerTitle, { color: tone.tx }]} numberOfLines={1}>
            {b.title}
          </Text>
          {b.chip ? (
            <View style={[styles.bannerChip, { backgroundColor: colors.surface, borderColor: tone.bd }]}>
              <Text style={[styles.bannerChipText, { color: tone.tx }]} numberOfLines={1}>
                {b.chip}
              </Text>
            </View>
          ) : null}
        </View>
        {b.text ? <Text style={[styles.bannerText, { color: tone.tx }]}>{b.text}</Text> : null}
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
  onMark,
  onOpen,
  onJump,
  colors,
  adviceFor,
  collapsible = false,
  open = true,
  onToggle,
}) => {
  const navigate = useNavigate();
  const { day } = state;
  const waiting = !day && !state.error;
  const shown = ymd(day?.date) || date;
  const future = Boolean(todayStr && shown && shown > todayStr);
  const classes = day?.classes || [];
  const active = classes.filter((c) => c.status !== 'cancelled' && c.status !== 'not_counted');
  const marked = active.filter((c) => c.status !== 'pending').length;
  const critical = adviceFor
    ? active.filter((c) => {
        const a = adviceFor(c);
        return a?.pending && a.toneKey === 'bad';
      }).length
    : 0;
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
            <Text style={[styles.eyebrow, { color: colors.brandFg }]}>Today</Text>
            <Text numberOfLines={1} style={[styles.todayTitle, { color: colors.ink }]}>
              {longDate(shown) || heading}
            </Text>
          </View>
        ) : (
          <View style={styles.titleRow}>
            <Text numberOfLines={1} style={[styles.otherTitle, { color: colors.ink }]}>
              {heading}
            </Text>
            <Text numberOfLines={1} style={[styles.dayDate, { color: colors.muted }]}>
              {longDate(shown)}
            </Text>
          </View>
        )}
      </View>

      {!isToday && day && active.length > 0 ? (
        <View style={[styles.summaryPill, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]}>
          <Text numberOfLines={1} style={[styles.daySummary, { color: colors.body }]}>
            {plural(active.length, 'class')}
            {firstTime ? ` · ${firstTime}` : ''}
            {critical > 0 ? ` · ${critical} critical` : ''}
          </Text>
        </View>
      ) : null}
      {collapsible ? (
        open ? <ChevronUp size={16} color={colors.muted} /> : <ChevronDown size={16} color={colors.muted} />
      ) : null}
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

        {showBody && next && day?.now ? (
          <View style={[styles.nextPill, { backgroundColor: colors.brandBg, borderColor: colors.brandLine }]}>
            <View style={[styles.nextTile, { backgroundColor: colors.accent }]}>
              <CalendarClock size={14} color="#FFFFFF" />
            </View>
            <View style={styles.flex1}>
              <Text style={[styles.nextVal, { color: colors.ink }]} numberOfLines={1}>
                <Text style={[styles.nextLabel, { color: colors.brandFg }]}>NEXT  </Text>
                {next.subject?.name || 'Class'}{' '}
                <Text style={{ color: colors.accent }}>{untilText(day.now, next.plannedStartTime)}</Text>
              </Text>
            </View>
          </View>
        ) : null}

        {showBody && isToday && active.length > 0 ? (
          <View style={styles.progressWrap}>
            <View style={styles.segRow}>
              {active.map((c, idx) => (
                <View key={occIdOf(c) || `seg-${idx}`} style={[styles.seg, { backgroundColor: statusColorOf(colors, c.status) }]} />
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
                    <AttendanceClassRow
                      key={occId || `cls-${idx}`}
                      c={c}
                      future={future}
                      busy={Boolean(occId && busyId === occId)}
                      next={Boolean(nextId && occId && occId === nextId)}
                      onMark={onMark}
                      onOpen={onOpen ? (cls) => onOpen(cls, shown, future) : undefined}
                      colors={colors}
                      advice={adviceFor ? adviceFor(c) : null}
                    />
                  );
                })
              ) : (
                <View style={[styles.emptyDay, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]}>
                  <View style={[styles.emptyTile, { backgroundColor: colors.brandBg }]}>
                    <CalendarClock size={16} color={colors.accent} />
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
                      <Button onPress={() => navigate('/timetable')} style={styles.primaryBtnSm}>
                        Timetable
                      </Button>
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
  const total = info?.total || 0;
  const full = total > 0 && info.active === 0;
  const kind = info?.kind;
  const K = kind ? KINDS[kind] : null;
  const Icon = K?.icon;
  const kTone = K ? toneFor(colors, K.toneKey) : null;

  const chipBg = selected ? colors.accent : full && kTone ? kTone.bg : colors.surface;
  const chipBd = selected ? colors.accent : isToday ? colors.accent : full && kTone ? kTone.bd : colors.line;
  const subColor = selected ? 'rgba(255,255,255,0.9)' : full && kTone ? kTone.tx : colors.muted;

  return (
    <Pressable
      onPress={() => onSelect(date)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${shortDate(date)}${isToday ? ', today' : ''}`}
      style={({ pressed }) => [
        styles.dayChip,
        {
          backgroundColor: pressed && !selected ? colors.inset : chipBg,
          borderColor: chipBd,
          borderWidth: isToday && !selected ? 1.5 : StyleSheet.hairlineWidth,
        },
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.chipWeek,
          { color: selected ? 'rgba(255,255,255,0.85)' : full && kTone ? kTone.tx : colors.muted },
        ]}
      >
        {isToday ? 'Today' : weekdayShort(date)}
      </Text>
      <Text style={[styles.chipNum, { color: selected ? '#FFFFFF' : colors.ink }]}>{dayNumber(date)}</Text>
      {total === 0 ? (
        <Text style={[styles.chipSub, { color: subColor, opacity: 0.75 }]}>-</Text>
      ) : full ? (
        <View style={styles.chipOffRow}>
          {Icon ? <Icon size={10} color={subColor} /> : null}
          <Text numberOfLines={1} style={[styles.chipSubBold, { color: subColor }]}>
            {SHORT[kind] || 'Off'}
          </Text>
        </View>
      ) : (
        <View style={styles.chipOffRow}>
          {info.cancelled > 0 ? (
            <View style={[styles.chipDot, { backgroundColor: kTone?.solid || colors.badSolid }]} />
          ) : null}
          <Text numberOfLines={1} style={[styles.chipSub, { color: subColor }]}>
            {info.active} {info.active === 1 ? 'class' : 'classes'}
          </Text>
        </View>
      )}
    </Pressable>
  );
};

/* -------------------------------- Dashboard -------------------------------- */

const Dashboard = () => {
  const { setup } = useOutletContext();
  const { colors } = useThemeTokens();
  const setupId = setup._id;
  const target = setup.targetPercentage ?? 75;

  const [overall, setOverall] = useState(null);
  const [subjectRows, setSubjectRows] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [markError, setMarkError] = useState('');
  const [pendingOverride, setPendingOverride] = useState(null);
  const [inspect, setInspect] = useState(null);
  const [winStart, setWinStart] = useState(null);
  const [selected, setSelected] = useState(null);
  const [tomorrowOpen, setTomorrowOpen] = useState(false);

  const today = useDay(setupId, null);
  const todayStr = today.day?.isToday && today.day.date ? ymd(today.day.date) : null;
  const tomorrowStr = todayStr ? shift(todayStr, 1) : null;
  const tomorrow = useDay(setupId, tomorrowStr, Boolean(tomorrowStr));
  const detail = useDay(setupId, selected, Boolean(selected));
  const strip = useStrip(setupId, winStart);
  const remaining = useRemainingClasses(setup);

  const loadOverall = useCallback(async () => {
    try {
      const ov = await attendanceApi.overview(setupId);
      setOverall(overallOf(ov));
      setSubjectRows(rowsOf(ov).map(readRow));
    } catch {
      /* keep previous */
    }
  }, [setupId]);

  useEffect(() => {
    loadOverall();
  }, [loadOverall]);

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

  usePullToRefresh(async () => {
    await Promise.all([today.reload(), tomorrow.reload(), detail.reload(), strip.reload(), loadOverall()]);
  });

  const patchCounts = useCallback((c, dAtt, dHeld) => {
    if (!dAtt && !dHeld) return;
    const cid = classKey(c);
    setOverall((o) => shiftCounts(o, dAtt, dHeld));
    setSubjectRows((list) =>
      list.map((r) => {
        const match =
          (cid && rowKey(r) === cid) ||
          (r.code && c.subject?.code && r.code === c.subject.code) ||
          (r.name && c.subject?.name && r.name === c.subject.name);
        return match ? shiftCounts(r, dAtt, dHeld) : r;
      })
    );
  }, []);

  const applyMark = async (c, status, override = false) => {
    const occId = occIdOf(c);
    if (!occId) return;
    const prevStatus = c.status || 'pending';
    const nextStatus = !c.lock && prevStatus === status ? 'pending' : status;
    const { dAtt, dHeld } = statusDelta(prevStatus, nextStatus, c.attendanceUnits || 1);

    setBusyId(occId);
    setMarkError('');
    today.patchStatus(occId, nextStatus);
    tomorrow.patchStatus(occId, nextStatus);
    detail.patchStatus(occId, nextStatus);
    patchCounts(c, dAtt, dHeld);
    setInspect((cur) => (cur && occIdOf(cur.c) === occId ? { ...cur, c: { ...cur.c, status: nextStatus } } : cur));

    try {
      if (nextStatus === 'pending') await occurrencesApi.clear(setupId, occId);
      else await occurrencesApi.mark(setupId, occId, nextStatus, override);
      await Promise.all([today.reload(), tomorrow.reload(), detail.reload(), strip.reload(), loadOverall()]);
    } catch (e) {
      today.patchStatus(occId, prevStatus);
      tomorrow.patchStatus(occId, prevStatus);
      detail.patchStatus(occId, prevStatus);
      patchCounts(c, -dAtt, -dHeld);
      setInspect((cur) => (cur && occIdOf(cur.c) === occId ? { ...cur, c: { ...cur.c, status: prevStatus } } : cur));
      setMarkError(errMsg(e, "We couldn't save your attendance. Please try again."));
    } finally {
      setBusyId(null);
    }
  };

  const mark = (c, status) => {
    if (c.lock === 'official_cancellation' || c.lock === 'outside_range') return;
    if (c.lock === 'cancelled_by_cause') {
      if (status === c.status) return;
      setPendingOverride({ c, status });
      return;
    }
    applyMark(c, status);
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
  const statusBg = overallTone === 'green' ? colors.okBg : overallTone === 'amber' ? colors.warnBg : colors.inset;

  const error = today.error || tomorrow.error || detail.error || markError;

  if (today.loading && !today.day) {
    return <PageSpinner label="Loading dashboard" sub="Fetching today's classes and attendance…" />;
  }

  return (
    <View style={styles.page}>
      <FadeIn>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.ink }]}>Dashboard</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]} numberOfLines={1}>
            {setup.name} · {[setup.branch, setup.section].filter(Boolean).join(' ')}
          </Text>
        </View>
      </FadeIn>

      {error ? <Alert type="error">{error}</Alert> : null}

      <View style={styles.stack}>
        {/* Overall */}
        <FadeIn delay={40}>
          <Card style={styles.overallCard}>
            <View style={styles.overallHdr}>
              <Text style={[styles.sectionLabel, { color: colors.muted }]}>Overall attendance</Text>
              <Link to="/attendance">
                <View style={[styles.detailsPill, { backgroundColor: colors.brandBg }]}>
                  <Text style={[styles.detailsLink, { color: colors.brandFg }]}>Planner</Text>
                  <ArrowRight size={13} color={colors.brandFg} />
                </View>
              </Link>
            </View>
            {overall?.pct != null ? (
              <>
                <View style={styles.ringRow}>
                  <Ring value={overall.pct} target={target} tone={overallTone} size={68}>
                    <Text style={[styles.ringPct, { color: colors.ink }]} numberOfLines={1}>
                      {overall.pct}%
                    </Text>
                  </Ring>
                  <View style={styles.ringInfo}>
                    <View style={[styles.statusPill, { backgroundColor: statusBg }]}>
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
                <View style={{ marginTop: 10 }}>
                  <ProgressBar value={overall.pct} target={target} />
                </View>
              </>
            ) : (
              <Text style={[styles.emptyOverall, { color: colors.muted }]}>
                Mark your classes to see your attendance percentage here.
              </Text>
            )}
          </Card>
        </FadeIn>

        {/* Today */}
        <FadeIn delay={80}>
          <Card style={styles.dayCard}>
            <DayBlock
              variant="today"
              heading="Today"
              date={todayStr}
              state={today}
              todayStr={todayStr}
              busyId={busyId}
              onMark={mark}
              onOpen={(c, d, future) => setInspect({ c, date: d, future })}
              onJump={selectDate}
              colors={colors}
              adviceFor={adviceFor}
            />
          </Card>
        </FadeIn>

        {/* Tomorrow */}
        {tomorrowStr ? (
          <FadeIn delay={120}>
            <Card style={styles.dayCard}>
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
            </Card>
          </FadeIn>
        ) : null}

        {/* Browse */}
        <FadeIn delay={160}>
          <Card style={styles.dayCard}>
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
                    <Pulse key={i} style={[styles.dayChipSkel, { backgroundColor: colors.inset }]} />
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
              <View style={[styles.detailWrap, { borderTopColor: colors.lineSoft }]}>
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
          </Card>
        </FadeIn>

        {/* Coming up */}
        {upcoming.length > 0 ? (
          <FadeIn delay={200}>
            <Card style={styles.overallCard}>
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
                        { backgroundColor: pressed ? colors.inset : kTone.bg, borderColor: kTone.bd },
                      ]}
                    >
                      <View style={[styles.comingIcon, { backgroundColor: kTone.solid }]}>
                        <Icon size={14} color={kTone.on} />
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
            </Card>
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
                <View style={[styles.detailAdviceBox, { backgroundColor: colors.inset }]}>
                  <AdviceLine advice={adv} colors={colors} />
                </View>
              ) : null}
              <View style={[styles.detailCardBox, { backgroundColor: colors.inset }]}>
                {factList.map(([k, v], idx) => (
                  <View
                    key={k}
                    style={[
                      styles.detailFactRow,
                      idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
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
                { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
              ]}
            >
              <Text style={[styles.secondaryText, { color: colors.ink }]}>Keep it cancelled</Text>
            </Pressable>
            <Button onPress={confirmOverride} style={[styles.primaryBtn, { flex: 1 }]}>
              Mark anyway
            </Button>
          </View>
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
    paddingTop: 10,
    paddingBottom: 20,
    gap: 10,
  },
  flex1: { flex: 1, minWidth: 0 },
  noShrink: { flexShrink: 0 },
  header: { gap: 1, paddingTop: 2 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { fontSize: 13 },
  stack: { gap: 10 },

  sectionLabel: { fontSize: 10.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.7 },
  eyebrow: { fontSize: 10.5, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.7 },

  overallCard: { padding: 12, borderRadius: 18 },
  overallHdr: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailsPill: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 26, paddingHorizontal: 10, borderRadius: 999 },
  detailsLink: { fontSize: 12, fontWeight: '700' },
  detailAdviceBox: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  detailCardBox: { borderRadius: 14, paddingHorizontal: 14 },
  detailFactRow: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 10 },
  detailFactKey: { width: 70, fontSize: 12, fontWeight: '600' },
  detailFactVal: { flex: 1, fontSize: 13.5, fontWeight: '500', textTransform: 'capitalize' },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8 },
  ringInfo: { flex: 1, minWidth: 0, gap: 5 },
  ringPct: { fontSize: 15, fontWeight: '800', letterSpacing: -0.3, textAlign: 'center' },
  statusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 22,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 12, fontWeight: '700' },
  overallSub: { fontSize: 12.5, lineHeight: 17 },
  bold: { fontWeight: '800' },
  emptyOverall: { fontSize: 13, marginTop: 8, lineHeight: 18 },

  dayCard: { padding: 0, borderRadius: 18, overflow: 'hidden' },
  dayHdr: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6 },
  dayHdrTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 28 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', columnGap: 8, minWidth: 0 },
  todayTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4, flexShrink: 1 },
  otherTitle: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2, flexShrink: 1 },
  dayDate: { fontSize: 12, marginTop: 1, flexShrink: 1 },
  summaryPill: {
    height: 22,
    paddingHorizontal: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 1,
    maxWidth: '58%',
  },
  daySummary: { fontSize: 11.5, fontWeight: '600' },

  nextPill: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 6,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nextTile: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  nextLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  nextVal: { fontSize: 13, fontWeight: '700' },

  progressWrap: { marginTop: 8, gap: 5 },
  progressMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  progressCount: { flex: 1, minWidth: 0, fontSize: 11.5, fontWeight: '500' },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 0 },
  allDone: { fontSize: 11.5, fontWeight: '700' },
  segRow: { flexDirection: 'row', gap: 3 },
  seg: { flex: 1, height: 4, borderRadius: 999 },

  dayBody: { paddingHorizontal: 12, paddingBottom: 12, gap: 6 },

  skelRow: { height: 58, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },

  banner: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bannerIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  bannerTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  bannerTitle: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  bannerChip: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, flexShrink: 0 },
  bannerChipText: { fontSize: 10.5, fontWeight: '600' },
  bannerText: { fontSize: 12, lineHeight: 16, marginTop: 2 },

  outsideText: { fontSize: 12, lineHeight: 16 },

  emptyDay: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emptyTile: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  emptyDayTitle: { fontSize: 13.5, fontWeight: '700' },
  emptyDayText: { fontSize: 12, marginTop: 1, lineHeight: 16 },

  sliderTop: {
    paddingHorizontal: 12,
    paddingTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sliderBtns: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0 },
  iconBtn: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  smallBtn: {
    minHeight: 32,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtnText: { fontSize: 12.5, fontWeight: '700' },

  stripContent: { paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  dayChip: {
    width: 58,
    minHeight: 68,
    borderRadius: 14,
    paddingVertical: 6,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayChipSkel: { width: 58, height: 68, borderRadius: 14 },
  chipWeek: { fontSize: 11, fontWeight: '600' },
  chipNum: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3, marginVertical: 1 },
  chipSub: { fontSize: 10 },
  chipSubBold: { fontSize: 10, fontWeight: '700' },
  chipOffRow: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' },
  chipDot: { width: 5, height: 5, borderRadius: 3 },
  stripError: { fontSize: 12, paddingHorizontal: 12, paddingBottom: 8 },
  detailWrap: { borderTopWidth: StyleSheet.hairlineWidth },

  comingSub: { fontSize: 12, marginTop: 1, lineHeight: 16 },
  comingList: { marginTop: 8, gap: 5 },
  comingItem: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 6,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
  },
  comingIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  comingTitle: { fontSize: 13, fontWeight: '700' },
  comingMeta: { fontSize: 11.5, marginTop: 1 },

  modalBody: { fontSize: 13.5, lineHeight: 19 },
  modalActions: { flexDirection: 'row', gap: 8 },
  primaryBtn: { height: 44, borderRadius: 12 },
  primaryBtnSm: { height: 34, borderRadius: 10, paddingHorizontal: 12 },
  secondaryBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 14, fontWeight: '600' },
});

export default Dashboard;