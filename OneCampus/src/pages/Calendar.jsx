import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  AlertCircle,
  Ban,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  ClipboardList,
  Clock,
  GraduationCap,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react-native';
import { eventsApi, occurrencesApi, errMsg, toDateInput } from '@/api/endpoints';
import { normOcc } from '@/api/home';
import { useOutletContext } from '@/lib/router';
import { Button, Card, Modal } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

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
  absent: { label: 'Absent', icon: XCircleIcon, toneKey: 'bad' },
  excused: { label: 'Excused', icon: ShieldCheck, toneKey: 'info' },
  cancelled: { label: 'Cancelled', icon: Ban, toneKey: 'mute' },
  not_counted: { label: 'Not counted', icon: CircleDashed, toneKey: 'warn' },
  pending: { label: 'Upcoming', icon: Clock, toneKey: 'brand' },
  unmarked: { label: 'Not marked', icon: AlertCircle, toneKey: 'warn' },
};

function XCircleIcon(props) {
  return <Ban {...props} />;
}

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

const Dot = ({ c, onDark }) => {
  const base = DOT[c.status];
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

const Cell = ({ date, inMonth, selected, isToday, classes, events, onPick, colors }) => {
  const ev = events[0];
  const toneMeta = ev ? evTone(ev) : null;
  const evColors = toneMeta ? toneFor(colors, toneMeta.toneKey) : null;
  const EvIcon = toneMeta?.icon;
  const weekend = dowMon(date) >= 5;

  const bg = selected
    ? colors.accent
    : inMonth
    ? evColors
      ? evColors.bg
      : weekend
      ? colors.inset
      : colors.surface
    : colors.inset;

  const bd = selected
    ? colors.accent
    : isToday
    ? colors.accent
    : inMonth
    ? evColors
      ? evColors.bd
      : colors.line
    : 'transparent';

  return (
    <View style={styles.cellCol}>
      <TouchableOpacity
        onPress={() => onPick(date)}
        activeOpacity={0.75}
        style={[
          styles.cell,
          {
            backgroundColor: bg,
            borderColor: bd,
            borderWidth: isToday && !selected ? 2 : 1,
            opacity: inMonth || selected ? 1 : 0.5,
          },
        ]}
      >
        <View style={styles.cellTop}>
          <View
            style={[
              styles.dayCircle,
              isToday
                ? { backgroundColor: selected ? '#FFFFFF' : colors.accent }
                : null,
            ]}
          >
            <Text
              style={[
                styles.dayNum,
                {
                  color: isToday
                    ? selected
                      ? colors.accent
                      : '#FFFFFF'
                    : selected
                    ? '#FFFFFF'
                    : colors.ink,
                },
              ]}
            >
              {Number(date.slice(8))}
            </Text>
          </View>
          {EvIcon ? (
            <EvIcon size={13} color={selected ? '#FFFFFF' : evColors.tx} />
          ) : null}
        </View>

        <View style={styles.dotsRow}>
          {classes.slice(0, 6).map((c) => (
            <Dot key={c.id} c={c} onDark={selected} />
          ))}
          {classes.length > 6 ? (
            <Text style={[styles.moreDots, { color: selected ? '#FFFFFF' : colors.body }]}>
              +{classes.length - 6}
            </Text>
          ) : null}
        </View>

        {ev ? (
          <View
            style={[
              styles.evBar,
              { backgroundColor: selected ? 'rgba(255,255,255,0.85)' : evColors.solid },
            ]}
          />
        ) : null}
      </TouchableOpacity>
    </View>
  );
};

const EventCard = ({ e, colors }) => {
  const t = evTone(e);
  const Icon = t.icon;
  const c = toneFor(colors, t.toneKey);
  return (
    <View
      style={[
        styles.eventCard,
        {
          backgroundColor: c.bg,
          borderColor: c.bd,
          borderStyle: e.draft ? 'dashed' : 'solid',
        },
      ]}
    >
      <View style={[styles.eventEdge, { backgroundColor: c.solid }]} />
      <View style={[styles.eventIconBox, { backgroundColor: colors.surface }]}>
        <Icon size={17} color={c.tx} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.eventTop}>
          <Text style={[styles.eventTitle, { color: c.tx }]}>{e.title}</Text>
          <View style={[styles.eventBadge, { backgroundColor: colors.surface, borderColor: c.bd }]}>
            <Text style={[styles.eventBadgeText, { color: c.tx }]}>
              {t.label}
              {e.draft ? ' (draft)' : ''}
            </Text>
          </View>
        </View>
        <Text style={[styles.eventRange, { color: c.tx }]}>
          {rangeText(e)}
          {e.start !== e.end ? ` · ${lengthText(e)}` : ''}
        </Text>
      </View>
    </View>
  );
};

