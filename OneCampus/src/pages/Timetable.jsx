import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  Grid3x3,
  ChevronLeft,
  ChevronRight,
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
import { addDays, dayLabel } from '@/lib/dates';
import { dayNum } from '@/lib/dateui';
import { Alert, Badge, Button, Card, EmptyState, Modal, PageHeader, PageSpinner } from '@/components/Ui';
import { FadeIn, Skeleton, Tabs } from '@/components/Ux';
import RulesPanel from './timetable/RulesPanel';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

/* Weekly classes is first and is the default landing view */
const VIEWS = [
  { key: 'rules', label: 'Weekly classes', icon: Grid3x3 },
  { key: 'week', label: 'Week', icon: LayoutGrid },
  { key: 'day', label: 'Day', icon: ListTodo },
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
const weekdayShort = (iso) => {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? '' : SHORT_DAYS[d.getUTCDay()];
};
const toMin = (t) => {
  const [h, m] = String(t || '0:0').split(':').map(Number);
  return h * 60 + (m || 0);
};
const nowMin = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const duration = (a, b) => {
  const m = toMin(b) - toMin(a);
  if (m <= 0) return '';
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`;
};
const sortClasses = (list = []) =>
  [...list].sort((a, b) => toMin(a.plannedStartTime) - toMin(b.plannedStartTime));
const colorOf = (c) => c.subject?.color || '#6366F1';
const countText = (n) => `${n} class${n === 1 ? '' : 'es'}`;
const isCancelled = (c) => c.status === 'cancelled' || c.lock === 'official_cancellation';

/* "now" / "next" tags for a day's sorted class list (only meaningful for today) */
const tagClasses = (list, isToday) => {
  const out = {};
  if (!isToday) return out;
  const n = nowMin();
  const live = list.find((c) => toMin(c.plannedStartTime) <= n && n < toMin(c.plannedEndTime));
  if (live) out[live.id] = 'now';
  const next = list.find((c) => toMin(c.plannedStartTime) > n);
  if (next) out[next.id] = 'next';
  return out;
};

/* ───────── Day selector strip (Day view) ───────── */
const DayStrip = ({ days, selected, onSelect, colors }) => (
  <View style={styles.stripGrid}>
    {days.map((d) => {
      const on = d.date === selected;
      const dots = (d.classes || []).slice(0, 4);
      return (
        <TouchableOpacity
          key={d.date}
          onPress={() => onSelect(d.date)}
          activeOpacity={0.75}
          style={[
            styles.stripBtn,
            on
              ? { backgroundColor: colors.accent, borderColor: colors.accent }
              : {
                  backgroundColor: colors.surface,
                  borderColor: d.isToday ? colors.accent : colors.line,
                  borderWidth: d.isToday ? 2 : 1,
                },
          ]}
        >
          <Text style={[styles.stripWeek, { color: on ? 'rgba(255,255,255,0.85)' : colors.muted }]}>
            {weekdayShort(d.date)}
          </Text>
          <Text style={[styles.stripNum, { color: on ? '#FFFFFF' : colors.ink }]}>
            {dayNum(d.date)}
          </Text>
          <View style={styles.stripDots}>
            {dots.length === 0 ? (
              <View
                style={[
                  styles.emptyDot,
                  { backgroundColor: on ? 'rgba(255,255,255,0.4)' : colors.lineStrong },
                ]}
              />
            ) : (
              dots.map((c, i) => (
                <View
                  key={i}
                  style={[styles.classDot, { backgroundColor: on ? '#FFFFFF' : colorOf(c) }]}
                />
              ))
            )}
          </View>
        </TouchableOpacity>
      );
    })}
  </View>
);

/* ───────── Day view: compact class card ───────── */
const ClassRow = ({ c, tag, colors }) => {
  const st = statusOf(c.status);
  const stTone = toneFor(colors, st.tone);
  const lock = LOCKS[c.lock];
  const cancelled = isCancelled(c);
  const nowTone = tag === 'now' ? toneFor(colors, 'brand') : null;
  const dur = duration(c.plannedStartTime, c.plannedEndTime);
  const hasBadges = c.classType || c.group || c.oneOff || c.attendanceUnits > 1 || lock;

  return (
    <Card
      style={[
        styles.rowCard,
        nowTone ? { borderColor: nowTone.solid, backgroundColor: nowTone.bg } : null,
        cancelled ? { opacity: 0.7 } : null,
      ]}
    >
      <View style={[styles.rowBar, { backgroundColor: colorOf(c) }]} />
      <View style={styles.rowContent}>
        <View style={styles.rowTitleRow}>
          <Text
            numberOfLines={1}
            style={[
              styles.rowName,
              { color: colors.ink },
              cancelled && { textDecorationLine: 'line-through' },
            ]}
          >
            {c.subject?.name || 'Class'}
          </Text>
          {tag === 'now' ? <Badge tone="brand">Now</Badge> : null}
          {tag === 'next' ? <Badge tone="green">Next</Badge> : null}
          <View style={[styles.statusPill, { backgroundColor: stTone.bg }]}>
            <View style={[styles.statusDot, { backgroundColor: stTone.solid }]} />
            <Text style={[styles.statusLabel, { color: stTone.tx }]}>{st.label}</Text>
          </View>
        </View>

        <View style={styles.rowMeta}>
          <Text style={[styles.metaStrong, { color: colors.ink }]}>
            {c.plannedStartTime}–{c.plannedEndTime}
          </Text>
          {dur ? <Text style={[styles.metaTxt, { color: colors.muted }]}>{dur}</Text> : null}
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

        {hasBadges ? (
          <View style={styles.rowBadges}>
            {c.classType ? <Badge>{c.classType}</Badge> : null}
            {c.group ? <Badge tone="brand">{c.group}</Badge> : null}
            {c.oneOff ? <Badge tone="amber">Extra class</Badge> : null}
            {c.attendanceUnits > 1 ? <Badge>{c.attendanceUnits} units</Badge> : null}
            {lock ? (
              <Badge tone="red">
                <Lock size={11} color={colors.badFg} style={{ marginRight: 4 }} />
                {lock}
              </Badge>
            ) : null}
          </View>
        ) : null}
      </View>
    </Card>
  );
};

/* ───────── Week view: one dense line per class ───────── */
const WeekItem = ({ c, tag, colors }) => {
  const st = statusOf(c.status);
  const stTone = toneFor(colors, st.tone);
  const cancelled = isCancelled(c);
  const nowTone = tag ? toneFor(colors, tag === 'now' ? 'brand' : 'ok') : null;
  const meta = [c.room, c.group, c.oneOff ? 'Extra' : null].filter(Boolean).join(' · ');

  return (
    <View
      style={[
        styles.weekItem,
        nowTone ? { backgroundColor: nowTone.bg } : null,
        cancelled && { opacity: 0.55 },
      ]}
    >
      <View style={styles.weekTimeCol}>
        <Text style={[styles.weekStart, { color: colors.ink }]}>{c.plannedStartTime}</Text>
        <Text style={[styles.weekEnd, { color: colors.muted }]}>{c.plannedEndTime}</Text>
      </View>
      <View style={[styles.weekBar, { backgroundColor: colorOf(c) }]} />
      <View style={styles.weekBody}>
        <Text
          numberOfLines={1}
          style={[
            styles.weekSubj,
            { color: colors.ink },
            cancelled && { textDecorationLine: 'line-through' },
          ]}
        >
          {c.subject?.name || 'Class'}
        </Text>
        {meta ? (
          <Text numberOfLines={1} style={[styles.weekMeta, { color: colors.muted }]}>
            {meta}
          </Text>
        ) : null}
      </View>
      {tag ? (
        <Text style={[styles.weekTag, { color: nowTone.tx }]}>{tag === 'now' ? 'NOW' : 'NEXT'}</Text>
      ) : null}
      {c.lock ? <Lock size={11} color={colors.muted} /> : null}
      <View style={[styles.legendDot, { backgroundColor: stTone.solid }]} />
    </View>
  );
};

/* ───────── Shared bits for the weekly schedule ───────── */
const tint = (color, alpha) => (/^#[0-9a-f]{6}$/i.test(color) ? `${color}${alpha}` : 'transparent');
const shortName = (c) => {
  if (c.subject?.code) return c.subject.code;
  const name = c.subject?.name || 'Class';
  const words = name.split(/\s+/).filter((w) => !/^(and|of|the|&)$/i.test(w));
  return words.length > 1 ? words.map((w) => w[0]).join('').toUpperCase() : name;
};
const subjectKey = (c) => c.subject?.name || 'Class';

/* Time slots down the side, weekdays across the top: the whole week on one screen */
const WeeklyGrid = ({ days, onPick, colors }) => {
  const [focus, setFocus] = useState(null); // subject highlighted from the key
  const slots = [...new Set(days.flatMap((d) => d.classes.map((c) => c.plannedStartTime)))].sort((a, b) => toMin(a) - toMin(b));
  const subjects = {};
  days.forEach((d) =>
    d.classes.forEach((c) => {
      const k = subjectKey(c);
      subjects[k] = subjects[k] || { color: colorOf(c), count: 0 };
      subjects[k].count += 1;
    })
  );
  const total = Object.values(subjects).reduce((n, x) => n + x.count, 0);

  return (
    <Card style={styles.gridCard}>
      <View style={styles.gridTitleRow}>
        <Text style={[styles.dayTitle, { color: colors.ink }]}>Your week</Text>
        <Text style={[styles.dayCount, { color: colors.muted }]}>
          {countText(total)} · {Object.keys(subjects).length} subject{Object.keys(subjects).length === 1 ? '' : 's'}
        </Text>
      </View>

      <View style={styles.gridRow}>
        <View style={styles.gridTime} />
        {days.map((d) => (
          <View key={d.date} style={[styles.gridHead, d.isToday && { backgroundColor: colors.accent }]}>
            <Text style={[styles.gridHeadText, { color: d.isToday ? '#FFFFFF' : colors.muted }]}>{weekdayShort(d.date)}</Text>
          </View>
        ))}
      </View>

      {slots.map((slot) => (
        <View key={slot} style={[styles.gridRow, styles.gridSlot, { borderTopColor: colors.line }]}>
          <View style={styles.gridTime}>
            <Text style={[styles.gridTimeText, { color: colors.body }]}>{slot}</Text>
          </View>
          {days.map((d) => (
            <View key={d.date} style={styles.gridCol}>
              {d.classes
                .filter((c) => c.plannedStartTime === slot)
                .map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    onPress={() => onPick(c, d)}
                    accessibilityRole="button"
                    accessibilityLabel={`${subjectKey(c)}, ${weekdayShort(d.date)} ${c.plannedStartTime} to ${c.plannedEndTime}`}
                    style={[
                      styles.gridCell,
                      { backgroundColor: tint(colorOf(c), '1F'), borderTopColor: colorOf(c), opacity: focus && focus !== subjectKey(c) ? 0.25 : 1 },
                    ]}
                  >
                    <Text numberOfLines={1} style={[styles.gridName, { color: colors.ink }]}>{shortName(c)}</Text>
                    {c.room ? <Text numberOfLines={1} style={[styles.gridMeta, { color: colors.body }]}>{c.room}</Text> : null}
                    <Text numberOfLines={1} style={[styles.gridMeta, { color: colors.muted }]}>{duration(c.plannedStartTime, c.plannedEndTime)}</Text>
                  </TouchableOpacity>
                ))}
            </View>
          ))}
        </View>
      ))}

      <View style={styles.keyRow}>
        {Object.entries(subjects).map(([name, x]) => (
          <TouchableOpacity
            key={name}
            onPress={() => setFocus(focus === name ? null : name)}
            accessibilityRole="button"
            accessibilityState={{ selected: focus === name }}
            style={[styles.keyChip, { borderColor: focus === name ? x.color : colors.line }]}
          >
            <View style={[styles.legendDot, { backgroundColor: x.color }]} />
            <Text style={[styles.legendText, { color: colors.body }]}>{name} · {x.count}/wk</Text>
          </TouchableOpacity>
        ))}
      </View>
    </Card>
  );
};

/* Opens when a class is tapped anywhere on the page */
const ClassSheet = ({ pick, weekly, onClose, onOpenDay, onManage, colors }) => {
  if (!pick) return null;
  const { c, day } = pick;
  const st = statusOf(c.status);
  const stTone = toneFor(colors, st.tone);
  const facts = [
    ['Time', `${c.plannedStartTime}–${c.plannedEndTime} (${duration(c.plannedStartTime, c.plannedEndTime)})`],
    ['Day', weekly ? `Every ${new Date(`${day.date.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })}` : dayLabel(day.date, true)],
    ['Room', c.room],
    ['Professor', c.professor],
    ['Type', [c.classType, c.group].filter(Boolean).join(' · ')],
    ['Note', LOCKS[c.lock]],
  ].filter(([, v]) => v);

  const action = (Icon, label, sub, onPress) => (
    <TouchableOpacity onPress={onPress} accessibilityRole="button" style={[styles.action, { borderColor: colors.line, backgroundColor: colors.surface }]}>
      <View style={[styles.actionIcon, { backgroundColor: colors.inset }]}>
        <Icon size={17} color={colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.freeTitle, { color: colors.ink }]}>{label}</Text>
        <Text style={[styles.freeSub, { color: colors.muted }]}>{sub}</Text>
      </View>
      <ChevronRight size={16} color={colors.muted} />
    </TouchableOpacity>
  );

  return (
    <Modal open onClose={onClose} title={subjectKey(c)}>
      <View style={{ gap: 10 }}>
        <View style={[styles.factBox, { backgroundColor: colors.inset, borderLeftColor: colorOf(c) }]}>
          {facts.map(([k, v]) => (
            <View key={k} style={styles.factRow}>
              <Text style={[styles.factKey, { color: colors.muted }]}>{k}</Text>
              <Text style={[styles.factVal, { color: colors.ink }]}>{v}</Text>
            </View>
          ))}
          {!weekly ? (
            <View style={styles.factRow}>
              <Text style={[styles.factKey, { color: colors.muted }]}>Status</Text>
              <Text style={[styles.factVal, { color: stTone.tx }]}>{st.label}</Text>
            </View>
          ) : null}
        </View>
        {action(ListTodo, 'Open this day', `All classes on ${dayLabel(day.date)}`, () => onOpenDay(day.date))}
        {action(Settings2, 'Edit or remove', 'Opens your class list', onManage)}
      </View>
    </Modal>
  );
};

