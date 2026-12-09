import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BellRing, CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, Minus, RefreshCw, X } from 'lucide-react-native';
import { Badge, Button, Modal } from '@/components/Ui';
import { Link } from '@/lib/router';
import { Card, IconButton, MAX_OFF, addDays, dayName, fmtLong, fmtShort, local, toIso } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;
const EVENT_TYPES = ['holiday', 'exam', 'quiz'];
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MARKS = [
  ['present', 'Present', Check, 'okBtn'],
  ['absent', 'Absent', X, 'badBtn'],
  ['excused', 'Excused', Minus, 'infoBtn'],
];

const Notice = ({ tone, icon: Icon, children }) => {
  const { colors } = useThemeTokens();
  const t = tone === 'bad'
    ? { line: colors.badLine, bg: colors.badBg, fg: colors.badFg, icon: colors.badIcon }
    : { line: colors.warnLine, bg: colors.warnBg, fg: colors.warnInk, icon: colors.warnIcon };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 14, borderWidth: HAIR, borderColor: t.line, backgroundColor: t.bg, padding: 10 }}>
      {Icon ? <Icon size={16} color={t.icon} style={{ marginTop: 1 }} /> : null}
      <Text style={{ flex: 1, fontSize: 13, lineHeight: 18, color: t.fg }}>{children}</Text>
    </View>
  );
};

const Empty = ({ title, sub, action }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ borderRadius: 14, backgroundColor: colors.inset, padding: 16, alignItems: 'center', gap: 4 }}>
      <Text style={{ fontSize: 14.5, fontWeight: '600', color: colors.ink }}>{title}</Text>
      <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>{sub}</Text>
      {action}
    </View>
  );
};