const ClassRow = ({ c, date, today, colors }) => {
  const st = statusFor(c, date, today);
  const StIcon = st.icon;
  const stTone = toneFor(colors, st.toneKey);
  const cancelled = c.status === 'cancelled';

  return (
    <View
      style={[
        styles.classRow,
        { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
      <View style={[styles.classEdge, { backgroundColor: c.color || colors.accent }]} />
      <View style={styles.classRowInner}>
        <View style={[styles.timeBox, { backgroundColor: colors.inset }]}>
          <Text style={[styles.timeStart, { color: colors.ink }]}>{c.start}</Text>
          <Text style={[styles.timeEnd, { color: colors.body }]}>{c.end}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={[
              styles.className,
              { color: colors.ink },
              cancelled && { textDecorationLine: 'line-through', opacity: 0.6 },
            ]}
          >
            {c.name || c.code}
          </Text>
          <View style={styles.classMeta}>
            {c.type ? (
              <View style={styles.metaItem}>
                <Clock size={12} color={colors.body} />
                <Text style={[styles.metaText, { color: colors.body }]}>{c.type}</Text>
              </View>
            ) : null}
            {c.room ? (
              <View style={styles.metaItem}>
                <MapPin size={12} color={colors.body} />
                <Text style={[styles.metaText, { color: colors.body }]}>{c.room}</Text>
              </View>
            ) : null}
          </View>
          <View
            style={[
              styles.stPill,
              { backgroundColor: stTone.bg, borderColor: stTone.bd },
            ]}
          >
            <StIcon size={13} color={stTone.tx} />
            <Text style={[styles.stPillText, { color: stTone.tx }]}>{st.label}</Text>
          </View>
        </View>
      </View>
    </View>
  );
};

export default function Calendar() {
  const { setup } = useOutletContext();
  const { colors } = useThemeTokens();
  const setupId = setup._id;
  const today = useMemo(() => todayIn(setup.timezone), [setup.timezone]);

  const [cursor, setCursor] = useState(() => ({
    y: Number(today.slice(0, 4)),
    m: Number(today.slice(5, 7)) - 1,
  }));
  const [selected, setSelected] = useState(today);
  const [open, setOpen] = useState(false);
  const [months, setMonths] = useState({});
  const [events, setEvents] = useState([]);
  const [evError, setEvError] = useState(false);
  const asked = useRef(new Set());

  const mk = monthKey(cursor.y, cursor.m);
  const cacheKey = `${setupId}|${mk}`;
  const grid = useMemo(() => gridFor(cursor.y, cursor.m), [cursor]);
  const cur = months[cacheKey];

  const loadMonth = useCallback(
    async (ck, g) => {
      if (asked.current.has(ck)) return;
      asked.current.add(ck);
      setMonths((s) => ({ ...s, [ck]: { status: 'loading', days: s[ck]?.days || {} } }));
      try {
        const res = await occurrencesApi.range(setupId, { from: g[0], to: g[g.length - 1] });
        const days = Object.fromEntries(g.map((d) => [d, []]));
        for (const o of occList(res)) {
          const d = occDate(o);
          if (days[d]) days[d].push({ ...normOcc(o), date: d });
        }
        Object.values(days).forEach((a) => a.sort(byStart));
        setMonths((s) => ({ ...s, [ck]: { status: 'ready', days } }));
      } catch (e) {
        asked.current.delete(ck);
        setMonths((s) => ({
          ...s,
          [ck]: {
            status: 'error',
            days: s[ck]?.days || {},
            message: errMsg(e, 'Could not load this month'),
          },
        }));
      }
    },
    [setupId]
  );

  useEffect(() => {
    loadMonth(cacheKey, grid);
  }, [cacheKey, grid, loadMonth]);

  useEffect(() => {
    let dead = false;
    setEvError(false);
    eventsApi
      .list(setupId)
      .then((l) => {
        if (!dead) setEvents(l.map(normEv).filter((e) => e.start));
      })
      .catch(() => {
        if (!dead) setEvError(true);
      });
    return () => {
      dead = true;
    };
  }, [setupId]);

  const eventsOn = useCallback((d) => events.filter((e) => e.start <= d && e.end >= d), [events]);
  const classesOn = (d) => cur?.days?.[d] || [];

  const select = (d) => {
    setSelected(d);
    const y = Number(d.slice(0, 4));
    const m = Number(d.slice(5, 7)) - 1;
    if (y !== cursor.y || m !== cursor.m) setCursor({ y, m });
  };

  const goMonth = (n) => {
    const next = shiftMonth(cursor.y, cursor.m, n);
    setCursor(next);
    setSelected(
      monthKey(next.y, next.m) === today.slice(0, 7) ? today : `${monthKey(next.y, next.m)}-01`
    );
  };

  const goToday = () => select(today);
  const pick = (d) => {
    select(d);
    setOpen(true);
  };

  const loading = cur?.status === 'loading';
  const failed = cur?.status === 'error';
  const onToday = selected === today && mk === today.slice(0, 7);
  const dayClasses = classesOn(selected);
  const dayEvents = eventsOn(selected);

  const relTitle =
    selected === today
      ? 'Today'
      : selected === addDays(today, 1)
      ? 'Tomorrow'
      : selected === addDays(today, -1)
      ? 'Yesterday'
      : fmtWeekday(selected);
  const hasHoliday = dayEvents.some((e) => e.type === 'holiday');
  const summary = [
    dayClasses.length ? plural(dayClasses.length, 'class', 'classes') : null,
    dayEvents.length ? plural(dayEvents.length, 'event', 'events') : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.page}>
      <Card style={styles.calCard}>
        {loading ? (
          <View style={[styles.topProgress, { backgroundColor: colors.track }]}>
            <View style={[styles.topProgressBar, { backgroundColor: colors.accent }]} />
          </View>
        ) : null}

        <View style={styles.inner}>
          <View style={styles.monthBar}>
            <Text style={[styles.monthTitle, { color: colors.ink }]} numberOfLines={1}>
              {fmtMonthYear(`${mk}-01`)}
            </Text>
            <View style={styles.navBtns}>
              <TouchableOpacity
                onPress={() => goMonth(-1)}
                style={[styles.navIconBtn, { borderColor: colors.lineStrong, backgroundColor: colors.surface }]}
              >
                <ChevronLeft size={18} color={colors.ink} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={goToday}
                disabled={onToday}
                style={[
                  styles.todayBtn,
                  {
                    borderColor: colors.lineStrong,
                    backgroundColor: colors.surface,
                    opacity: onToday ? 0.5 : 1,
                  },
                ]}
              >
                <CalendarDays size={15} color={colors.ink} />
                <Text style={[styles.todayBtnText, { color: colors.ink }]}>Today</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => goMonth(1)}
                style={[styles.navIconBtn, { borderColor: colors.lineStrong, backgroundColor: colors.surface }]}
              >
                <ChevronRight size={18} color={colors.ink} />
              </TouchableOpacity>
            </View>
          </View>

          {failed || evError ? (
            <View
              style={[
                styles.warnBar,
                { backgroundColor: colors.warnBg, borderColor: colors.warnLine },
              ]}
            >
              <Text style={[styles.warnText, { color: colors.warnFg }]}>
                {failed ? cur.message : "Couldn't load holidays and events."}
              </Text>
              {failed ? (
                <TouchableOpacity onPress={() => loadMonth(cacheKey, grid)} style={styles.retryRow}>
                  <RefreshCw size={13} color={colors.warnFg} />
                  <Text style={[styles.retryLink, { color: colors.warnFg }]}>Retry</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          <View style={styles.weekRow}>
            {WEEK.map((w, i) => (
              <View key={w} style={styles.weekCol}>
                <Text style={[styles.weekText, { color: i >= 5 ? colors.muted : colors.body }]}>
                  {w}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.grid}>
            {grid.map((d) => (
              <Cell
                key={d}
                date={d}
                inMonth={d.slice(0, 7) === mk}
                selected={open && d === selected}
                isToday={d === today}
                classes={classesOn(d)}
                events={eventsOn(d)}
                onPick={pick}
                colors={colors}
              />
            ))}
          </View>
        </View>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={relTitle}>
        <View style={{ gap: 12 }}>
          <View style={styles.modalSubRow}>
            <Text style={[styles.modalDateText, { color: colors.body }]}>
              {fmtLong(selected)}
              {summary ? ` · ${summary}` : ''}
            </Text>
            <View style={styles.modalStepBtns}>
              <TouchableOpacity
                onPress={() => select(addDays(selected, -1))}
                style={[styles.stepBtn, { borderColor: colors.lineStrong, backgroundColor: colors.surface }]}
              >
                <ChevronLeft size={16} color={colors.ink} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => select(addDays(selected, 1))}
                style={[styles.stepBtn, { borderColor: colors.lineStrong, backgroundColor: colors.surface }]}
              >
                <ChevronRight size={16} color={colors.ink} />
              </TouchableOpacity>
            </View>
          </View>

          {dayEvents.map((e) => (
            <EventCard key={e.id} e={e} colors={colors} />
          ))}

          {failed && !dayClasses.length ? (
            <View
              style={[
                styles.emptyDialogBox,
                { borderColor: colors.lineStrong, backgroundColor: colors.inset },
              ]}
            >
              <Text style={[styles.emptyDialogTitle, { color: colors.ink }]}>Couldn't load classes</Text>
              <Text style={[styles.emptyDialogSub, { color: colors.body }]}>
                Check your connection and try again.
              </Text>
              <View style={{ marginTop: 12 }}>
                <Button onPress={() => loadMonth(cacheKey, grid)}>
                  <RefreshCw size={14} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Try again</Text>
                </Button>
              </View>
            </View>
          ) : loading && !dayClasses.length ? (
            <View style={{ gap: 8 }}>
              {[0, 1].map((i) => (
                <View key={i} style={[styles.skelRow, { backgroundColor: colors.lineSoft }]} />
              ))}
            </View>
          ) : dayClasses.length ? (
            <View style={{ gap: 8 }}>
              {dayClasses.map((c) => (
                <ClassRow key={c.id} c={c} date={selected} today={today} colors={colors} />
              ))}
            </View>
          ) : dayEvents.length ? null : (
            <View
              style={[
                styles.emptyDialogBox,
                { borderColor: colors.lineStrong, backgroundColor: colors.inset },
              ]}
            >
              <View style={[styles.emptyDialogIcon, { backgroundColor: colors.brandBg }]}>
                {hasHoliday ? (
                  <Sun size={20} color={colors.accent} />
                ) : (
                  <Sparkles size={20} color={colors.accent} />
                )}
              </View>
              <Text style={[styles.emptyDialogTitle, { color: colors.ink }]}>No classes</Text>
              <Text style={[styles.emptyDialogSub, { color: colors.body }]}>
                Nothing scheduled this day.
              </Text>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: 10,
    paddingVertical: 14,
  },
  calCard: {
    padding: 0,
    overflow: 'hidden',
  },
  topProgress: {
    height: 3,
    width: '100%',
  },
  topProgressBar: {
    height: '100%',
    width: '40%',
  },
  inner: {
    padding: 12,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  monthTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
  },
  navBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  navIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayBtn: {
    height: 38,
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  todayBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  warnBar: {
    marginTop: 10,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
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
  weekRow: {
    flexDirection: 'row',
    marginTop: 12,
    marginBottom: 4,
  },
  weekCol: {
    width: '14.285%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  weekText: {
    fontSize: 12,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cellCol: {
    width: '14.285%',
    padding: 2,
  },
  cell: {
    minHeight: 64,
    borderRadius: 10,
    padding: 4,
    justifyContent: 'space-between',
  },
  cellTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  dayCircle: {
    minWidth: 22,
    height: 22,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  dayNum: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  dotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 3,
    marginTop: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  moreDots: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  evBar: {
    height: 4,
    borderRadius: 999,
    marginTop: 4,
  },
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
  eventCard: {
    position: 'relative',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    overflow: 'hidden',
  },
  eventEdge: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
  },
  eventIconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  eventTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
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
  eventRange: {
    fontSize: 12.5,
    marginTop: 3,
  },
  classRow: {
    position: 'relative',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  classEdge: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
  },
  classRowInner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 11,
    paddingLeft: 16,
    paddingRight: 12,
  },
  timeBox: {
    width: 52,
    borderRadius: 8,
    paddingVertical: 5,
    alignItems: 'center',
  },
  timeStart: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  timeEnd: {
    fontSize: 11.5,
    marginTop: 1,
  },
  className: {
    fontSize: 15,
    fontWeight: '700',
  },
  classMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 12.5,
    textTransform: 'capitalize',
  },
  stPill: {
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  stPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyDialogBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingVertical: 22,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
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
  skelRow: {
    height: 70,
    borderRadius: 12,
  },
});
