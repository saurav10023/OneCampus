import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  Ban,
  CalendarClock,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  Lock,
  PartyPopper,
  Sparkles,
  Sun,
} from 'lucide-react-native';
import { asList, attendanceApi, errMsg, occurrencesApi } from '@/api/endpoints';
import { Link, useNavigate, useOutletContext } from '@/lib/router';
import { STATUS_META, overallOf, plural, statusOf } from '@/lib/attendance';
import { Alert, Badge, Button, Card, Modal, PageHeader, PageSpinner, ProgressBar } from '@/components/Ui';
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

const KINDS = {
  mass_bunk: { label: 'Mass bunk', icon: PartyPopper, toneKey: 'violet' },
  holiday: { label: 'Holiday', icon: Sun, toneKey: 'warn' },
  calendar_event: { label: 'Day off', icon: CalendarOff, toneKey: 'warn' },
  class_cancel: { label: 'Class cancelled', icon: Ban, toneKey: 'bad' },
  exam: { label: 'Exam', icon: GraduationCap, toneKey: 'brand' },
  quiz: { label: 'Quiz', icon: ClipboardList, toneKey: 'info' },
  event: { label: 'Event', icon: Sparkles, toneKey: 'mute' },
};

const EVENT_KIND = { holiday: 'holiday', break: 'holiday', exam: 'exam', quiz: 'quiz', event: 'event' };
const SHORT = { mass_bunk: 'Bunk', calendar_event: 'Off', class_cancel: 'Cancelled' };

const STATUSES = [
  { key: 'present', label: 'Present', colorKey: 'okSolid' },
  { key: 'absent', label: 'Absent', colorKey: 'badSolid' },
  { key: 'excused', label: 'Excused', colorKey: 'infoSolid' },
];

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

  return { day, loading, error, reload: load };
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

const Skeleton = ({ colors }) => (
  <View style={{ gap: 10 }}>
    {[0, 1, 2].map((i) => (
      <View key={i} style={{ height: 72, borderRadius: 12, backgroundColor: colors.lineSoft }} />
    ))}
  </View>
);

const Banner = ({ b, colors }) => {
  const K = KINDS[b.kind] || KINDS.event;
  const Icon = K.icon;
  const tone = toneFor(colors, K.toneKey);
  return (
    <View style={[styles.banner, { backgroundColor: tone.bg, borderColor: tone.bd }]}>
      <View style={[styles.bannerIcon, { backgroundColor: tone.solid }]}>
        <Icon size={18} color={tone.on} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.bannerTop}>
          <Text style={[styles.bannerTitle, { color: tone.tx }]}>{b.title}</Text>
          {b.chip ? (
            <View style={[styles.bannerChip, { backgroundColor: colors.surface, borderColor: tone.bd }]}>
              <Text style={[styles.bannerChipText, { color: tone.tx }]}>{b.chip}</Text>
            </View>
          ) : null}
        </View>
        {b.text ? <Text style={[styles.bannerText, { color: tone.tx }]}>{b.text}</Text> : null}
      </View>
    </View>
  );
};

