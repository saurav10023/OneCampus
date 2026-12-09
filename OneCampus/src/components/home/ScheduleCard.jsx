import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BellRing, CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, Minus, RefreshCw, X } from 'lucide-react-native';
import { Badge, Button, Modal } from '@/components/Ui';
import { Link } from '@/lib/router';
import { Glass, MAX_OFF, addDays, dayName, fmtLong, fmtShort, local, toIso } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

const EVENT_TYPES = ['holiday', 'exam', 'quiz'];
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const MarkBtn = ({ on, kind, label, onPress, disabled, children }) => {
  const { colors } = useThemeTokens();
  const activeBg = { p: colors.okBtn, a: colors.badBtn, e: colors.infoBtn }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      style={{
        flex: 1,
        minHeight: 40,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: on ? activeBg : colors.line,
        backgroundColor: on ? activeBg : colors.surface,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        paddingHorizontal: 8,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      {children(on ? '#FFFFFF' : colors.muted)}
    </Pressable>
  );
};

const ClassRow = ({ c, next, onPick, readOnly }) => {
  const { colors } = useThemeTokens();
  const cancelled = c.status === 'cancelled';
  const locked = c.lock === 'outside_range' || c.lock === 'official_cancellation' || c.status === 'not_counted';

  return (
    <View
      style={{
        position: 'relative',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: next ? colors.brandLine : 'transparent',
        backgroundColor: next ? colors.brandBg : colors.inset,
        paddingLeft: 18,
        paddingRight: 12,
        paddingVertical: 10,
        gap: 10,
      }}
    >
      <View style={{ position: 'absolute', left: 8, top: 10, bottom: 10, width: 4, borderRadius: 2, backgroundColor: c.color }} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 48 }}>
          <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.ink }}>{c.start}</Text>
          <Text style={{ fontSize: 11.5, color: colors.muted }}>{c.end}</Text>
        </View>

        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 14,
              fontWeight: '600',
              color: colors.ink,
              textDecorationLine: cancelled ? 'line-through' : 'none',
              opacity: cancelled ? 0.6 : 1,
            }}
          >
            {c.name || c.code}
          </Text>
          <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted, textTransform: 'capitalize' }}>
            {[c.type, c.room].filter(Boolean).join(', ')}
          </Text>
          {(next || (cancelled && !locked && !readOnly)) && (
            <View style={{ marginTop: 4 }}>
              {next ? <Badge tone="brand">Up next</Badge> : <Badge tone="red">Cancelled</Badge>}
            </View>
          )}
        </View>
      </View>

      {readOnly ? (
        <View style={{ alignSelf: 'flex-start' }}>
          {cancelled ? <Badge tone="red">Cancelled</Badge> : <Badge tone="brand">Upcoming</Badge>}
        </View>
      ) : locked ? (
        <View style={{ alignSelf: 'flex-start' }}>
          <Badge tone={cancelled ? 'red' : 'amber'}>{cancelled ? 'Cancelled by CR' : 'Not counted'}</Badge>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <MarkBtn on={c.status === 'present'} kind="p" label={`Mark ${c.name} present`} onPress={() => onPick(c, 'present')}>
            {(col) => (
              <>
                <Check size={15} color={col} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: col }}>Present</Text>
              </>
            )}
          </MarkBtn>
          <MarkBtn on={c.status === 'absent'} kind="a" label={`Mark ${c.name} absent`} onPress={() => onPick(c, 'absent')}>
            {(col) => (
              <>
                <X size={15} color={col} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: col }}>Absent</Text>
              </>
            )}
          </MarkBtn>
          <MarkBtn on={c.status === 'excused'} kind="e" label={`Mark ${c.name} excused`} onPress={() => onPick(c, 'excused')}>
            {(col) => (
              <>
                <Minus size={15} color={col} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: col }}>Excused</Text>
              </>
            )}
          </MarkBtn>
        </View>
      )}
    </View>
  );
};

