import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BellRing, CalendarDays, CalendarRange, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react-native';
import { Badge, Button, Modal } from '@/components/Ui';
import AttendanceClassRow, { AdviceLine, STATUSES } from '@/components/AttendanceClassRow';
import { adviceOf } from '@/lib/attendance';
import { Link } from '@/lib/router';
import { GlassCard, glassSurface } from '@/components/Glass';
import { MAX_OFF, addDays, dayName, fmtLong, fmtShort, local, toIso } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;
const EVENT_TYPES = ['holiday', 'exam', 'quiz'];
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/* Dark mode: flat, sober glass — translucent fill + hairline, no glow or shadow */
const DARK = {
  fill: 'rgba(255,255,255,0.065)',
  press: 'rgba(255,255,255,0.10)',
  sel: 'rgba(255,255,255,0.13)',
  line: 'rgba(255,255,255,0.11)',
  selLine: 'rgba(255,255,255,0.20)',
  rim: 'rgba(255,255,255,0.20)',
  selRim: 'rgba(255,255,255,0.30)',
  today: 'rgba(255,255,255,0.35)',
  tint: 'rgba(0,0,0,0.22)',
};

/* Fused glass: faint fill, hairline edge, slightly lit top rim */
const flat = ({ pressed, selected } = {}) => ({
  backgroundColor: selected ? DARK.sel : pressed ? DARK.press : DARK.fill,
  borderWidth: HAIR,
  borderColor: selected ? DARK.selLine : DARK.line,
  borderTopColor: selected ? DARK.selRim : DARK.rim,
});

/* Recessed area: soft inset in light, flat glass in dark */
const well = (colors, dark, pressed) =>
  dark ? flat({ pressed }) : { backgroundColor: pressed ? colors.hover : colors.inset };

/* Selected day/date: accent in light, quiet raised glass in dark */
const selected = (colors, dark) => (dark ? flat({ selected: true }) : { backgroundColor: colors.accent });

/* Today marker ring when not selected */
const todayRing = (colors, dark) => ({ borderWidth: dark ? 1 : 1.5, borderColor: dark ? DARK.today : colors.ring });

const Divider = ({ dark, colors }) => (
  <View style={{ height: HAIR, backgroundColor: dark ? DARK.line : colors.line }} />
);

const RoundButton = ({ label, disabled, onPress, children }) => {
  const { dark } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        dark ? flat({ pressed }) : glassSurface(dark, { pressed, shadow: !disabled }),
        { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 },
        pressed && { transform: [{ scale: 0.96 }] },
      ]}
    >
      {children}
    </Pressable>
  );
};

const Notice = ({ tone, icon: Icon, children }) => {
  const { colors, dark } = useThemeTokens();
  const t = tone === 'bad'
    ? { line: colors.badLine, bg: colors.badBg, fg: colors.badFg, icon: colors.badIcon }
    : { line: colors.warnLine, bg: colors.warnBg, fg: colors.warnInk, icon: colors.warnIcon };
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 14, padding: 10, overflow: 'hidden' },
        dark ? flat() : { borderWidth: HAIR, borderColor: t.line, backgroundColor: t.bg },
      ]}
    >
      {/* dark: colour shows only as a thin accent bar + icon */}
      {dark ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: t.icon, opacity: 1 }} /> : null}
      {Icon ? <Icon size={16} color={t.icon} style={{ marginTop: 1, marginLeft: dark ? 2 : 0 }} /> : null}
      <Text style={{ flex: 1, fontSize: 13, lineHeight: 18, color: dark ? colors.body : t.fg }}>{children}</Text>
    </View>
  );
};