const ClassRow = ({ c, next, onPick, onOpen, readOnly }) => {
  const { colors } = useThemeTokens();
  const cancelled = c.status === 'cancelled';
  const locked = c.lock === 'outside_range' || c.lock === 'official_cancellation' || c.status === 'not_counted';
  const canMark = !readOnly && !locked;

  let badge = null;
  if (readOnly) badge = cancelled ? ['red', 'Cancelled'] : ['brand', 'Upcoming'];
  else if (locked) badge = cancelled ? ['red', 'Cancelled by CR'] : ['amber', 'Not counted'];
  else if (cancelled) badge = ['red', 'Cancelled'];
  else if (next) badge = ['brand', 'Up next'];

  const rest = [c.type, c.room].filter(Boolean).join(', ');

  return (
    <View
      style={{
        flexDirection: 'row',
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: HAIR,
        borderColor: next ? colors.brandLine : 'transparent',
        backgroundColor: next ? colors.brandBg : colors.inset,
      }}
    >
      <View style={{ width: 3, backgroundColor: c.color }} />
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 }}>
        <Pressable
          onPress={() => onOpen(c)}
          accessibilityRole="button"
          accessibilityLabel={`${c.name || c.code} details`}
          style={({ pressed }) => ({ flex: 1, gap: 2, opacity: pressed ? 0.6 : 1 })}
        >
          <Text
            numberOfLines={1}
            style={{
              fontSize: 14.5,
              fontWeight: '600',
              color: colors.ink,
              textDecorationLine: cancelled ? 'line-through' : 'none',
              opacity: cancelled ? 0.6 : 1,
            }}
          >
            {c.name || c.code}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 12, color: colors.muted, textTransform: 'capitalize' }}>
              <Text style={{ fontWeight: '700', color: colors.ink }}>{c.start}</Text>
              {` to ${c.end}${rest ? ` · ${rest}` : ''}`}
            </Text>
            {badge ? <Badge tone={badge[0]}>{badge[1]}</Badge> : null}
          </View>
        </Pressable>

        {canMark ? (
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {MARKS.map(([status, text, Icon, tint]) => {
              const on = c.status === status;
              return (
                <Pressable
                  key={status}
                  onPress={() => onPick(c, status)}
                  hitSlop={2}
                  accessibilityRole="button"
                  accessibilityLabel={`Mark ${c.name} ${text.toLowerCase()}`}
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => ({
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: on ? 0 : HAIR,
                    borderColor: colors.line,
                    backgroundColor: on ? colors[tint] : pressed ? colors.line : colors.surface,
                  })}
                >
                  <Icon size={17} color={on ? '#FFFFFF' : colors.body} />
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
};

const statusText = (c) =>
  ({ present: 'Present', absent: 'Absent', excused: 'Excused', cancelled: 'Cancelled', not_counted: 'Not counted' }[c.status] || 'Not marked');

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

const DetailSheet = ({ c, date, canMark, onPick, onClose }) => {
  const { colors } = useThemeTokens();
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
      ]
    : [];
  return (
    <Modal open={!!c} onClose={onClose} title={c ? c.name || c.code : ''}>
      {c ? (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color }} />
            <Text style={{ fontSize: 13, color: colors.muted }}>Subject details</Text>
          </View>
          <View style={{ borderRadius: 14, backgroundColor: colors.inset, paddingHorizontal: 14 }}>
            {rows.map(([k, v], i) => (
              <View key={k} style={{ borderTopWidth: i ? HAIR : 0, borderTopColor: colors.line }}>
                <DetailRow label={k} value={v} />
              </View>
            ))}
          </View>
          {canMark && !locked ? (
            <View style={{ flexDirection: 'row', height: 46, borderRadius: 14, overflow: 'hidden', borderWidth: HAIR, borderColor: colors.line, backgroundColor: colors.surface }}>
              {MARKS.map(([status, text, Icon, tint], i) => {
                const on = c.status === status;
                const fg = on ? '#FFFFFF' : colors.body;
                return (
                  <Pressable
                    key={status}
                    onPress={() => onPick(c, status)}
                    accessibilityRole="button"
                    accessibilityLabel={`Mark ${c.name} ${text.toLowerCase()}`}
                    accessibilityState={{ selected: on }}
                    style={({ pressed }) => ({
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      borderLeftWidth: i ? HAIR : 0,
                      borderLeftColor: colors.line,
                      backgroundColor: on ? colors[tint] : pressed ? colors.line : 'transparent',
                    })}
                  >
                    <Icon size={15} color={fg} />
                    <Text style={{ fontSize: 13, fontWeight: '600', color: fg }}>{text}</Text>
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
  const { colors } = useThemeTokens();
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
      if (e.confirmed === false || !EVENT_TYPES.includes(e.type)) return;
      for (let d = 1; d <= dim; d += 1) {
        const iso = toIso(new Date(y, m, d));
        if (e.startDate <= iso && e.endDate >= iso) set.add(d);
      }
    });
    return set;
  }, [events, y, m, dim]);

  const cells = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];

  return (
    <Modal open={open} onClose={onClose} title="Pick a date">
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconButton size={40} disabled={!canPrev} label="Previous month" onPress={() => setView(new Date(y, m - 1, 1))}>
            <ChevronLeft size={18} color={colors.ink} />
          </IconButton>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>{`${MONTHS[m]} ${y}`}</Text>
          <IconButton size={40} disabled={!canNext} label="Next month" onPress={() => setView(new Date(y, m + 1, 1))}>
            <ChevronRight size={18} color={colors.ink} />
          </IconButton>
        </View>

        <View style={{ flexDirection: 'row' }}>
          {WEEKDAYS.map((w, i) => (
            <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: colors.muted }}>{w}</Text>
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
                  style={({ pressed }) => ({
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    borderWidth: o === 0 && !sel ? 1.5 : 0,
                    borderColor: colors.brandRing,
                    backgroundColor: sel ? colors.accent : pressed ? colors.inset : 'transparent',
                    opacity: ok ? 1 : 0.3,
                  })}
                >
                  <Text style={{ fontSize: 14, fontWeight: '600', color: sel ? '#FFFFFF' : colors.ink }}>{d}</Text>
                  <View
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: 2,
                      marginTop: 2,
                      backgroundColor: marked.has(d) && ok ? (sel ? '#FFFFFF' : colors.warnSolid) : 'transparent',
                    }}
                  />
                </Pressable>
              </View>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warnSolid }} />
            <Text style={{ fontSize: 12, color: colors.muted }}>Holiday, exam or quiz</Text>
          </View>
          <Button variant="glass" size="sm" disabled={off === 0} onPress={() => onPick(0)}>Jump to today</Button>
        </View>

        <Link
          to="/calendar"
          onPress={onClose}
          accessibilityRole="link"
          style={{ height: 48, borderRadius: 14, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
        >
          <CalendarRange size={16} color="#FFFFFF" />
          <Text style={{ fontSize: 14.5, fontWeight: '600', color: '#FFFFFF' }}>Open full calendar</Text>
        </Link>
      </View>
    </Modal>
  );
};

export default function ScheduleCard({ today, days, events, note, onMark, onLoadDay, demo }) {
  const { colors } = useThemeTokens();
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

  const classes = isToday ? today.classes : dayOf(iso)?.classes;
  const known = classes != null;
  const nextId = isToday ? today.nextClass?.id : null;
  const dayEvents = isToday
    ? today.events || []
    : (events || []).filter((e) => e.confirmed !== false && e.startDate <= iso && e.endDate >= iso && EVENT_TYPES.includes(e.type));

  const label = off === 0 ? 'Today' : off === 1 ? 'Tomorrow' : dayName(iso, 'long');
  const countOf = (o) => (o === 0 ? today.classes.length : dayOf(toIso(dateAt(o)))?.classes?.length);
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

  return (
    <Card style={{ padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 20, fontWeight: '800', letterSpacing: -0.5, color: colors.ink }}>{label}</Text>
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
            style={({ pressed }) => ({
              height: 40,
              paddingHorizontal: 12,
              borderRadius: 12,
              justifyContent: 'center',
              backgroundColor: pressed ? colors.line : colors.brandBg,
            })}
          >
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.brandFg }}>Today</Text>
          </Pressable>
        )}
        <IconButton size={40} disabled={off === 0} label="Previous day" onPress={() => go(off - 1)}>
          <ChevronLeft size={18} color={colors.ink} />
        </IconButton>
        <IconButton size={40} disabled={off === MAX_OFF} label="Next day" onPress={() => go(off + 1)}>
          <ChevronRight size={18} color={colors.ink} />
        </IconButton>
        <IconButton size={40} label="Open calendar" onPress={() => setCalOpen(true)}>
          <CalendarDays size={18} color={colors.accentSoft} />
        </IconButton>
      </View>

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
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 48,
                borderRadius: 12,
                borderWidth: o === 0 && !on ? 1.5 : 0,
                borderColor: colors.brandRing,
                backgroundColor: on ? colors.accent : pressed ? colors.line : colors.inset,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1,
              })}
            >
              <Text style={{ fontSize: 11, fontWeight: '600', color: on ? 'rgba(255,255,255,0.85)' : colors.muted }}>
                {dayName(toIso(d))}
              </Text>
              <Text style={{ fontSize: 16, fontWeight: '700', color: on ? '#FFFFFF' : colors.ink }}>{d.getDate()}</Text>
              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: countOf(o) ? (on ? '#FFFFFF' : colors.brandDot) : 'transparent' }} />
            </Pressable>
          );
        })}
      </View>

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
            <View style={{ borderRadius: 14, borderWidth: HAIR, borderColor: colors.brandLine, backgroundColor: colors.surface, padding: 14, gap: 12 }}>
              <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.ink }}>
                <Text style={{ fontWeight: '700' }}>{ask.c.name}</Text> was cancelled by a holiday or class cancel. Mark it {ask.s} anyway?
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button size="sm" onPress={() => { onMark(ask.c, ask.s, true); setAsk(null); }}>Mark {ask.s}</Button>
                <Button size="sm" variant="glass" onPress={() => setAsk(null)}>Keep cancelled</Button>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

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
              <View key={i} style={{ height: 56, borderRadius: 14, backgroundColor: colors.inset, opacity: 1 - i * 0.25 }} />
            ))
          )
        ) : classes.length ? (
          classes.map((c) => <ClassRow key={c.id} c={c} next={c.id === nextId} onPick={pick} onOpen={(x) => setDetailId(x.id)} readOnly={!isToday} />)
        ) : (
          <Empty
            title={isToday ? 'No classes today' : `No classes ${off === 1 ? 'tomorrow' : 'on ' + dayName(iso, 'long')}`}
            sub={isToday && today.nextDay ? `Next classes: ${fmtLong(today.nextDay.date)}, ${today.nextDay.classCount} scheduled.` : 'Enjoy the free day.'}
          />
        )}
      </View>

      <Text style={{ fontSize: 12, color: colors.muted }}>
        {isToday ? (demo ? 'Tap ✓ ✕ or – to mark a class.' : 'Tap the same mark again to clear it.') : 'Marking opens on the day itself.'}
      </Text>

      <DetailSheet c={detail} date={fmtLong(iso)} canMark={isToday} onPick={popPick} onClose={() => setDetailId(null)} />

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
    </Card>
  );
}