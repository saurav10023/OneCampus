import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BellRing, CalendarDays, CalendarRange, ChevronLeft, ChevronRight, RefreshCw, Sun } from 'lucide-react-native';
import { Badge, Button, Modal } from '@/components/Ui';
import AttendanceClassRow, { AdviceLine, STATUSES } from '@/components/AttendanceClassRow';
import HolidayBanner, { FreeDayBanner, collectDayHolidays, isHolidayClass, isHolidayEvent, isWeekendIso } from '@/components/HolidayBanner';
import { adviceOf } from '@/lib/attendance';
import { Link } from '@/lib/router';
import { useScroll } from '@/ScrollToTop';
import { GlassCard, glassSurface } from '@/components/Glass';
import { MAX_OFF, addDays, dayName, fmtLong, fmtShort, local, toIso } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;
const EVENT_TYPES = ['holiday', 'exam', 'quiz'];
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/* Dark mode: smoked inset + crisp line tokens matching Frontend */
const DARK = {
  fill: 'rgba(255,255,255,0.055)',
  press: '#141A28',
  sel: '#F4F4F5',
  line: 'rgba(255,255,255,0.10)',
  selLine: '#F4F4F5',
  rim: 'rgba(255,255,255,0.18)',
  selRim: '#F4F4F5',
  today: 'rgba(96,165,250,0.55)',
  tint: 'rgba(0,0,0,0.22)',
};

const flat = ({ pressed, selected } = {}) => ({
  backgroundColor: selected ? DARK.sel : pressed ? DARK.press : '#0C1018',
  borderWidth: 1,
  borderColor: selected ? DARK.selLine : DARK.line,
});

/* Recessed area: soft inset with lineSoft border */
const well = (colors, dark, pressed) => ({
  backgroundColor: pressed ? colors.hover : colors.inset,
  borderWidth: 1,
  borderColor: colors.lineSoft,
});

/* Selected day/date: accent in light, crisp white rounded square (#F4F4F5) in dark */
const selected = (colors, dark) => ({
  backgroundColor: dark ? '#F4F4F5' : colors.accent,
  borderWidth: 1,
  borderColor: dark ? '#F4F4F5' : colors.accent,
});

/* Today marker ring when not selected */
const todayRing = (colors) => ({
  borderWidth: 1,
  borderColor: colors.brandRing,
  backgroundColor: colors.brandBg,
});

const Divider = ({ dark, colors }) => (
  <View style={{ height: HAIR, backgroundColor: dark ? DARK.line : colors.line }} />
);

const RoundButton = ({ label, disabled, onPress, children }) => {
  const { colors } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        {
          width: 36,
          height: 36,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: colors.line,
          backgroundColor: pressed ? colors.hover : colors.inset,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.35 : 1,
        },
        pressed && { transform: [{ scale: 0.96 }] },
      ]}
    >
      {children}
    </Pressable>
  );
};

const Notice = ({ tone, icon: Icon, children }) => {
  const { colors } = useThemeTokens();
  const t = tone === 'bad'
    ? { line: colors.badLine, bg: colors.badBg, fg: colors.badFg, icon: colors.badIcon }
    : { line: colors.warnLine, bg: colors.warnBg, fg: colors.warnInk, icon: colors.warnIcon };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: t.line,
        backgroundColor: t.bg,
        padding: 11,
        overflow: 'hidden',
      }}
    >
      {Icon ? <Icon size={16} color={t.icon} style={{ marginTop: 1 }} /> : null}
      <Text style={{ flex: 1, fontSize: 13, lineHeight: 18, color: t.fg }}>{children}</Text>
    </View>
  );
};

const Empty = ({ title, sub, action }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[well(colors, dark), { borderRadius: 16, padding: 18, alignItems: 'center', gap: 4 }]}>
      <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.ink }}>{title}</Text>
      <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>{sub}</Text>
      {action}
    </View>
  );
};

const statusText = (c) =>
  ({ present: 'Present', absent: 'Absent', excused: "Don't count", cancelled: 'Cancelled', not_counted: 'Not counted' }[c.status] || 'Not marked');

const DetailRow = ({ label, value }) => {
  const { colors } = useThemeTokens();
  if (!value) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 10 }}>
      <Text style={{ width: 76, fontSize: 12, fontWeight: '600', color: colors.muted }}>{label}</Text>
      <Text style={{ flex: 1, fontSize: 14, color: colors.ink, textTransform: label === 'Type' ? 'capitalize' : 'none' }}>{value}</Text>
    </View>
  );
};