const Empty = ({ title, sub, action }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[well(colors, dark), { borderRadius: 14, padding: 16, alignItems: 'center', gap: 4 }]}>
      <Text style={{ fontSize: 14.5, fontWeight: '600', color: colors.ink }}>{title}</Text>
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
                  ? dark ? DARK.sel : (activeBg || tint)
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
    const set = new Set();
    (events || []).forEach((e) => {
      if (!e || e.confirmed === false || !EVENT_TYPES.includes(e.type) || !e.startDate || !e.endDate) return;
      for (let d = 1; d <= dim; d += 1) {
        const iso = toIso(new Date(y, m, d));
        if (e.startDate <= iso && e.endDate >= iso) set.add(d);
      }
    });
    return set;
  }, [events, y, m, dim]);

  const cells = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];
  const selFg = dark ? colors.ink : colors.onAccent;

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
            <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: colors.muted }}>{w}</Text>
          ))}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((d, i) => {
            if (d == null) return <View key={`b-${i}`} style={{ width: '14.285%', height: 44 }} />;
            const o = offOf(new Date(y, m, d));
            const ok = o >= 0 && o <= MAX_OFF;
            const sel = o === off;
            return (
              <View key={d} style={{ width: '14.285%', height: 44, padding: 2 }}>
                <Pressable
                  disabled={!ok}
                  onPress={() => onPick(o)}
                  accessibilityRole="button"
                  accessibilityLabel={`${d} ${MONTHS[m]}`}
                  accessibilityState={{ selected: sel, disabled: !ok }}
                  style={({ pressed }) => [
                    { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12, opacity: ok ? 1 : 0.3 },
                    sel ? selected(colors, dark) : pressed && well(colors, dark, true),
                    o === 0 && !sel && todayRing(colors, dark),
                  ]}
                >
                  <Text style={{ fontSize: 14, fontWeight: sel ? '700' : '500', color: sel ? selFg : colors.ink }}>{d}</Text>
                  <View
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: 2,
                      marginTop: 2,
                      opacity: 1,
                      backgroundColor: marked.has(d) && ok ? (sel && !dark ? selFg : colors.warnSolid) : 'transparent',
                    }}
                  />
                </Pressable>
              </View>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warnSolid, opacity: 1 }} />
            <Text style={{ flexShrink: 1, fontSize: 12, color: colors.muted }}>Holiday, exam or quiz</Text>
          </View>
          <Button variant="glass" size="sm" disabled={off === 0} onPress={() => onPick(0)}>Jump to today</Button>
        </View>

        <Link
          to="/calendar"
          onPress={onClose}
          accessibilityRole="link"
          style={[
            { height: 46, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
            dark ? flat({ selected: true }) : { backgroundColor: colors.accent },
          ]}
        >
          <CalendarRange size={16} color={dark ? colors.brandFg : colors.onAccent} />
          <Text style={{ fontSize: 14, fontWeight: '700', color: dark ? colors.ink : colors.onAccent }}>Open full calendar</Text>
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
  const nextId = isToday ? today?.nextClass?.id : null;
  const dayEvents = isToday
    ? today?.events || []
    : (events || []).filter((e) => e && e.confirmed !== false && e.startDate <= iso && e.endDate >= iso && EVENT_TYPES.includes(e.type));

  const label = off === 0 ? 'Today' : off === 1 ? 'Tomorrow' : dayName(iso, 'long');
  const countOf = (o) => (o === 0 ? todayClasses.length : dayOf(toIso(dateAt(o)))?.classes?.length);
  const countText = known ? `${classes.length} ${classes.length === 1 ? 'class' : 'classes'}` : 'Loading';

  const go = (o) => {
    setAsk(null);
    setDetailId(null);
    setOff(Math.max(0, Math.min(MAX_OFF, o)));
  };
  const pick = (c, s) => (c.lock === 'cancelled_by_cause' ? setAsk({ c, s }) : onMark(c, s));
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
  const onFg = dark ? colors.ink : colors.onAccent;

  return (
    <GlassCard radius={22}>
      <View style={{ borderRadius: 22, overflow: 'hidden', padding: 16, gap: 14 }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 110 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 20, fontWeight: '700', letterSpacing: -0.5, color: colors.ink }}>{label}</Text>
              {demo && isToday ? <Badge tone="brand">Sample</Badge> : null}
            </View>
            <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>
              {fmtLong(iso)} · {countText}
            </Text>
          </View>
          {!isToday && (
            <Pressable
              onPress={() => go(0)}
              accessibilityRole="button"
              accessibilityLabel="Back to today"
              style={({ pressed }) => [
                dark ? flat({ pressed, selected: true }) : [glassSurface(dark, { strong: true, pressed, shadow: false }), { backgroundColor: colors.brandBg }],
                { height: 38, paddingHorizontal: 12, borderRadius: 19, justifyContent: 'center' },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: dark ? colors.ink : colors.brandFg }}>Today</Text>
            </Pressable>
          )}
          <RoundButton disabled={off === 0} label="Previous day" onPress={() => go(off - 1)}>
            <ChevronLeft size={18} color={colors.ink} />
          </RoundButton>
          <RoundButton disabled={off === MAX_OFF} label="Next day" onPress={() => go(off + 1)}>
            <ChevronRight size={18} color={colors.ink} />
          </RoundButton>
          <RoundButton label="Open calendar" onPress={() => setCalOpen(true)}>
            <CalendarDays size={17} color={dark ? colors.body : colors.brandFg} />
          </RoundButton>
        </View>

        {/* Week strip */}
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {strip.map((o) => {
            const d = dateAt(o);
            const on = o === off;
            return (
              <Pressable
                key={o}
                onPress={() => go(o)}
                accessibilityRole="button"
                accessibilityLabel={fmtShort(toIso(d))}
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [
                  on ? selected(colors, dark) : well(colors, dark, pressed),
                  { flex: 1, minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 1 },
                  o === 0 && !on && todayRing(colors, dark),
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '600', color: on ? onFg : colors.muted }}>{dayName(toIso(d))}</Text>
                <Text style={{ fontSize: 16, fontWeight: on ? '700' : '600', color: on ? onFg : colors.ink }}>{d.getDate()}</Text>
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    opacity: 1,
                    backgroundColor: countOf(o) ? (on && !dark ? onFg : colors.brandDot) : 'transparent',
                  }}
                />
              </Pressable>
            );
          })}
        </View>

        {/* Notices */}
        {showNotices ? (
          <View style={{ gap: 8 }}>
            {dayEvents.map((e) => (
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
        <View style={{ gap: 8 }}>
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
            classes.map((c) => (
              <AttendanceClassRow
                key={c.id}
                c={c}
                future={off > 0}
                readOnly={!isToday}
                next={c.id === nextId}
                onMark={pick}
                onOpen={(x) => setDetailId(x.id)}
                colors={colors}
                advice={adviceFor(c)}
              />
            ))
          ) : (
            <Empty
              title={isToday ? 'No classes today' : `No classes ${off === 1 ? 'tomorrow' : 'on ' + dayName(iso, 'long')}`}
              sub={isToday && today?.nextDay ? `Next classes: ${fmtLong(today.nextDay.date)}, ${today.nextDay.classCount} scheduled.` : 'Enjoy the free day.'}
            />
          )}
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