const CalendarSheet = ({ open, base, off, events, onPick, onClose }) => {
  const { colors } = useThemeTokens();
  const [view, setView] = useState(() => {
    const d = addDays(base, off);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  useEffect(() => {
    if (open) {
      const d = addDays(base, off);
      setView(new Date(d.getFullYear(), d.getMonth(), 1));
    }
  }, [open, base, off]);

  const y = view.getFullYear();
  const m = view.getMonth();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const dim = new Date(y, m + 1, 0).getDate();
  const offOf = (date) => Math.round((date - base) / 864e5);

  const firstOff = offOf(new Date(y, m, 1));
  const lastOff = offOf(new Date(y, m, dim));
  const canPrev = firstOff > 0;
  const canNext = lastOff < MAX_OFF;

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
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const title = `${MONTHS[m]} ${y}`;

  return (
    <Modal open={open} onClose={onClose} title="Pick a date">
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Pressable
            disabled={!canPrev}
            onPress={() => setView(new Date(y, m - 1, 1))}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.inset, alignItems: 'center', justifyContent: 'center', opacity: canPrev ? 1 : 0.35 }}
          >
            <ChevronLeft size={18} color={colors.ink} />
          </Pressable>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.ink }}>{title}</Text>
          <Pressable
            disabled={!canNext}
            onPress={() => setView(new Date(y, m + 1, 1))}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.inset, alignItems: 'center', justifyContent: 'center', opacity: canNext ? 1 : 0.35 }}
          >
            <ChevronRight size={18} color={colors.ink} />
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row' }}>
          {WEEKDAYS.map((w, i) => (
            <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 11.5, fontWeight: '600', color: colors.muted }}>
              {w}
            </Text>
          ))}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((d, i) => {
            if (d == null) return <View key={`b-${i}`} style={{ width: '14.285%', height: 44 }} />;
            const date = new Date(y, m, d);
            const o = offOf(date);
            const ok = o >= 0 && o <= MAX_OFF;
            const sel = o === off;
            return (
              <Pressable
                key={d}
                disabled={!ok}
                onPress={() => onPick(o)}
                style={{
                  width: '14.285%',
                  height: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  borderWidth: o === 0 && !sel ? 1 : 0,
                  borderColor: colors.brandRing,
                  backgroundColor: sel ? colors.accent : ok ? colors.inset : 'transparent',
                  opacity: ok ? 1 : 0.35,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: sel ? '#FFFFFF' : colors.ink }}>{d}</Text>
                <View style={{ width: 4, height: 4, borderRadius: 2, marginTop: 2, backgroundColor: marked.has(d) && ok ? (sel ? '#FFFFFF' : colors.warnSolid) : 'transparent' }} />
              </Pressable>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warnSolid }} />
            <Text style={{ fontSize: 11.5, color: colors.muted }}>Holiday, exam or quiz</Text>
          </View>
          <Button variant="glass" size="sm" disabled={off === 0} onPress={() => onPick(0)}>
            Jump to today
          </Button>
        </View>

        <Link
          to="/calendar"
          onPress={onClose}
          style={{
            height: 44,
            borderRadius: 12,
            backgroundColor: colors.accent,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          <CalendarRange size={16} color="#FFFFFF" />
          <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>Open full calendar</Text>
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
  const [status, setStatus] = useState({});
  const [cache, setCache] = useState({});
  const asked = useRef(new Set());
  const loadRef = useRef(onLoadDay);

  useEffect(() => {
    loadRef.current = onLoadDay;
  });

  const base = useMemo(() => local(today.date), [today.date]);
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
      .catch(() => {
        setStatus((s) => ({ ...s, [date]: 'failed' }));
      });
  }, []);

  useEffect(() => {
    if (demo) return;
    [iso, stripFirst].forEach((date) => {
      if (date !== today.date && !byDate[date] && !cache[date]) request(date);
    });
  }, [iso, stripFirst, byDate, cache, demo, today.date, request]);

  const classes = isToday ? today.classes : dayOf(iso)?.classes;
  const known = classes != null;
  const nextId = isToday ? today.nextClass?.id : null;
  const dayEvents = isToday
    ? today.events || []
    : (events || []).filter((e) => e.confirmed !== false && e.startDate <= iso && e.endDate >= iso && EVENT_TYPES.includes(e.type));

  const label = off === 0 ? 'Today' : off === 1 ? 'Tomorrow' : dayName(iso, 'long');
  const segIdx = Math.min(off, 2);
  const countOf = (o) => (o === 0 ? today.classes.length : dayOf(toIso(dateAt(o)))?.classes?.length);

  const go = (o) => {
    setAsk(null);
    setOff(Math.max(0, Math.min(MAX_OFF, o)));
  };
  const pick = (c, s) => (c.lock === 'cancelled_by_cause' ? setAsk({ c, s }) : onMark(c, s));
  const retry = () => {
    asked.current.delete(iso);
    request(iso);
  };

  const loadProblem = !known && (status[iso] === 'failed' || status[iso] === 'done');
  const strip = Array.from({ length: 7 }, (_, k) => stripStart + k).filter((o) => o <= MAX_OFF);

  const segs = [
    { k: 0, t: 'Today' },
    { k: 1, t: 'Tomorrow' },
    { k: 2, t: off >= 2 ? dayName(iso) : 'Next' },
  ];

  return (
    <Glass style={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 20, fontWeight: '700', color: colors.ink }}>{label}</Text>
          <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }}>{fmtLong(iso)}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {demo && isToday && <Badge tone="brand">Sample</Badge>}
          <Badge tone="brand">{known ? `${classes.length} ${classes.length === 1 ? 'class' : 'classes'}` : '…'}</Badge>
          <Pressable
            onPress={() => setCalOpen(true)}
            accessibilityLabel="Open calendar"
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CalendarDays size={18} color={colors.accentSoft} />
          </Pressable>
        </View>
      </View>

      <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable
          disabled={off === 0}
          onPress={() => go(off - 1)}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: off === 0 ? 0.35 : 1,
          }}
        >
          <ChevronLeft size={18} color={colors.ink} />
        </Pressable>

        <View style={{ flex: 1, flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: colors.inset }}>
          {segs.map((s) => {
            const on = segIdx === s.k;
            return (
              <Pressable
                key={s.k}
                onPress={() => go(s.k === 2 ? Math.max(off + 1, 2) : s.k)}
                style={{
                  flex: 1,
                  height: 36,
                  borderRadius: 999,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: on ? colors.surface : 'transparent',
                  borderWidth: on ? 1 : 0,
                  borderColor: colors.line,
                }}
              >
                <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: on ? '600' : '500', color: on ? colors.ink : colors.muted }}>
                  {s.t}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          disabled={off === MAX_OFF}
          onPress={() => go(off + 1)}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: off === MAX_OFF ? 0.35 : 1,
          }}
        >
          <ChevronRight size={18} color={colors.ink} />
        </Pressable>
      </View>

      <View style={{ marginTop: 10, flexDirection: 'row', gap: 4 }}>
        {strip.map((o) => {
          const d = dateAt(o);
          const on = o === off;
          const n = countOf(o);
          return (
            <Pressable
              key={o}
              onPress={() => go(o)}
              style={{
                flex: 1,
                minHeight: 54,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: on ? colors.accent : o === 0 ? colors.brandRing : colors.line,
                backgroundColor: on ? colors.accent : colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                paddingVertical: 6,
              }}
            >
              <Text style={{ fontSize: 11, color: on ? 'rgba(255,255,255,0.85)' : colors.muted }}>{dayName(toIso(d))}</Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: on ? '#FFFFFF' : colors.ink }}>{d.getDate()}</Text>
              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: n ? (on ? '#FFFFFF' : colors.brandDot) : 'transparent' }} />
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: 12, gap: 8 }}>
        {dayEvents.map((e) => (
          <View
            key={e.id}
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: colors.warnLine,
              backgroundColor: colors.warnBg,
              padding: 10,
            }}
          >
            <BellRing size={16} color={colors.warnIcon} style={{ marginTop: 2 }} />
            <Text style={{ flex: 1, fontSize: 12.5, color: colors.warnInk }}>
              <Text style={{ fontWeight: '700' }}>{e.title}</Text>
              {isToday ? (e.affectsClasses ? '. Affected classes are cancelled.' : '.') : e.type ? ` (${e.type}).` : '.'}
            </Text>
          </View>
        ))}

        {isToday && note ? (
          <View style={{ borderRadius: 12, borderWidth: 1, borderColor: colors.badLine, backgroundColor: colors.badBg, padding: 10 }}>
            <Text style={{ fontSize: 12.5, color: colors.badFg }}>{note}</Text>
          </View>
        ) : null}

        {isToday && ask && (
          <View style={{ borderRadius: 12, borderWidth: 1, borderColor: colors.brandLine, backgroundColor: colors.surface, padding: 12, gap: 10 }}>
            <Text style={{ fontSize: 13.5, color: colors.ink }}>
              <Text style={{ fontWeight: '700' }}>{ask.c.name}</Text> was cancelled by a holiday or class cancel. Mark it {ask.s} anyway?
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button size="sm" onPress={() => { onMark(ask.c, ask.s, true); setAsk(null); }}>
                Mark {ask.s}
              </Button>
              <Button size="sm" variant="glass" onPress={() => setAsk(null)}>
                Keep cancelled
              </Button>
            </View>
          </View>
        )}
      </View>

      <View style={{ marginTop: 10, gap: 8 }}>
        {!known ? (
          loadProblem ? (
            <View style={{ borderRadius: 12, backgroundColor: colors.inset, padding: 20, alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '600', color: colors.ink }}>Couldn't load {fmtShort(iso)}</Text>
              <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>
                {status[iso] === 'failed' ? 'Check your connection and try again.' : 'The request finished but no classes came back for this day.'}
              </Text>
              <Button size="sm" variant="glass" onPress={retry}>
                <RefreshCw size={14} color={colors.ink} />
                Try again
              </Button>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={{ height: 64, borderRadius: 12, backgroundColor: colors.inset, opacity: 1 - i * 0.2 }} />
              ))}
            </View>
          )
        ) : classes.length ? (
          classes.map((c) => <ClassRow key={c.id} c={c} next={c.id === nextId} onPick={pick} readOnly={!isToday} />)
        ) : (
          <View style={{ borderRadius: 12, backgroundColor: colors.inset, padding: 20, alignItems: 'center' }}>
            <Text style={{ fontSize: 14.5, fontWeight: '600', color: colors.ink }}>
              {isToday ? 'No classes today' : `No classes ${off === 1 ? 'tomorrow' : 'on ' + dayName(iso, 'long')}`}
            </Text>
            <Text style={{ fontSize: 13, color: colors.muted, marginTop: 4, textAlign: 'center' }}>
              {isToday && today.nextDay
                ? `Next classes: ${fmtLong(today.nextDay.date)}, ${today.nextDay.classCount} scheduled.`
                : 'Enjoy the free day.'}
            </Text>
          </View>
        )}
      </View>

      <Text style={{ fontSize: 11.5, color: colors.muted, marginTop: 10 }}>
        {isToday
          ? demo
            ? 'Tap a button and watch your attendance move.'
            : 'Tap the same button again to clear a mark.'
          : 'Marking opens on the day itself.'}
      </Text>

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
    </Glass>
  );
}