const DetailSheet = ({ c, date, canMark, onPick, onClose, advice }) => {
  const { colors, dark } = useThemeTokens();
  const locked = c && (c.lock === 'outside_range' || c.lock === 'official_cancellation' || c.status === 'not_counted');
  const rows = c
    ? [
        ['Date', date],
        ['Time', `${c.start} to ${c.end}`],
        ['Type', c.type],
        ['Room', c.room],
        ['Code', c.code && c.code !== c.name ? c.code : null],
        ['Faculty', c.faculty || c.teacher || c.instructor],
        ['Status', statusText(c) + (c.lock === 'official_cancellation' ? ' by CR' : '')],
        ['Notes', c.note || c.notes],
      ].filter(([, v]) => v)
    : [];
  return (
    <Modal open={!!c} onClose={onClose} title={c ? c.name || c.code : ''}>
      {c ? (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.color, opacity: 1 }} />
            <Text style={{ fontSize: 13, color: colors.muted }}>Subject details</Text>
          </View>
          {advice ? (
            <View style={[well(colors, dark), { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }]}>
              <AdviceLine advice={advice} colors={colors} />
            </View>
          ) : null}
          <View style={[well(colors, dark), { borderRadius: 14, paddingHorizontal: 14 }]}>
            {rows.map(([k, v], i) => (
              <View key={k}>
                {i ? <Divider dark={dark} colors={colors} /> : null}
                <DetailRow label={k} value={v} />
              </View>
            ))}
          </View>
          {canMark && !locked ? (
            <View
              style={[
                dark ? flat() : glassSurface(dark, { shadow: false }),
                { flexDirection: 'row', flexWrap: 'wrap', minHeight: 46, borderRadius: 14, overflow: 'hidden' },
              ]}
            >
              {STATUSES.map(({ key: status, label: text, icon: Icon, colorKey }, i) => {
                const on = c.status === status;
                const activeBg = status === 'present' ? colors.okFg : status === 'absent' ? colors.badFg : colors.infoFg;
                const tint = colors[colorKey];
                /* light: readable dark-accent solid fill when active; dark: quiet glass + coloured icon */
                const bg = on
                  ? dark ? 'rgba(255,255,255,0.13)' : (activeBg || tint)
                  : null;
                return (
                  <Pressable
                    key={status}
                    onPress={() => onPick(c, status)}
                    accessibilityRole="button"
                    accessibilityLabel={`Mark ${c.name} ${text.toLowerCase()}`}
                    accessibilityState={{ selected: on }}
                    style={({ pressed }) => ({
                      flex: 1,
                      minWidth: 90,
                      minHeight: 46,
                      paddingHorizontal: 8,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      borderLeftWidth: i ? HAIR : 0,
                      borderLeftColor: dark ? DARK.line : colors.line,
                      backgroundColor: bg || (pressed ? (dark ? DARK.press : colors.accentTint) : 'transparent'),
                    })}
                  >
                    <Icon size={15} color={on && !dark ? colors.onAccent : tint} strokeWidth={2.2} />
                    <Text
                      numberOfLines={1}
                      style={{ fontSize: 12.5, fontWeight: on ? '700' : '600', color: on && !dark ? colors.onAccent : colors.ink }}
                    >
                      {text}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}
    </Modal>
  );
};

const CalendarSheet = ({ open, base, off, events, onPick, onClose }) => {
  const { colors, dark } = useThemeTokens();
  const monthOf = () => {
    const d = addDays(base, off);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  };
  const [view, setView] = useState(monthOf);

  useEffect(() => {
    if (open) setView(monthOf());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, base, off]);

  const y = view.getFullYear();
  const m = view.getMonth();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const dim = new Date(y, m + 1, 0).getDate();
  const offOf = (date) => Math.round((date - base) / 864e5);
  const canPrev = offOf(new Date(y, m, 1)) > 0;
  const canNext = offOf(new Date(y, m, dim)) < MAX_OFF;

  const marked = useMemo(() => {
    const hols = new Set();
    const others = new Set();
    (events || []).forEach((e) => {
      if (!e || e.confirmed === false || !EVENT_TYPES.includes(e.type) || !e.startDate || !e.endDate) return;
      for (let d = 1; d <= dim; d += 1) {
        const iso = toIso(new Date(y, m, d));
        if (e.startDate <= iso && e.endDate >= iso) {
          if (isHolidayEvent(e)) hols.add(d);
          else others.add(d);
        }
      }
    });
    return { hols, others };
  }, [events, y, m, dim]);

  const monthHols = useMemo(() => {
    const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
    return (events || []).filter(
      (e) => e && e.confirmed !== false && isHolidayEvent(e) && e.startDate <= `${prefix}-31` && e.endDate >= `${prefix}-01`
    );
  }, [events, y, m]);

  const cells = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];
  const selFg = dark ? '#111113' : colors.onAccent;

  return (
    <Modal open={open} onClose={onClose} title="Pick a date">
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <RoundButton disabled={!canPrev} label="Previous month" onPress={() => setView(new Date(y, m - 1, 1))}>
            <ChevronLeft size={18} color={colors.ink} />
          </RoundButton>
          <Text style={{ fontSize: 16, fontWeight: '700', letterSpacing: -0.3, color: colors.ink }}>{`${MONTHS[m]} ${y}`}</Text>
          <RoundButton disabled={!canNext} label="Next month" onPress={() => setView(new Date(y, m + 1, 1))}>
            <ChevronRight size={18} color={colors.ink} />
          </RoundButton>
        </View>

        <View style={{ flexDirection: 'row' }}>
          {WEEKDAYS.map((w, i) => (
            <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: i >= 5 ? colors.faint : colors.muted }}>{w}</Text>
          ))}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((d, i) => {
            if (d == null) return <View key={`b-${i}`} style={{ width: '14.285%', height: 46 }} />;
            const cellDate = new Date(y, m, d);
            const o = offOf(cellDate);
            const ok = o >= 0 && o <= MAX_OFF;
            const sel = o === off;
            const isHol = marked.hols.has(d);
            const isOth = marked.others.has(d);
            const isWknd = isWeekendIso(toIso(cellDate));
            const holBg = dark ? 'rgba(245,158,11,0.16)' : 'rgba(245,158,11,0.12)';
            const holBorder = dark ? 'rgba(251,191,36,0.38)' : 'rgba(245,158,11,0.42)';
            const holText = dark ? '#FCD34D' : '#B45309';

            return (
              <View key={d} style={{ width: '14.285%', height: 46, padding: 2 }}>
                <Pressable
                  disabled={!ok}
                  onPress={() => onPick(o)}
                  accessibilityRole="button"
                  accessibilityLabel={`${d} ${MONTHS[m]}${isHol ? ', Holiday' : ''}`}
                  accessibilityState={{ selected: sel, disabled: !ok }}
                  style={({ pressed }) => [
                    {
                      flex: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      opacity: ok ? 1 : 0.3,
                      borderWidth: 1,
                      borderColor: 'transparent',
                    },
                    sel
                      ? isHol
                        ? { backgroundColor: '#F59E0B', borderColor: '#F59E0B' }
                        : selected(colors, dark)
                      : isHol
                        ? { backgroundColor: holBg, borderColor: holBorder }
                        : isWknd
                          ? { backgroundColor: dark ? 'rgba(255,255,255,0.025)' : 'rgba(15,23,42,0.025)' }
                          : pressed && well(colors, dark, true),
                    o === 0 && !sel && !isHol && todayRing(colors, dark),
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: sel || isHol ? '700' : '500',
                      color: sel ? (isHol ? '#FFFFFF' : selFg) : isHol ? holText : isWknd ? colors.muted : colors.ink,
                    }}
                  >
                    {d}
                  </Text>
                  <View style={{ height: 11, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
                    {isHol && ok ? (
                      <Sun size={10} color={sel ? '#FFFFFF' : holText} />
                    ) : isOth && ok ? (
                      <View
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: 2.5,
                          backgroundColor: sel && !dark ? selFg : colors.accent,
                        }}
                      />
                    ) : null}
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Sun size={12} color="#F59E0B" />
              <Text style={{ fontSize: 11.5, color: colors.muted }}>Holiday</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
              <Text style={{ fontSize: 11.5, color: colors.muted }}>Exam / Quiz</Text>
            </View>
          </View>
          <Button variant="glass" size="sm" disabled={off === 0} onPress={() => onPick(0)}>Jump to today</Button>
        </View>

        {monthHols.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {monthHols.slice(0, 4).map((h) => {
              const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
              const targetIso = h.startDate < `${prefix}-01` ? `${prefix}-01` : h.startDate;
              const o = offOf(local(targetIso));
              const ok = o >= 0 && o <= MAX_OFF;
              return (
                <Pressable
                  key={h.id || `${targetIso}-${h.title}`}
                  disabled={!ok}
                  onPress={() => onPick(o)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: dark ? 'rgba(251,191,36,0.35)' : 'rgba(245,158,11,0.35)',
                    backgroundColor: dark ? 'rgba(245,158,11,0.14)' : 'rgba(245,158,11,0.10)',
                    paddingHorizontal: 9,
                    paddingVertical: 4,
                    opacity: ok ? 1 : 0.4,
                  }}
                >
                  <Sun size={11} color={dark ? '#FCD34D' : '#B45309'} />
                  <Text style={{ fontSize: 11, fontWeight: '600', color: dark ? '#FCD34D' : '#B45309' }}>
                    {fmtShort(targetIso)} · {h.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <Link
          to="/calendar"
          onPress={onClose}
          accessibilityRole="link"
          style={{
            height: 44,
            borderRadius: 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: colors.accent,
          }}
        >
          <CalendarRange size={16} color="#FFFFFF" />
          <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>Open full calendar</Text>
        </Link>
      </View>
    </Modal>
  );
};

export default function ScheduleCard({
  today,
  days,
  events,
  note,
  onMark,
  onLoadDay,
  demo,
  att,
  target = 75,
  remaining,
  focusSignal = 0,
  highlighted = false,
}) {
  const { colors, dark } = useThemeTokens();
  const [off, setOff] = useState(0);
  const [ask, setAsk] = useState(null);
  const [calOpen, setCalOpen] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [status, setStatus] = useState({});
  const [cache, setCache] = useState({});
  const asked = useRef(new Set());
  const loadRef = useRef(onLoadDay);

  useEffect(() => {
    loadRef.current = onLoadDay;
  });

  const lastFocusSignalRef = useRef(0);
  const todayClassesRef = useRef(today?.classes);
  todayClassesRef.current = today?.classes;

  useEffect(() => {
    if (focusSignal > 0 && focusSignal !== lastFocusSignalRef.current) {
      lastFocusSignalRef.current = focusSignal;
      setAsk(null);
      setDetailId(null);
      setOff(0);
      const timer = setTimeout(() => {
        const list = Array.isArray(todayClassesRef.current) ? todayClassesRef.current : [];
        const sortedToday = [...list].sort((a, b) =>
          String(a.start || a.plannedStartTime || '').localeCompare(String(b.start || b.plannedStartTime || ''))
        );
        const firstPending = sortedToday.find(
          (c) => c && !c.lock && (!c.status || c.status === 'pending')
        );
        if (firstPending && rowRefs.current[firstPending.id]) {
          scrollToRef(
            rowRefs.current[firstPending.id],
            -100,
            listYRef.current + (rowYRef.current[firstPending.id] || 0)
          );
        }
      }, 90);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [focusSignal, scrollToRef]);

  const subjectById = useMemo(() => {
    const m = {};
    for (const s of att?.subjects || []) {
      const k = String(s.id ?? s._id ?? s.subjectId?._id ?? s.subjectId?.id ?? s.subjectId ?? '');
      if (k) m[k] = s;
    }
    return m;
  }, [att]);

  const remainingReady =
    remaining?.status === 'ready' && Object.keys(remaining?.bySubject || {}).length > 0;

  const adviceFor = useCallback(
    (c) => {
      if (!c || c.lock === 'official_cancellation' || c.lock === 'outside_range' || c.status === 'cancelled' || c.status === 'not_counted') {
        return null;
      }
      const sid = String(c.subjectId ?? c.subject?.id ?? c.subject?._id ?? '');
      const s =
        (sid && subjectById[sid]) ||
        (att?.subjects || []).find(
          (x) => (x.code && c.code && x.code === c.code) || (x.name && c.name && x.name === c.name)
        ) ||
        (!att?.subjects?.length && att ? att : att ? { attended: 0, held: 0, target } : null);
      const left = remainingReady && sid ? (remaining.bySubject[sid] ?? s?.left ?? 0) : (s?.left ?? null);
      return adviceOf(s, target, c.attendanceUnits || 1, left);
    },
    [att, remaining?.bySubject, remainingReady, subjectById, target]
  );

  const base = useMemo(() => {
    const d = local(today?.date || toIso(new Date()));
    return Number.isNaN(d.getTime()) ? local(toIso(new Date())) : d;
  }, [today?.date]);
  const dateAt = (o) => addDays(base, o);
  const iso = toIso(dateAt(off));
  const isToday = off === 0;

  const byDate = useMemo(() => Object.fromEntries((days || []).map((d) => [String(d.date).slice(0, 10), d])), [days]);
  const dayOf = (date) => byDate[date] || cache[date];

  const stripStart = Math.floor(off / 7) * 7;
  const stripFirst = toIso(dateAt(stripStart));

  const request = useCallback((date) => {
    const fn = loadRef.current;
    if (!fn || asked.current.has(date)) return;
    asked.current.add(date);
    setStatus((s) => ({ ...s, [date]: 'loading' }));
    Promise.resolve()
      .then(() => fn(date))
      .then((res) => {
        if (res && Array.isArray(res.classes)) setCache((c) => ({ ...c, [date]: res }));
        setStatus((s) => ({ ...s, [date]: 'done' }));
      })
      .catch(() => setStatus((s) => ({ ...s, [date]: 'failed' })));
  }, []);

  useEffect(() => {
    if (demo) return;
    [iso, stripFirst].forEach((date) => {
      if (date !== today?.date && !byDate[date] && !cache[date]) request(date);
    });
  }, [iso, stripFirst, byDate, cache, demo, today?.date, request]);

  const todayClasses = Array.isArray(today?.classes) ? today.classes : [];
  const classes = isToday ? todayClasses : dayOf(iso)?.classes;
  const known = classes != null;
  const rows = known
    ? [...classes].sort((a, b) =>
        String(a.start || a.plannedStartTime || '').localeCompare(String(b.start || b.plannedStartTime || ''))
      )
    : classes;
  const { scrollToRef } = useScroll();
  const rowRefs = useRef({});
  const rowYRef = useRef({});
  const listYRef = useRef(0);
  const nextId = isToday ? today?.nextClass?.id : null;
  const dayEvents = useMemo(
    () =>
      isToday
        ? today?.events || []
        : (events || []).filter((e) => e && e.confirmed !== false && e.startDate <= iso && e.endDate >= iso && EVENT_TYPES.includes(e.type)),
    [isToday, today?.events, events, iso]
  );
  const [showHolidayClasses, setShowHolidayClasses] = useState(false);
  const dayHolidays = useMemo(
    () => collectDayHolidays(dayEvents.length ? dayEvents : events, iso, rows || []),
    [dayEvents, events, iso, rows]
  );
  const otherDayEvents = useMemo(() => dayEvents.filter((e) => !isHolidayEvent(e)), [dayEvents]);
  const allHolidayCancelled =
    dayHolidays.length > 0 && Array.isArray(rows) && rows.length > 0 && rows.every((c) => c.status === 'cancelled');

  const label = off === 0 ? 'Today' : off === 1 ? 'Tomorrow' : dayName(iso, 'long');
  const countOf = (o) => (o === 0 ? todayClasses.length : dayOf(toIso(dateAt(o)))?.classes?.length);
  const countText = known ? `${classes.length} ${classes.length === 1 ? 'class' : 'classes'}` : 'Loading';

  const go = (o) => {
    setAsk(null);
    setDetailId(null);
    setShowHolidayClasses(false);
    setOff(Math.max(0, Math.min(MAX_OFF, o)));
  };
  const pick = (c, s) => {
    if (c.lock === 'cancelled_by_cause') {
      setAsk({ c, s });
      return;
    }
    const isMarking = (c.status || 'pending') !== s && s !== 'pending';
    onMark(c, s);
    if (isToday && isMarking && Array.isArray(rows)) {
      const idx = rows.findIndex((x) => x.id === c.id);
      const isPending = (x) => !x.lock && (!x.status || x.status === 'pending');
      const nextPending =
        rows.slice(idx + 1).find(isPending) || rows.find((x) => x.id !== c.id && isPending(x));
      if (nextPending) {
        requestAnimationFrame(() => {
          const r = rowRefs.current[nextPending.id];
          const y = listYRef.current + (rowYRef.current[nextPending.id] || 0);
          scrollToRef(r, -100, y);
        });
      }
    }
  };
  const retry = () => {
    asked.current.delete(iso);
    request(iso);
  };

  const detail = detailId != null ? (classes || []).find((c) => c.id === detailId) || null : null;
  const popPick = (c, st) => {
    if (c.lock === 'cancelled_by_cause') setDetailId(null);
    pick(c, st);
  };
  const loadProblem = !known && (status[iso] === 'failed' || status[iso] === 'done');
  const strip = Array.from({ length: 7 }, (_, k) => stripStart + k).filter((o) => o <= MAX_OFF);
  const showNotices = dayEvents.length > 0 || (isToday && (note || ask));
  const onFg = dark ? '#111113' : colors.onAccent;

  return (
    <GlassCard radius={22}>
      <View
        style={[
          { borderRadius: 22, overflow: 'hidden', padding: 16, gap: 14 },
          highlighted && {
            borderWidth: 1.5,
            borderColor: colors.accent,
            backgroundColor: dark ? 'rgba(99,102,241,0.06)' : 'rgba(79,70,229,0.03)',
          },
        ]}
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 110 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 18, fontWeight: '700', letterSpacing: -0.3, color: colors.ink }}>{label}</Text>
              {demo && isToday ? <Badge tone="brand">Sample</Badge> : null}
            </View>
            <Text numberOfLines={1} style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }}>
              {fmtLong(iso)} · {countText}
            </Text>
          </View>
          {!isToday && (
            <Pressable
              onPress={() => go(0)}
              accessibilityRole="button"
              accessibilityLabel="Back to today"
              style={({ pressed }) => ({
                height: 32,
                paddingHorizontal: 10,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: colors.brandLine,
                backgroundColor: pressed ? colors.hover : colors.brandBg,
                justifyContent: 'center',
              })}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.brandFg }}>Today</Text>
            </Pressable>
          )}
          <RoundButton disabled={off === 0} label="Previous day" onPress={() => go(off - 1)}>
            <ChevronLeft size={16} color={colors.body} />
          </RoundButton>
          <RoundButton disabled={off === MAX_OFF} label="Next day" onPress={() => go(off + 1)}>
            <ChevronRight size={16} color={colors.body} />
          </RoundButton>
          <RoundButton label="Open calendar" onPress={() => setCalOpen(true)}>
            <CalendarDays size={16} color={colors.accentSoft} />
          </RoundButton>
        </View>

        {/* Week strip */}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {strip.map((o) => {
            const d = dateAt(o);
            const dIso = toIso(d);
            const on = o === off;
            const dayCls = o === 0 ? todayClasses : dayOf(dIso)?.classes || [];
            const hasHoliday =
              (events || []).some((e) => e && e.confirmed !== false && isHolidayEvent(e) && e.startDate <= dIso && e.endDate >= dIso) ||
              (dayCls.length > 0 && dayCls.every((c) => isHolidayClass(c)));
            const holText = dark ? '#FCD34D' : '#B45309';
            return (
              <Pressable
                key={o}
                onPress={() => go(o)}
                accessibilityRole="button"
                accessibilityLabel={fmtShort(dIso)}
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [
                  on
                    ? hasHoliday
                      ? { backgroundColor: '#F59E0B', borderWidth: 1, borderColor: '#F59E0B' }
                      : selected(colors, dark)
                    : hasHoliday
                      ? {
                          backgroundColor: dark ? 'rgba(245,158,11,0.14)' : 'rgba(245,158,11,0.11)',
                          borderWidth: 1,
                          borderColor: dark ? 'rgba(251,191,36,0.35)' : 'rgba(245,158,11,0.38)',
                        }
                      : well(colors, dark, pressed),
                  { flex: 1, minHeight: 54, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 2 },
                  o === 0 && !on && !hasHoliday && todayRing(colors, dark),
                ]}
              >
                <Text
                  style={{
                    fontSize: 10.5,
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    color: on ? (hasHoliday ? '#FFFFFF' : onFg) : hasHoliday ? holText : colors.muted,
                    opacity: on ? 0.85 : 1,
                  }}
                >
                  {dayName(dIso).charAt(0)}
                </Text>
                <Text
                  style={{
                    fontSize: 14.5,
                    fontWeight: '700',
                    color: on ? (hasHoliday ? '#FFFFFF' : onFg) : hasHoliday ? holText : colors.ink,
                  }}
                >
                  {d.getDate()}
                </Text>
                {hasHoliday ? (
                  <Sun size={10} color={on ? '#FFFFFF' : holText} />
                ) : (
                  <View
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: 2.5,
                      opacity: 1,
                      backgroundColor: countOf(o) ? (on ? onFg : colors.accentSoft) : 'transparent',
                    }}
                  />
                )}
              </Pressable>
            );
          })}
        </View>

        <HolidayBanner
          holidays={dayHolidays}
          cancelledCount={allHolidayCancelled ? rows.length : 0}
          showClasses={showHolidayClasses}
          onToggleClasses={allHolidayCancelled ? () => setShowHolidayClasses((v) => !v) : undefined}
        />

        {/* Notices */}
        {otherDayEvents.length > 0 || (isToday && (note || ask)) ? (
          <View style={{ gap: 8 }}>
            {otherDayEvents.map((e) => (
              <Notice key={e.id} tone="warn" icon={BellRing}>
                <Text style={{ fontWeight: '700' }}>{e.title}</Text>
                {isToday ? (e.affectsClasses ? '. Affected classes are cancelled.' : '.') : e.type ? ` (${e.type}).` : '.'}
              </Notice>
            ))}

            {isToday && note ? <Notice tone="bad">{note}</Notice> : null}

            {isToday && ask ? (
              <View style={[dark ? flat() : glassSurface(dark, { strong: true, shadow: false }), { borderRadius: 14, padding: 14, gap: 12 }]}>
                <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.ink }}>
                  <Text style={{ fontWeight: '700' }}>{ask.c.name}</Text> was cancelled by a holiday or class cancel. Mark it {ask.s} anyway?
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Button size="sm" onPress={() => { onMark(ask.c, ask.s, true); setAsk(null); }}>Mark {ask.s}</Button>
                  <Button size="sm" variant="glass" onPress={() => setAsk(null)}>Keep cancelled</Button>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Classes */}
        <View
          style={{ gap: 8 }}
          onLayout={(e) => {
            listYRef.current = e.nativeEvent.layout.y;
          }}
        >
          {!known ? (
            loadProblem ? (
              <Empty
                title={`Couldn't load ${fmtShort(iso)}`}
                sub={status[iso] === 'failed' ? 'Check your connection and try again.' : 'No classes came back for this day.'}
                action={
                  <Button size="sm" variant="glass" onPress={retry}>
                    <RefreshCw size={14} color={colors.ink} />
                    Try again
                  </Button>
                }
              />
            ) : (
              [0, 1, 2].map((i) => (
                <View key={i} style={[well(colors, dark), { height: 56, borderRadius: 14, opacity: 1 - i * 0.25 }]} />
              ))
            )
          ) : classes.length ? (
            (!allHolidayCancelled || showHolidayClasses) ? (
              rows.map((c) => (
                <View
                  key={c.id}
                  ref={(el) => {
                    if (el) rowRefs.current[c.id] = el;
                    else delete rowRefs.current[c.id];
                  }}
                  collapsable={false}
                  onLayout={(e) => {
                    rowYRef.current[c.id] = e.nativeEvent.layout.y;
                  }}
                >
                  <AttendanceClassRow
                    c={c}
                    future={off > 0}
                    readOnly={!isToday}
                    next={c.id === nextId}
                    onMark={pick}
                    onOpen={(x) => setDetailId(x.id)}
                    colors={colors}
                    advice={adviceFor(c)}
                  />
                </View>
              ))
            ) : null
          ) : dayHolidays.length === 0 ? (
            <FreeDayBanner isToday={isToday} isWeekend={isWeekendIso(iso)} label={off === 1 ? 'Tomorrow' : ''} />
          ) : null}
        </View>

        <Text style={{ fontSize: 12, color: colors.muted }}>
          {isToday ? (demo ? 'Tap ✓, ✕ or shield to mark a class.' : 'Tap the same mark again to clear it.') : 'Marking opens on the day itself.'}
        </Text>

        <DetailSheet c={detail} date={fmtLong(iso)} canMark={isToday} onPick={popPick} onClose={() => setDetailId(null)} advice={detail ? adviceFor(detail) : null} />

        <CalendarSheet
          open={calOpen}
          base={base}
          off={off}
          events={events}
          onPick={(o) => {
            go(o);
            setCalOpen(false);
          }}
          onClose={() => setCalOpen(false)}
        />
      </View>
    </GlassCard>
  );
}  