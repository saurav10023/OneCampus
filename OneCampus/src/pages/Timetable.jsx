import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  CalendarDays,
  CalendarPlus,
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
import { addDays, dayLabel } from '@/lib/dates';
import { dayNum } from '@/lib/dateui';
import { Alert, Badge, Button, Card, EmptyState, PageHeader } from '@/components/Ui';
import { FadeIn, Skeleton, Tabs } from '@/components/Ux';
import RulesPanel from './timetable/RulesPanel';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

const VIEWS = [
  { key: 'day', label: 'Day', icon: ListTodo },
  { key: 'week', label: 'Week', icon: LayoutGrid },
  { key: 'rules', label: 'Weekly classes', icon: Settings2 },
];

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
  return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`;
};
const sortClasses = (list = []) =>
  [...list].sort((a, b) => toMin(a.plannedStartTime) - toMin(b.plannedStartTime));
const colorOf = (c) => c.subject?.color || '#6366F1';
const countText = (n) => `${n} class${n === 1 ? '' : 'es'}`;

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

const ClassRow = ({ c, tag, colors }) => {
  const st = statusOf(c.status);
  const stTone = toneFor(colors, st.tone);
  const lock = LOCKS[c.lock];
  const cancelled = c.status === 'cancelled' || c.lock === 'official_cancellation';
  const color = colorOf(c);
  const nowTone = tag === 'now' ? toneFor(colors, 'brand') : null;

  return (
    <View style={styles.rowOuter}>
      <View style={styles.rowTimeCol}>
        <Text style={[styles.rowStart, { color: colors.ink }]}>{c.plannedStartTime}</Text>
        <Text style={[styles.rowEnd, { color: colors.muted }]}>{c.plannedEndTime}</Text>
      </View>

      <Card
        style={[
          styles.rowCard,
          nowTone ? { borderColor: nowTone.solid, backgroundColor: nowTone.bg } : null,
          cancelled ? { opacity: 0.7 } : null,
        ]}
      >
        <View style={[styles.rowBar, { backgroundColor: color }]} />
        <View style={styles.rowContent}>
          <View style={styles.rowTitleRow}>
            <Text
              style={[
                styles.rowName,
                { color: colors.ink },
                cancelled && { textDecorationLine: 'line-through' },
              ]}
            >
              {c.subject?.name || 'Class'}
            </Text>
            {tag === 'now' ? <Badge tone="brand">Happening now</Badge> : null}
            {tag === 'next' ? <Badge tone="green">Up next</Badge> : null}
          </View>

          <View style={styles.rowMeta}>
            <Text style={[styles.metaTxt, { color: colors.muted }]}>
              {duration(c.plannedStartTime, c.plannedEndTime)}
            </Text>
            {c.room ? (
              <View style={styles.metaChip}>
                <MapPin size={12} color={colors.muted} />
                <Text style={[styles.metaTxt, { color: colors.muted }]}>{c.room}</Text>
              </View>
            ) : null}
            {c.professor ? (
              <View style={styles.metaChip}>
                <User size={12} color={colors.muted} />
                <Text style={[styles.metaTxt, { color: colors.muted }]}>{c.professor}</Text>
              </View>
            ) : null}
          </View>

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

          <View style={[styles.statusPill, { backgroundColor: stTone.bg }]}>
            <View style={[styles.statusDot, { backgroundColor: stTone.solid }]} />
            <Text style={[styles.statusLabel, { color: stTone.tx }]}>{st.label}</Text>
          </View>
        </View>
      </Card>
    </View>
  );
};

const Timetable = () => {
  const { setup } = useOutletContext();
  const { colors } = useThemeTokens();
  const [params, setParams] = useSearchParams();

  const wanted = params.get('view');
  const view = VIEWS.some((v) => v.key === wanted) ? wanted : 'day';
  const setView = (key) => setParams({ view: key }, { replace: true });

  const [date, setDate] = useState(null);
  const [week, setWeek] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pendingDay = useRef(null);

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
  }, [load, view]);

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

  const tags = useMemo(() => {
    const out = {};
    if (!day?.isToday) return out;
    const n = nowMin();
    const live = dayClasses.find(
      (c) => toMin(c.plannedStartTime) <= n && n < toMin(c.plannedEndTime)
    );
    if (live) out[live.id] = 'now';
    const next = dayClasses.find((c) => toMin(c.plannedStartTime) > n);
    if (next) out[next.id] = 'next';
    return out;
  }, [day, dayClasses]);

  const weekEmpty = week && week.days.every((d) => !d.classes?.length);

  const summary = [
    { label: 'Classes', value: stats.total, color: colors.ink },
    { label: 'Present', value: stats.present, color: colors.okFg },
    { label: 'Absent', value: stats.absent, color: colors.badFg },
    { label: 'To mark', value: stats.toMark, color: colors.warnFg },
  ];

  return (
    <View style={styles.page}>
      <PageHeader title="Timetable" subtitle="Your week at a glance. Tap a day to see its classes." />

      <Tabs style={{ marginBottom: 16 }} value={view} onChange={setView} items={VIEWS} />

      {view === 'rules' ? (
        <FadeIn>
          <RulesPanel setup={setup} onChanged={() => setWeek(null)} />
        </FadeIn>
      ) : (
        <View style={{ gap: 14 }}>
          <View style={styles.weekNav}>
            <View style={styles.weekNavLeft}>
              <Button variant="glass" size="sm" onPress={() => goWeek(-1)} disabled={!week}>
                <ChevronLeft size={16} color={colors.ink} />
              </Button>
              <Text style={[styles.weekRange, { color: colors.ink }]}>
                {week ? `${dayLabel(week.weekStart)} – ${dayLabel(week.weekEnd)}` : 'Loading…'}
              </Text>
              <Button variant="glass" size="sm" onPress={() => goWeek(1)} disabled={!week}>
                <ChevronRight size={16} color={colors.ink} />
              </Button>
            </View>
            <Button variant="ghost" size="sm" onPress={() => setDate(null)}>
              <CalendarDays size={15} color={colors.ink} />
              <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>This week</Text>
            </Button>
          </View>

          {error ? <Alert type="error">{error}</Alert> : null}

          {loading && !week ? (
            <View style={{ gap: 10 }}>
              <Skeleton height={116} />
              <Skeleton height={100} />
              <Skeleton height={100} />
            </View>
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
              <Card style={styles.summaryCard}>
                <View style={styles.summaryGrid}>
                  {summary.map((s) => (
                    <View key={s.label} style={[styles.summaryBox, { backgroundColor: colors.inset }]}>
                      <Text style={[styles.summaryVal, { color: s.color }]}>{s.value}</Text>
                      <Text style={[styles.summaryLbl, { color: colors.muted }]}>{s.label}</Text>
                    </View>
                  ))}
                </View>
                <View style={[styles.track, { backgroundColor: colors.track }]}>
                  <View
                    style={[
                      styles.fill,
                      { backgroundColor: colors.accent, width: `${stats.pct}%` },
                    ]}
                  />
                </View>
                <Text style={[styles.pctText, { color: colors.muted }]}>
                  {stats.pct}% of this week marked
                </Text>
              </Card>

              {view === 'day' ? (
                <FadeIn style={{ gap: 14 }}>
                  <DayStrip
                    days={week.days}
                    selected={selected}
                    onSelect={setSelected}
                    colors={colors}
                  />

                  {day ? (
                    <View style={{ gap: 12 }}>
                      <View style={styles.dayHdr}>
                        <View style={{ flex: 1 }}>
                          <View style={styles.dayTitleRow}>
                            <Text style={[styles.dayTitle, { color: colors.ink }]}>
                              {dayLabel(day.date, true)}
                            </Text>
                            {day.isToday ? <Badge tone="brand">Today</Badge> : null}
                          </View>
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
                          <View style={[styles.freeIcon, { backgroundColor: colors.brandBg }]}>
                            <CalendarDays size={22} color={colors.accent} />
                          </View>
                          <Text style={[styles.freeTitle, { color: colors.ink }]}>A free day</Text>
                          <Text style={[styles.freeSub, { color: colors.muted }]}>
                            No classes here. Use the arrows or the strip above to look at another day.
                          </Text>
                        </Card>
                      ) : (
                        <View style={{ gap: 10 }}>
                          {dayClasses.map((c, i) => (
                            <FadeIn key={c.id} delay={Math.min(i, 6) * 40}>
                              <ClassRow c={c} tag={tags[c.id]} colors={colors} />
                            </FadeIn>
                          ))}
                        </View>
                      )}
                    </View>
                  ) : null}
                </FadeIn>
              ) : null}

              {view === 'week' ? (
                <FadeIn style={{ gap: 10 }}>
                  {week.days.map((d, i) => {
                    const list = sortClasses(d.classes);
                    const todayTone = d.isToday ? toneFor(colors, 'brand') : null;
                    return (
                      <FadeIn key={d.date} delay={i * 35}>
                        <Card
                          style={[
                            styles.weekDayCard,
                            todayTone ? { borderColor: todayTone.solid } : null,
                          ]}
                        >
                          <TouchableOpacity
                            onPress={() => openDay(d.date)}
                            activeOpacity={0.75}
                            style={[styles.weekDayHdr, { backgroundColor: colors.inset }]}
                          >
                            <View style={styles.weekDayTitleRow}>
                              <Text style={[styles.weekDayTitle, { color: colors.ink }]}>
                                {dayLabel(d.date)}
                              </Text>
                              {d.isToday ? <Badge tone="brand">Today</Badge> : null}
                            </View>
                            <View style={styles.weekDayRight}>
                              <Text style={[styles.weekDayCount, { color: colors.muted }]}>
                                {countText(list.length)}
                              </Text>
                              <ChevronRight size={16} color={colors.muted} />
                            </View>
                          </TouchableOpacity>

                          {list.length ? (
                            <View style={styles.weekDayList}>
                              {list.map((c) => {
                                const st = statusOf(c.status);
                                const stTone = toneFor(colors, st.tone);
                                return (
                                  <View key={c.id} style={styles.weekItem}>
                                    <View style={[styles.weekBar, { backgroundColor: colorOf(c) }]} />
                                    <Text style={[styles.weekTime, { color: colors.muted }]}>
                                      {c.plannedStartTime}–{c.plannedEndTime}
                                    </Text>
                                    <Text
                                      style={[
                                        styles.weekSubj,
                                        { color: colors.ink },
                                        c.status === 'cancelled' && {
                                          textDecorationLine: 'line-through',
                                          opacity: 0.7,
                                        },
                                      ]}
                                      numberOfLines={1}
                                    >
                                      {c.subject?.name}
                                    </Text>
                                    {c.group ? <Badge tone="brand">{c.group}</Badge> : null}
                                    <View style={[styles.legendDot, { backgroundColor: stTone.solid }]} />
                                  </View>
                                );
                              })}
                            </View>
                          ) : (
                            <Text style={[styles.weekEmptyDay, { color: colors.muted }]}>No classes</Text>
                          )}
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
  weekNav: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  weekNavLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  weekRange: {
    fontSize: 14,
    fontWeight: '600',
    minWidth: 140,
    textAlign: 'center',
  },
  summaryCard: {
    padding: 14,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  summaryBox: {
    width: '48.6%',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  summaryVal: {
    fontSize: 22,
    fontWeight: '700',
  },
  summaryLbl: {
    fontSize: 12,
    marginTop: 4,
  },
  track: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 14,
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  pctText: {
    fontSize: 12,
    marginTop: 6,
  },
  stripGrid: {
    flexDirection: 'row',
    gap: 5,
  },
  stripBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 9,
    alignItems: 'center',
    gap: 2,
  },
  stripWeek: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  stripNum: {
    fontSize: 17,
    fontWeight: '700',
  },
  stripDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 8,
    marginTop: 2,
  },
  emptyDot: {
    width: 4,
    height: 4,
    borderRadius: 999,
  },
  classDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  dayHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  dayTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  dayTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  dayCount: {
    fontSize: 13,
    marginTop: 2,
  },
  freeCard: {
    padding: 24,
    alignItems: 'center',
  },
  freeIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  freeTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    marginTop: 10,
  },
  freeSub: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  rowOuter: {
    flexDirection: 'row',
    gap: 10,
  },
  rowTimeCol: {
    width: 48,
    paddingTop: 14,
    alignItems: 'flex-end',
  },
  rowStart: {
    fontSize: 14,
    fontWeight: '700',
  },
  rowEnd: {
    fontSize: 12,
    marginTop: 2,
  },
  rowCard: {
    flex: 1,
    padding: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  rowBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  rowContent: {
    paddingLeft: 16,
    paddingRight: 12,
    paddingVertical: 12,
    gap: 8,
  },
  rowTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  rowName: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  rowMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaTxt: {
    fontSize: 12.5,
  },
  rowBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  weekDayCard: {
    padding: 0,
    overflow: 'hidden',
  },
  weekDayHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  weekDayTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  weekDayTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  weekDayRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  weekDayCount: {
    fontSize: 12.5,
  },
  weekDayList: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  weekItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  weekBar: {
    width: 4,
    height: 28,
    borderRadius: 999,
  },
  weekTime: {
    fontSize: 12,
    width: 82,
  },
  weekSubj: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  weekEmptyDay: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 13.5,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 6,
    paddingHorizontal: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 999,
  },
  legendText: {
    fontSize: 12.5,
  },
});

export default Timetable;