const ClassRow = ({ c, future, busy, onMark, colors }) => {
  const official = c.lock === 'official_cancellation';
  const outside = c.lock === 'outside_range';
  const byCause = c.lock === 'cancelled_by_cause';
  const locked = official || outside;
  const cancelled = c.status === 'cancelled';
  const causeType = c.cancelledBy?.type;
  const kind = cancelled
    ? KINDS[causeType]
      ? causeType
      : official
      ? 'class_cancel'
      : 'calendar_event'
    : null;
  const K = kind ? KINDS[kind] : null;
  const KIcon = K?.icon;
  const kTone = K ? toneFor(colors, K.toneKey) : null;

  return (
    <View
      style={[
        styles.classRow,
        kTone
          ? { backgroundColor: kTone.bg, borderWidth: 1, borderColor: kTone.bd }
          : { backgroundColor: colors.inset },
      ]}
    >
      <View style={styles.classTop}>
        <View style={styles.timeCol}>
          <Text style={[styles.startTime, { color: cancelled ? colors.muted : colors.ink }]}>
            {c.plannedStartTime}
          </Text>
          <Text style={[styles.endTime, { color: colors.muted }]}>{c.plannedEndTime}</Text>
        </View>
        <View
          style={[
            styles.colorBar,
            { backgroundColor: c.subject?.color || '#6366F1', opacity: cancelled ? 0.4 : 1 },
          ]}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.subjName, { color: cancelled ? colors.muted : colors.ink }]}>
            {c.subject?.name || 'Class'}
          </Text>
          <View style={styles.metaRow}>
            {K && kTone ? (
              <View style={[styles.kindBadge, { backgroundColor: colors.surface, borderColor: kTone.bd }]}>
                {KIcon ? <KIcon size={12} color={kTone.tx} /> : null}
                <Text style={[styles.kindBadgeText, { color: kTone.tx }]}>{K.label}</Text>
                {official ? (
                  <>
                    <Lock size={11} color={kTone.tx} style={{ marginLeft: 2 }} />
                    <Text style={[styles.kindBadgeText, { color: kTone.tx }]}>by your CR</Text>
                  </>
                ) : null}
              </View>
            ) : null}
            {outside ? <Badge tone="neutral">Outside semester</Badge> : null}
            {c.classType ? <Badge>{c.classType}</Badge> : null}
            {c.group ? <Badge tone="brand">{c.group}</Badge> : null}
            {c.attendanceUnits > 1 ? <Badge>{c.attendanceUnits} units</Badge> : null}
            {c.oneOff ? <Badge tone="amber">Extra class</Badge> : null}
          </View>
          {cancelled && c.reason ? (
            <Text style={[styles.cancelReason, { color: colors.muted }]}>{c.reason}</Text>
          ) : null}
        </View>
      </View>

      {!locked ? (
        <View style={styles.markSection}>
          <View style={styles.markGrid}>
            {STATUSES.map((s) => {
              const futureBlocked = s.key === 'present' && future;
              const active = c.status === s.key;
              const activeBg = colors[s.colorKey];
              return (
                <TouchableOpacity
                  key={s.key}
                  disabled={futureBlocked || busy}
                  onPress={() => onMark(c, s.key)}
                  activeOpacity={0.75}
                  style={[
                    styles.markBtn,
                    active
                      ? { backgroundColor: activeBg, borderColor: activeBg }
                      : { backgroundColor: colors.surface, borderColor: colors.line },
                    (futureBlocked || busy) && { opacity: 0.55 },
                  ]}
                >
                  <Text style={[styles.markBtnText, { color: active ? '#FFFFFF' : colors.body }]}>
                    {s.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {future ? (
            <Text style={[styles.markNote, { color: colors.muted }]}>
              This class hasn't happened yet, so it can't be marked Present.
            </Text>
          ) : null}
          {byCause ? (
            <Text style={[styles.markNote, { color: colors.muted }]}>
              This class was cancelled. Marking it will override the cancellation.
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const DayBlock = ({ variant, heading, date, state, todayStr, busyId, onMark, onJump, colors }) => {
  const navigate = useNavigate();
  const { day } = state;
  const waiting = !day && !state.error;
  const shown = ymd(day?.date) || date;
  const future = Boolean(todayStr && shown && shown > todayStr);
  const classes = day?.classes || [];
  const active = classes.filter((c) => c.status !== 'cancelled' && c.status !== 'not_counted');
  const marked = active.filter((c) => c.status !== 'pending').length;
  const allOff = classes.length > 0 && active.length === 0;
  const banners = buildBanners(day);
  const next = variant === 'today' ? day?.nextClass : null;
  const firstTime = active.length ? active.map((c) => c.plannedStartTime).sort()[0] : null;
  const isToday = variant === 'today';

  return (
    <View>
      <View style={styles.dayHdr}>
        <View style={styles.dayHdrTop}>
          <View style={{ flex: 1 }}>
            <Text style={[isToday ? styles.todayTitle : styles.otherTitle, { color: colors.ink }]}>
              {heading}
            </Text>
            <Text style={[styles.dayDate, { color: colors.muted }]}>{longDate(shown)}</Text>
          </View>

          {!isToday && day && active.length > 0 ? (
            <Text style={[styles.daySummary, { color: colors.muted }]}>
              {plural(active.length, 'class')}
              {firstTime ? `, starts ${firstTime}` : ''}
            </Text>
          ) : null}
        </View>

        {next && day?.now ? (
          <View style={[styles.nextPill, { backgroundColor: colors.inset }]}>
            <CalendarClock size={18} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.nextLabel, { color: colors.muted }]}>Next class</Text>
              <Text style={[styles.nextVal, { color: colors.ink }]}>
                {next.subject?.name || 'Class'}{' '}
                <Text style={{ color: colors.accent }}>{untilText(day.now, next.plannedStartTime)}</Text>
              </Text>
            </View>
          </View>
        ) : null}

        {isToday && active.length > 0 ? (
          <View style={styles.progressWrap}>
            <View style={styles.progressMeta}>
              <Text style={[styles.progressCount, { color: colors.muted }]}>
                {marked} of {active.length} marked
              </Text>
              {marked === active.length ? (
                <Text style={[styles.allDone, { color: colors.okFg }]}>All done</Text>
              ) : null}
            </View>
            <View style={[styles.track, { backgroundColor: colors.track }]}>
              <View
                style={[
                  styles.fill,
                  {
                    backgroundColor: colors.accent,
                    width: `${(marked / active.length) * 100}%`,
                  },
                ]}
              />
            </View>
            {marked < active.length ? (
              <Text style={[styles.tapTip, { color: colors.muted }]}>
                Tap Present, Absent or Excused for each class. Tap the same one again to undo.
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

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
              classes.map((c) => (
                <ClassRow
                  key={c.id}
                  c={c}
                  future={future}
                  busy={busyId === c.id}
                  onMark={onMark}
                  colors={colors}
                />
              ))
            ) : (
              <View style={[styles.emptyDay, { backgroundColor: colors.inset }]}>
                <CalendarClock size={22} color={colors.muted} />
                <Text style={[styles.emptyDayTitle, { color: colors.ink }]}>
                  No classes {isToday ? 'today' : variant === 'tomorrow' ? 'tomorrow' : 'on this day'}
                </Text>
                <Text style={[styles.emptyDayText, { color: colors.muted }]}>
                  {day?.nextDay
                    ? `Your next class day is ${shortDate(ymd(day.nextDay.date))} (${plural(day.nextDay.classCount, 'class')}).`
                    : 'Add weekly classes in your timetable to see them here.'}
                </Text>
                <View style={{ marginTop: 10 }}>
                  {day?.nextDay ? (
                    <Button variant="glass" size="sm" onPress={() => onJump(ymd(day.nextDay.date))}>
                      View {shortDate(ymd(day.nextDay.date))}
                    </Button>
                  ) : (
                    <Button size="sm" onPress={() => navigate('/timetable')}>
                      Open timetable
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

  const chipBg = selected
    ? colors.accent
    : full && kTone
    ? kTone.bg
    : colors.surface;
  const chipBd = selected
    ? colors.accent
    : isToday
    ? colors.accent
    : full && kTone
    ? kTone.bd
    : colors.line;

  const subColor = selected ? '#FFFFFF' : full && kTone ? kTone.tx : colors.muted;

  return (
    <TouchableOpacity
      onPress={() => onSelect(date)}
      activeOpacity={0.75}
      style={[
        styles.dayChip,
        {
          backgroundColor: chipBg,
          borderColor: chipBd,
          borderWidth: isToday && !selected ? 2 : 1,
        },
      ]}
    >
      <Text style={[styles.chipWeek, { color: selected ? 'rgba(255,255,255,0.85)' : full && kTone ? kTone.tx : colors.muted }]}>
        {isToday ? 'Today' : weekdayShort(date)}
      </Text>
      <Text style={[styles.chipNum, { color: selected ? '#FFFFFF' : colors.ink }]}>
        {dayNumber(date)}
      </Text>
      {total === 0 ? (
        <Text style={[styles.chipSub, { color: subColor, opacity: 0.75 }]}>No class</Text>
      ) : full ? (
        <View style={styles.chipOffRow}>
          {Icon ? <Icon size={11} color={subColor} /> : null}
          <Text style={[styles.chipSubBold, { color: subColor }]}>
            {SHORT[kind] || 'Off'}
          </Text>
        </View>
      ) : (
        <View style={styles.chipOffRow}>
          {info.cancelled > 0 ? (
            <View style={[styles.chipDot, { backgroundColor: kTone?.solid || colors.badSolid }]} />
          ) : null}
          <Text style={[styles.chipSub, { color: subColor }]}>
            {info.active} {info.active === 1 ? 'class' : 'classes'}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const Dashboard = () => {
  const { setup } = useOutletContext();
  const { colors } = useThemeTokens();
  const setupId = setup._id;
  const target = setup.targetPercentage ?? 75;

  const [overall, setOverall] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [markError, setMarkError] = useState('');
  const [pendingOverride, setPendingOverride] = useState(null);
  const [winStart, setWinStart] = useState(null);
  const [selected, setSelected] = useState(null);
  const overallTimer = useRef(null);

  const today = useDay(setupId, null);
  const todayStr = today.day?.isToday && today.day.date ? ymd(today.day.date) : null;
  const tomorrowStr = todayStr ? shift(todayStr, 1) : null;
  const tomorrow = useDay(setupId, tomorrowStr, Boolean(tomorrowStr));
  const detail = useDay(setupId, selected, Boolean(selected));
  const strip = useStrip(setupId, winStart);

  const loadOverall = useCallback(async () => {
    try {
      setOverall(overallOf(await attendanceApi.overview(setupId)));
    } catch {
      /* keep previous */
    }
  }, [setupId]);

  useEffect(() => {
    loadOverall();
  }, [loadOverall]);

  useEffect(() => () => clearTimeout(overallTimer.current), []);

  useEffect(() => {
    if (todayStr && !winStart) setWinStart(todayStr);
  }, [todayStr, winStart]);

  useEffect(() => {
    if (selected || !todayStr || !tomorrow.day) return;
    const nextDay = tomorrow.day.nextDay?.date ? ymd(tomorrow.day.nextDay.date) : shift(todayStr, 2);
    setSelected(nextDay);
    if (nextDay > shift(todayStr, WINDOW - 1)) setWinStart(shift(nextDay, -2));
  }, [selected, todayStr, tomorrow.day]);

  const refreshOverallSoon = () => {
    clearTimeout(overallTimer.current);
    overallTimer.current = setTimeout(loadOverall, 600);
  };

  const reloadAll = async () => {
    await Promise.all([today.reload(), tomorrow.reload(), detail.reload(), strip.reload()]);
    refreshOverallSoon();
  };

  const applyMark = async (c, status, override = false) => {
    setBusyId(c.id);
    setMarkError('');
    try {
      if (!c.lock && c.status === status) await occurrencesApi.clear(setupId, c.id);
      else await occurrencesApi.mark(setupId, c.id, status, override);
      await reloadAll();
    } catch (e) {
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
  const upcoming = days
    .filter((d) => todayStr && d >= todayStr && strip.info[d]?.cancelled > 0)
    .slice(0, 5);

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

  const error = today.error || tomorrow.error || detail.error || markError;

  if (today.loading && !today.day) return <PageSpinner />;

  return (
    <View style={styles.page}>
      <PageHeader
        title="Dashboard"
        subtitle={`${setup.name} - ${[setup.branch, setup.section].filter(Boolean).join(' ')}`}
      />

      {error ? <Alert type="error" style={{ marginBottom: 12 }}>{error}</Alert> : null}

      <View style={styles.stack}>
        <Card style={styles.overallCard}>
          <View style={styles.overallHdr}>
            <Text style={[styles.overallTitle, { color: colors.ink }]}>Overall attendance</Text>
            <Link to="/attendance">
              <Text style={[styles.detailsLink, { color: colors.accent }]}>Details</Text>
            </Link>
          </View>
          {overall?.pct != null ? (
            <>
              <View style={styles.ringRow}>
                <Ring value={overall.pct} target={target} tone={overallTone} size={92}>
                  <Text style={[styles.ringPct, { color: colors.ink }]}>{overall.pct}%</Text>
                </Ring>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.overallStatus, { color: statusColor }]}>
                    {STATUS_META[overallStatus].label}
                  </Text>
                  <Text style={[styles.overallSub, { color: colors.muted }]}>
                    Attended {overall.attended} of {overall.held} classes
                  </Text>
                  <Text style={[styles.overallSub, { color: colors.muted }]}>
                    Your target is {target}%
                  </Text>
                </View>
              </View>
              <View style={{ marginTop: 14 }}>
                <ProgressBar value={overall.pct} target={target} />
              </View>
            </>
          ) : (
            <Text style={[styles.emptyOverall, { color: colors.muted }]}>
              Mark your classes to see your attendance percentage here.
            </Text>
          )}
        </Card>

        <Card>
          <DayBlock
            variant="today"
            heading="Today"
            date={todayStr}
            state={today}
            todayStr={todayStr}
            busyId={busyId}
            onMark={mark}
            onJump={selectDate}
            colors={colors}
          />
        </Card>

        {tomorrowStr ? (
          <Card>
            <DayBlock
              variant="tomorrow"
              heading="Tomorrow"
              date={tomorrowStr}
              state={tomorrow}
              todayStr={todayStr}
              busyId={busyId}
              onMark={mark}
              onJump={selectDate}
              colors={colors}
            />
          </Card>
        ) : null}

        <Card>
          <View style={styles.sliderTop}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.otherTitle, { color: colors.ink }]}>Browse other days</Text>
              {winStart ? (
                <Text style={[styles.dayDate, { color: colors.muted }]}>
                  {rangeLabel(winStart, shift(winStart, WINDOW - 1))}
                </Text>
              ) : null}
            </View>
            <View style={styles.sliderBtns}>
              {todayStr && winStart !== todayStr ? (
                <Button variant="ghost" size="sm" onPress={() => setWinStart(todayStr)}>
                  Back to today
                </Button>
              ) : null}
              <Button
                variant="glass"
                size="sm"
                disabled={!winStart}
                onPress={() => setWinStart((w) => shift(w, -7))}
              >
                <ChevronLeft size={16} color={colors.ink} />
              </Button>
              <Button
                variant="glass"
                size="sm"
                disabled={!winStart}
                onPress={() => setWinStart((w) => shift(w, 7))}
              >
                <ChevronRight size={16} color={colors.ink} />
              </Button>
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.stripContent}
          >
            {days.length === 0 || (strip.loading && Object.keys(strip.info).length === 0)
              ? Array.from({ length: 7 }, (_, i) => (
                  <View
                    key={i}
                    style={[styles.dayChipSkel, { backgroundColor: colors.lineSoft }]}
                  />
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

          {strip.error ? (
            <Text style={[styles.stripError, { color: colors.warnFg }]}>{strip.error}</Text>
          ) : null}

          {selected ? (
            <View style={[styles.detailWrap, { borderTopColor: colors.lineSoft }]}>
              <DayBlock
                variant="detail"
                heading={
                  selected === todayStr
                    ? 'Today'
                    : selected === tomorrowStr
                    ? 'Tomorrow'
                    : shortDate(selected)
                }
                date={selected}
                state={detail}
                todayStr={todayStr}
                busyId={busyId}
                onMark={mark}
                onJump={selectDate}
                colors={colors}
              />
            </View>
          ) : null}
        </Card>

        {upcoming.length > 0 ? (
          <Card style={styles.overallCard}>
            <Text style={[styles.overallTitle, { color: colors.ink }]}>Coming up</Text>
            <Text style={[styles.comingSub, { color: colors.muted }]}>
              Classes cancelled in the next two weeks. Tap one to view that day.
            </Text>
            <View style={styles.comingList}>
              {upcoming.map((d) => {
                const i = strip.info[d];
                const K = KINDS[i.kind] || KINDS.calendar_event;
                const Icon = K.icon;
                const kTone = toneFor(colors, K.toneKey);
                const full = i.active === 0;
                return (
                  <TouchableOpacity
                    key={d}
                    onPress={() => selectDate(d)}
                    activeOpacity={0.75}
                    style={[
                      styles.comingItem,
                      { backgroundColor: kTone.bg, borderColor: kTone.bd },
                    ]}
                  >
                    <View style={[styles.comingIcon, { backgroundColor: kTone.solid }]}>
                      <Icon size={17} color={kTone.on} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.comingTitle, { color: colors.ink }]} numberOfLines={1}>
                        {K.label}
                      </Text>
                      <Text style={[styles.comingMeta, { color: colors.muted }]}>
                        {shortDate(d)} - {full ? 'all classes off' : `${plural(i.cancelled, 'class')} off`}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Card>
        ) : null}
      </View>

      <Modal
        open={Boolean(pendingOverride)}
        onClose={() => setPendingOverride(null)}
        title="Mark this cancelled class?"
      >
        <View style={{ gap: 16 }}>
          <Text style={[styles.modalBody, { color: colors.body }]}>
            This class was cancelled by one of your calendar events. If you mark it, it will count towards your attendance again.
          </Text>
          <View style={styles.modalActions}>
            <Button variant="glass" onPress={() => setPendingOverride(null)}>
              Keep it cancelled
            </Button>
            <Button onPress={confirmOverride}>Mark anyway</Button>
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
    paddingHorizontal: 14,
    paddingVertical: 20,
  },
  stack: {
    gap: 12,
  },
  overallCard: {
    padding: 16,
  },
  overallHdr: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  overallTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  detailsLink: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  ringRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 12,
  },
  ringPct: {
    fontSize: 18,
    fontWeight: '700',
  },
  overallStatus: {
    fontSize: 15,
    fontWeight: '700',
  },
  overallSub: {
    fontSize: 12.5,
    marginTop: 3,
  },
  emptyOverall: {
    fontSize: 14,
    marginTop: 8,
  },
  dayHdr: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  dayHdrTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  todayTitle: {
    fontSize: 23,
    fontWeight: '700',
  },
  otherTitle: {
    fontSize: 17.5,
    fontWeight: '700',
  },
  dayDate: {
    fontSize: 13,
    marginTop: 2,
  },
  daySummary: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  nextPill: {
    marginTop: 12,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nextLabel: {
    fontSize: 11.5,
  },
  nextVal: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 1,
  },
  progressWrap: {
    marginTop: 14,
  },
  progressMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressCount: {
    fontSize: 12.5,
  },
  allDone: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  track: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  tapTip: {
    fontSize: 12,
    marginTop: 7,
  },
  dayBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },
  banner: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  bannerIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  bannerTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  bannerChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  bannerChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  bannerText: {
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 3,
  },
  classRow: {
    borderRadius: 12,
    padding: 12,
  },
  classTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  timeCol: {
    width: 48,
    alignItems: 'flex-end',
  },
  startTime: {
    fontSize: 14,
    fontWeight: '700',
  },
  endTime: {
    fontSize: 11.5,
    marginTop: 2,
  },
  colorBar: {
    width: 4,
    alignSelf: 'stretch',
    borderRadius: 999,
  },
  subjName: {
    fontSize: 15,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  kindBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  kindBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  cancelReason: {
    fontSize: 12.5,
    marginTop: 6,
  },
  markSection: {
    marginTop: 12,
  },
  markGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  markBtn: {
    flex: 1,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  markNote: {
    fontSize: 12,
    marginTop: 6,
  },
  outsideText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  emptyDay: {
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  emptyDayTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    marginTop: 8,
  },
  emptyDayText: {
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 4,
  },
  sliderTop: {
    paddingHorizontal: 16,
    paddingTop: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  sliderBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stripContent: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
  },
  dayChip: {
    width: 74,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  dayChipSkel: {
    width: 74,
    height: 88,
    borderRadius: 12,
  },
  chipWeek: {
    fontSize: 12,
  },
  chipNum: {
    fontSize: 21,
    fontWeight: '700',
    marginVertical: 2,
  },
  chipSub: {
    fontSize: 11,
  },
  chipSubBold: {
    fontSize: 11,
    fontWeight: '700',
  },
  chipOffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  stripError: {
    fontSize: 12.5,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  detailWrap: {
    borderTopWidth: 1,
  },
  comingSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  comingList: {
    marginTop: 12,
    gap: 8,
  },
  comingItem: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  comingIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  comingTitle: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  comingMeta: {
    fontSize: 12,
    marginTop: 1,
  },
  modalBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  modalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
});

export default Dashboard;