const Timetable = () => {
  const { setup } = useOutletContext();
  const { colors } = useThemeTokens();
  const [params, setParams] = useSearchParams();

  const wanted = params.get('view');
  const view = VIEWS.some((v) => v.key === wanted) ? wanted : DEFAULT_VIEW;
  const setView = (key) => setParams({ view: key }, { replace: true });

  const [date, setDate] = useState(null);
  const [week, setWeek] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pendingDay = useRef(null);
  const [base, setBase] = useState(null); // current week, drives the weekly grid
  const [baseError, setBaseError] = useState('');
  const [version, setVersion] = useState(0); // bumps after classes change
  const [manage, setManage] = useState(false);
  const [sheet, setSheet] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      setWeek(await occurrencesApi.week(setup._id, date));
    } catch (e) {
      setError(errMsg(e, 'Could not load the week'));
    } finally {
      setLoading(false);
    }
  }, [setup._id, date]);

  useEffect(() => {
    if (view !== 'rules') load();
  }, [load, view, version]);

  const loadBase = useCallback(async () => {
    setBaseError('');
    try {
      setBase(await occurrencesApi.week(setup._id, null));
    } catch (e) {
      setBaseError(errMsg(e, 'Could not load your weekly schedule'));
    }
  }, [setup._id]);

  useEffect(() => {
    if (view === 'rules') loadBase();
  }, [loadBase, view, version]);

  usePullToRefresh(() => (view === 'rules' ? loadBase() : load()));

  // Recurring classes only: extra one-off classes are not part of the weekly pattern.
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
    if (pendingDay.current && dates.includes(pendingDay.current)) {
      setSelected(pendingDay.current);
      pendingDay.current = null;
      return;
    }
    setSelected((prev) =>
      prev && dates.includes(prev)
        ? prev
        : week.days.find((d) => d.isToday)?.date ||
          week.days.find((d) => d.count > 0)?.date ||
          dates[0]
    );
  }, [week]);

  const goWeek = (delta) => week && setDate(addDays(week.weekStart, delta * 7));

  const goDay = (delta) => {
    if (!selected || !week) return;
    const next = addDays(selected, delta);
    if (week.days.some((d) => d.date === next)) setSelected(next);
    else {
      pendingDay.current = next;
      setDate(next);
    }
  };

  const openDay = (iso) => {
    setSelected(iso);
    setView('day');
  };

  const stats = useMemo(() => {
    const all = (week?.days || []).flatMap((d) => d.classes || []);
    const count = (s) => all.filter((c) => c.status === s).length;
    const cancelled = count('cancelled');
    const present = count('present');
    const absent = count('absent');
    const excused = count('excused');
    const actionable = all.length - cancelled;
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
  const tags = useMemo(() => tagClasses(dayClasses, day?.isToday), [day, dayClasses]);

  const weekEmpty = week && week.days.every((d) => !d.classes?.length);

  const summary = [
    { label: 'classes', value: stats.total, color: colors.ink },
    { label: 'present', value: stats.present, color: colors.okFg },
    { label: 'absent', value: stats.absent, color: colors.badFg },
    { label: 'to mark', value: stats.toMark, color: colors.warnFg },
  ];

  return (
    <View style={styles.page}>
      <PageHeader title="Timetable" />

      <Tabs style={{ marginBottom: 8 }} value={view} onChange={setView} items={VIEWS} />

      {view === 'rules' ? (
        <FadeIn style={{ gap: 10 }}>
          {baseError ? <Alert type="error">{baseError}</Alert> : null}
          {!base && !baseError ? (
            <PageSpinner compact label="Loading weekly schedule" sub="Preparing your timetable grid…">
              <Skeleton height={200} />
            </PageSpinner>
          ) : null}
          {weekly.length ? <WeeklyGrid days={weekly} colors={colors} onPick={(c, day) => setSheet({ c, day, weekly: true })} /> : null}

          {weekly.length ? (
            <TouchableOpacity
              onPress={() => setManage((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: manage }}
              style={[styles.action, { borderColor: manage ? colors.accent : colors.line, backgroundColor: colors.surface }]}
            >
              <View style={[styles.actionIcon, { backgroundColor: colors.inset }]}>
                <Settings2 size={17} color={colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.freeTitle, { color: colors.ink }]}>Manage classes</Text>
                <Text style={[styles.freeSub, { color: colors.muted }]}>Add, edit or remove weekly classes</Text>
              </View>
              <ChevronDown size={18} color={colors.muted} style={{ transform: [{ rotate: manage ? '180deg' : '0deg' }] }} />
            </TouchableOpacity>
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
        <View style={{ gap: 8 }}>
          {/* One-row toolbar: prev · range · next · Today */}
          <View style={styles.toolbar}>
            <Button variant="glass" size="sm" onPress={() => goWeek(-1)} disabled={!week}>
              <ChevronLeft size={16} color={colors.ink} />
            </Button>
            <Text numberOfLines={1} style={[styles.weekRange, { color: colors.ink }]}>
              {week ? `${dayLabel(week.weekStart)} – ${dayLabel(week.weekEnd)}` : 'Loading…'}
            </Text>
            <Button variant="glass" size="sm" onPress={() => goWeek(1)} disabled={!week}>
              <ChevronRight size={16} color={colors.ink} />
            </Button>
            <Button variant="ghost" size="sm" onPress={() => setDate(null)}>
              <CalendarDays size={15} color={colors.ink} />
              <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>Today</Text>
            </Button>
          </View>

          {error ? <Alert type="error">{error}</Alert> : null}

          {loading && !week ? (
            <PageSpinner compact label="Loading timetable" sub="Organizing this week's classes…">
              <View style={{ gap: 8 }}>
                <Skeleton height={48} />
                <Skeleton height={74} />
                <Skeleton height={74} />
              </View>
            </PageSpinner>
          ) : !week ? null : weekEmpty ? (
            <EmptyState
              icon={CalendarPlus}
              title="No classes this week"
              text="Either it is a break, or you have not added your weekly classes yet. Add them once and every week is filled in for you."
              action={
                <Button onPress={() => setView('rules')}>
                  <Settings2 size={15} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Set up weekly classes</Text>
                </Button>
              }
            />
          ) : (
            <>
              {/* Slim summary: 4 inline stats + progress */}
              <Card style={styles.summaryCard}>
                <View style={styles.summaryRow}>
                  {summary.map((s) => (
                    <View key={s.label} style={styles.summaryItem}>
                      <Text style={[styles.summaryVal, { color: s.color }]}>{s.value}</Text>
                      <Text style={[styles.summaryLbl, { color: colors.muted }]}>{s.label}</Text>
                    </View>
                  ))}
                  <Text style={[styles.pctText, { color: colors.muted }]}>{stats.pct}%</Text>
                </View>
                <View style={[styles.track, { backgroundColor: colors.track }]}>
                  <View
                    style={[styles.fill, { backgroundColor: colors.accent, width: `${stats.pct}%` }]}
                  />
                </View>
              </Card>

              {/* ───── DAY VIEW ───── */}
              {view === 'day' ? (
                <FadeIn style={{ gap: 8 }}>
                  <DayStrip
                    days={week.days}
                    selected={selected}
                    onSelect={setSelected}
                    colors={colors}
                  />

                  {day ? (
                    <View style={{ gap: 8 }}>
                      <View style={styles.dayHdr}>
                        <View style={styles.dayTitleRow}>
                          <Text style={[styles.dayTitle, { color: colors.ink }]}>
                            {dayLabel(day.date, true)}
                          </Text>
                          {day.isToday ? <Badge tone="brand">Today</Badge> : null}
                          <Text style={[styles.dayCount, { color: colors.muted }]}>
                            {dayClasses.length ? countText(dayClasses.length) : 'Nothing scheduled'}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <Button variant="glass" size="sm" onPress={() => goDay(-1)}>
                            <ChevronLeft size={16} color={colors.ink} />
                          </Button>
                          <Button variant="glass" size="sm" onPress={() => goDay(1)}>
                            <ChevronRight size={16} color={colors.ink} />
                          </Button>
                        </View>
                      </View>

                      {dayClasses.length === 0 ? (
                        <Card style={styles.freeCard}>
                          <CalendarDays size={20} color={colors.accent} />
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.freeTitle, { color: colors.ink }]}>A free day</Text>
                            <Text style={[styles.freeSub, { color: colors.muted }]}>
                              Use the arrows or the strip above to check another day.
                            </Text>
                          </View>
                        </Card>
                      ) : (
                        <View style={{ gap: 6 }}>
                          {dayClasses.map((c, i) => (
                            <FadeIn key={c.id} delay={Math.min(i, 6) * 30}>
                              <TouchableOpacity activeOpacity={0.8} onPress={() => setSheet({ c, day })}>
                                <ClassRow c={c} tag={tags[c.id]} colors={colors} />
                              </TouchableOpacity>
                            </FadeIn>
                          ))}
                        </View>
                      )}
                    </View>
                  ) : null}
                </FadeIn>
              ) : null}

              {/* ───── WEEK VIEW: date rail + stacked single-line classes ───── */}
              {view === 'week' ? (
                <FadeIn style={{ gap: 6 }}>
                  {week.days.map((d, i) => {
                    const list = sortClasses(d.classes);
                    const dTags = tagClasses(list, d.isToday);
                    const today = !!d.isToday;
                    const free = list.length === 0;
                    return (
                      <FadeIn key={d.date} delay={i * 25}>
                        <Card
                          style={[
                            styles.weekDayCard,
                            today ? { borderColor: colors.accent, borderWidth: 2 } : null,
                            free ? { opacity: 0.75 } : null,
                          ]}
                        >
                          <TouchableOpacity
                            onPress={() => openDay(d.date)}
                            activeOpacity={0.75}
                            style={[
                              styles.dateRail,
                              { backgroundColor: today ? colors.accent : colors.inset },
                            ]}
                          >
                            <Text
                              style={[
                                styles.railWeek,
                                { color: today ? 'rgba(255,255,255,0.85)' : colors.muted },
                              ]}
                            >
                              {weekdayShort(d.date)}
                            </Text>
                            <Text style={[styles.railNum, { color: today ? '#FFFFFF' : colors.ink }]}>
                              {dayNum(d.date)}
                            </Text>
                          </TouchableOpacity>

                          <View style={styles.weekDayList}>
                            {free ? (
                              <Text style={[styles.weekEmptyDay, { color: colors.muted }]}>
                                Free day
                              </Text>
                            ) : (
                              list.map((c) => (
                                <TouchableOpacity key={c.id} activeOpacity={0.7} onPress={() => setSheet({ c, day: d })}>
                                  <WeekItem c={c} tag={dTags[c.id]} colors={colors} />
                                </TouchableOpacity>
                              ))
                            )}
                          </View>
                        </Card>
                      </FadeIn>
                    );
                  })}

                  <View style={styles.legendRow}>
                    {['present', 'absent', 'excused', 'cancelled', 'pending'].map((k) => {
                      const t = toneFor(colors, STATUS[k].tone);
                      return (
                        <View key={k} style={styles.legendItem}>
                          <View style={[styles.legendDot, { backgroundColor: t.solid }]} />
                          <Text style={[styles.legendText, { color: colors.muted }]}>
                            {STATUS[k].label}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </FadeIn>
              ) : null}
            </>
          )}
        </View>
      )}

      <ClassSheet
        pick={sheet}
        weekly={sheet?.weekly}
        colors={colors}
        onClose={() => setSheet(null)}
        onOpenDay={(iso) => {
          setSheet(null);
          if (!week?.days?.some((d) => d.date === iso)) {
            pendingDay.current = iso;
            setDate(iso);
          }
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
  page: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: 10,
    paddingVertical: 12,
  },

  /* toolbar */
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  weekRange: { flex: 1, fontSize: 13.5, fontWeight: '600', textAlign: 'center' },

  /* summary */
  summaryCard: { paddingVertical: 8, paddingHorizontal: 12, gap: 7 },
  summaryRow: { flexDirection: 'row', alignItems: 'baseline', gap: 14 },
  summaryItem: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  summaryVal: { fontSize: 17, fontWeight: '700' },
  summaryLbl: { fontSize: 11.5 },
  pctText: { marginLeft: 'auto', fontSize: 12, fontWeight: '600' },
  track: { height: 4, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },

  /* day strip */
  stripGrid: { flexDirection: 'row', gap: 4 },
  stripBtn: { flex: 1, borderRadius: 12, paddingVertical: 6, alignItems: 'center', gap: 1 },
  stripWeek: { fontSize: 10.5, fontWeight: '600' },
  stripNum: { fontSize: 16, fontWeight: '700' },
  stripDots: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 7, marginTop: 1 },
  emptyDot: { width: 4, height: 4, borderRadius: 999 },
  classDot: { width: 5, height: 5, borderRadius: 999 },

  /* day header + empty */
  dayHdr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dayTitleRow: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  dayTitle: { fontSize: 16, fontWeight: '700' },
  dayCount: { fontSize: 12.5 },
  freeCard: { padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  freeTitle: { fontSize: 14, fontWeight: '700' },
  freeSub: { fontSize: 12.5, marginTop: 1 },

  /* day view class card */
  rowCard: { padding: 0, overflow: 'hidden', position: 'relative' },
  rowBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  rowContent: { paddingLeft: 14, paddingRight: 10, paddingVertical: 8, gap: 4 },
  rowTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  rowName: { fontSize: 14.5, fontWeight: '700', flexShrink: 1 },
  rowMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  metaStrong: { fontSize: 12.5, fontWeight: '600' },
  metaTxt: { fontSize: 12 },
  rowBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  statusPill: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  statusDot: { width: 6, height: 6, borderRadius: 999 },
  statusLabel: { fontSize: 11.5, fontWeight: '600' },

  /* week view */
  weekDayCard: { padding: 0, overflow: 'hidden', flexDirection: 'row', alignItems: 'stretch' },
  dateRail: { width: 46, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  railWeek: { fontSize: 10.5, fontWeight: '600' },
  railNum: { fontSize: 19, fontWeight: '800' },
  weekDayList: { flex: 1, paddingVertical: 4, paddingHorizontal: 4, justifyContent: 'center' },
  weekItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  weekTimeCol: { width: 36, alignItems: 'flex-end' },
  weekStart: { fontSize: 12, fontWeight: '700' },
  weekEnd: { fontSize: 10.5, marginTop: -1 },
  weekBar: { width: 3, alignSelf: 'stretch', borderRadius: 999 },
  weekBody: { flex: 1 },
  weekSubj: { fontSize: 13.5, fontWeight: '600' },
  weekMeta: { fontSize: 11, marginTop: 0 },
  weekTag: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.4 },
  weekEmptyDay: { fontSize: 12.5, paddingVertical: 8, paddingHorizontal: 8 },

  /* weekly grid */
  gridCard: { padding: 8 },
  gridTitleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 8 },
  gridRow: { flexDirection: 'row', gap: 3 },
  gridSlot: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 3 },
  gridTime: { width: 36 },
  gridTimeText: { fontSize: 11, fontWeight: '700', marginTop: 4 },
  gridHead: { flex: 1, alignItems: 'center', borderRadius: 8, paddingVertical: 4, marginBottom: 4 },
  gridHeadText: { fontSize: 11, fontWeight: '800' },
  gridCol: { flex: 1, minWidth: 0, gap: 3 },
  gridCell: { flexGrow: 1, minHeight: 52, borderRadius: 8, borderTopWidth: 3, paddingHorizontal: 3, paddingVertical: 4, alignItems: 'center' },
  gridName: { fontSize: 11.5, fontWeight: '800' },
  gridMeta: { fontSize: 9.5 },
  keyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  keyChip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },

  /* class options */
  factBox: { borderRadius: 12, borderLeftWidth: 4, paddingHorizontal: 12, paddingVertical: 8, gap: 5 },
  factRow: { flexDirection: 'row', gap: 10 },
  factKey: { width: 68, fontSize: 12.5 },
  factVal: { flex: 1, fontSize: 13, fontWeight: '600' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 10 },
  actionIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  /* legend */
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 2, paddingHorizontal: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 999 },
  legendText: { fontSize: 11.5 },
});

export default Timetable;