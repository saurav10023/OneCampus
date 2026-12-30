import React, { useContext, useState } from 'react';
import { LayoutAnimation, Platform, Pressable, Text, UIManager, View } from 'react-native';
import { AlertTriangle, CalendarDays, Check, CheckCircle2, ChevronDown, Clock, Coffee, MapPin, ShieldCheck, Sun, XCircle } from 'lucide-react-native';
import { AuthContext } from '@/context/AuthContext';
import { collectDayHolidays, isWeekendIso } from '@/components/HolidayBanner';
import { Card, LOOKAHEAD, Pill, StatRow, addDays, dayName, fmtShort, local, mins, toIso } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const CLOSE = 3; // within 3 points above target = at risk (yellow)
const animate = () => LayoutAnimation.configureNext(LayoutAnimation.create(170, 'easeInEaseOut', 'opacity'));

/* Classify each subject on its own (never overall attendance) */
const classify = (list, fallbackTarget) =>
  list
    .filter((s) => (s.held ?? 0) > 0)
    .map((s) => {
      s = { ...s, att: s.att ?? s.attended ?? 0, code: s.code || s.name, key: String(s.id ?? s.code ?? s.name) };
      const pct = s.pct ?? (s.att / s.held) * 100;
      const t = Number(s.target ?? fallbackTarget ?? 75);
      if (pct < t) {
        const need = t >= 100 ? null : Math.ceil((t * s.held - 100 * s.att) / (100 - t));
        return { ...s, pct, t, level: 'critical', tip: need != null ? `Attend the next ${need} class${need === 1 ? '' : 'es'} in a row` : 'Target cannot be reached' };
      }
      const spare = Math.floor((100 * s.att) / t - s.held); // classes that can be missed right now
      if (pct - t < CLOSE || spare === 0) {
        return { ...s, pct, t, level: 'risk', tip: spare === 0 ? "Don't skip the next class" : `Only ${spare} skip${spare === 1 ? '' : 's'} left` };
      }
      return { ...s, pct, t, level: 'ok', tip: `${spare} skips to spare` };
    })
    .sort((a, b) => ({ critical: 0, risk: 1, ok: 2 })[a.level] - ({ critical: 0, risk: 1, ok: 2 })[b.level] || a.pct - a.t - (b.pct - b.t));

/* ───────── Collapsible "needs attention" tab ───────── */
const AttentionTab = ({ subjects = [], target, defaultOpen = false }) => {
  const { colors } = useThemeTokens();
  const [open, setOpen] = useState(defaultOpen);

  const red = { fg: colors.badFg, bg: colors.badBg, line: colors.badLine, solid: colors.badSolid };
  const yellow = { fg: colors.warnFg, bg: colors.warnBg, line: colors.warnLine, solid: colors.warnSolid };
  const green = { fg: colors.okFg, bg: colors.okBg, line: colors.okLine, solid: colors.okSolid };
  const toneOf = (lvl) => (lvl === 'critical' ? red : lvl === 'risk' ? yellow : green);

  const list = classify(subjects, target);
  const critical = list.filter((s) => s.level === 'critical');
  const risk = list.filter((s) => s.level === 'risk');
  const ok = list.filter((s) => s.level === 'ok');
  const flagged = [...critical, ...risk];
  const allGood = list.length > 0 && !flagged.length;
  if (!list.length) return null;

  const head = critical.length ? red : risk.length ? yellow : green;
  const HeadIcon = critical.length ? XCircle : risk.length ? AlertTriangle : ShieldCheck;
  const title = allGood ? 'All subjects on track' : 'Needs attention';
  const sub = allGood
    ? `${list.length} of ${list.length} above target`
    : [critical.length && `${critical.length} critical`, risk.length && `${risk.length} at risk`].filter(Boolean).join(' · ');

  return (
    <View style={{ borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: head.line, backgroundColor: head.bg }}>
      {/* Header: tap to expand. Critical subjects are visible even when collapsed. */}
      <Pressable
        onPress={() => {
          animate();
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${sub}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({ padding: 12, gap: 10, opacity: pressed ? 0.85 : 1 })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: head.solid }}>
            <HeadIcon size={17} color={head === red ? '#FFFFFF' : '#111113'} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 14.5, fontWeight: '800', letterSpacing: -0.2, color: head.fg }}>{title}</Text>
            <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: head.fg }}>{sub}</Text>
          </View>
          <ChevronDown size={18} color={head.fg} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
        </View>

        {/* At-a-glance pills: red = critical, yellow = at risk */}
        {!allGood && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {flagged.map((s) => {
              const t = toneOf(s.level);
              const isRed = s.level === 'critical';
              return (
                <View
                  key={s.key}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    minHeight: 30,
                    paddingLeft: 8,
                    paddingRight: 10,
                    paddingVertical: 4,
                    borderRadius: 15,
                    borderWidth: 1,
                    borderColor: isRed ? colors.badLine : t.solid,
                    backgroundColor: isRed ? colors.badBg : colors.surface,
                  }}
                >
                  {isRed ? <XCircle size={14} color={colors.badIcon} /> : <AlertTriangle size={14} color={colors.warnIcon} />}
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: t.fg }}>{s.code}</Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: t.fg }}>{Math.round(s.pct)}%</Text>
                </View>
              );
            })}
          </View>
        )}
      </Pressable>

      {/* Expanded details */}
      {open && (
        <View style={{ paddingHorizontal: 10, paddingBottom: 10, gap: 6 }}>
          {allGood ? (
            <View style={{ alignItems: 'center', gap: 4, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surface }}>
              <CheckCircle2 size={30} color={green.solid} />
              <Text style={{ fontSize: 15, fontWeight: '800', color: green.fg, marginTop: 2 }}>You're on track everywhere</Text>
              <Text style={{ fontSize: 12.5, textAlign: 'center', color: colors.body }}>Every subject is comfortably above its target. Keep it up.</Text>
            </View>
          ) : null}

          {(allGood ? ok : flagged).map((s) => {
            const t = toneOf(s.level);
            return (
              <View key={s.key} style={{ flexDirection: 'row', borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface }}>
                <View style={{ width: 4, backgroundColor: t.solid }} />
                <View style={{ flex: 1, minWidth: 0, paddingVertical: 9, paddingHorizontal: 10, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '700', color: colors.ink }}>{s.name || s.code}</Text>
                      <Text numberOfLines={1} style={{ fontSize: 11.5, color: colors.muted }}>
                        {s.att}/{s.held} attended · target {s.t}%
                      </Text>
                    </View>
                    <Text style={{ fontSize: 18, fontWeight: '800', letterSpacing: -0.4, color: t.fg }}>{Math.round(s.pct)}%</Text>
                  </View>
                  <View style={{ height: 5, borderRadius: 999, overflow: 'hidden', justifyContent: 'center', backgroundColor: colors.track || colors.line }}>
                    <View style={{ width: `${Math.min(100, s.pct)}%`, height: '100%', borderRadius: 999, backgroundColor: t.solid }} />
                    <View style={{ position: 'absolute', left: `${Math.max(0, Math.min(100, s.t))}%`, top: -3, bottom: -3, width: 2, marginLeft: -1, borderRadius: 1, backgroundColor: colors.tickStrong || colors.ink }} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ paddingHorizontal: 7, minHeight: 18, borderRadius: 9, justifyContent: 'center', backgroundColor: t.bg }}>
                      <Text style={{ fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5, color: t.fg }}>
                        {s.level === 'critical' ? 'CRITICAL' : s.level === 'risk' ? 'AT RISK' : 'ON TRACK'}
                      </Text>
                    </View>
                    <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: '600', color: colors.body }}>{s.tip}</Text>
                  </View>
                </View>
              </View>
            );
          })}

          {!allGood && ok.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <Text style={{ fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: colors.muted }}>ON TRACK</Text>
              {ok.map((s) => (
                <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 24, paddingHorizontal: 8, borderRadius: 12, backgroundColor: colors.surface }}>
                  <Check size={11} color={green.solid} />
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.body }}>{s.code}</Text>
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: green.fg }}>{Math.round(s.pct)}%</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
};


export default function NextUpHero({ vm }) {
  const user = useContext(AuthContext)?.user;
  const isGeneral = !vm?.demo && user?.campusMode === 'general';
  const { colors, dark } = useThemeTokens();
  const { today, att, official, target, days, events = [] } = vm;
  const list = today?.classes || [];
  const next = today?.nextClass || list.find((c) => c.status === 'pending');
  const counted = list.filter((c) => c.status !== 'cancelled' && c.status !== 'not_counted');
  const done = counted.filter((c) => c.status !== 'pending').length;
  const toGo = counted.length - done;
  const todayHolidays = collectDayHolidays(events, today?.date || '', list);
  const isHolidayToday = !next && counted.length === 0 && todayHolidays.length > 0;
  const isFreeDayToday = !next && counted.length === 0 && !isHolidayToday;
  const left = next && today?.now ? mins(next.start) - mins(today.now) : null;
  const when =
    left == null || left <= 0
      ? 'Up next today'
      : `Starts in ${left >= 60 ? `${Math.floor(left / 60)}h ${left % 60}m` : `${left} min`}`;

  let ahead = null;
  if (!next && today?.date && days?.length) {
    const base = local(today.date);
    for (let o = 1; o <= LOOKAHEAD && !ahead; o++) {
      const d = days.find((x) => x.date === toIso(addDays(base, o)));
      const c = d?.classes?.find((x) => x.status !== 'cancelled' && x.status !== 'not_counted');
      if (c) ahead = { c, o, date: d.date };
    }
  }
  const aheadLabel = ahead ? (ahead.o === 1 ? 'Tomorrow' : dayName(ahead.date, 'long')) : '';
  const hero = next || ahead?.c;
  const accent = isHolidayToday
    ? '#F59E0B'
    : isFreeDayToday && !ahead
      ? '#0EA5E9'
      : /^#[0-9a-f]{6}$/i.test(hero?.color || '')
        ? hero.color
        : colors.accent;
  const good = (att?.pct ?? 0) >= target;
  const nextId = next?.id;

  const stats = [
    { k: 'Attendance', v: att?.pct == null ? '–' : `${Math.round(att.pct)}%`, s: `target ${target}%`, color: good ? colors.okFg : colors.warnFg },
    { k: 'Marked', v: `${done}/${counted.length}`, s: toGo ? `${toGo} to go` : counted.length ? 'all done' : 'no classes' },
    isGeneral
      ? { k: 'Classes', v: `${att?.att ?? 0}/${att?.held ?? 0}`, s: 'attended' }
      : { k: 'Updates', v: String(official.unread), s: official.joined ? 'unread' : 'not joined' },
  ];

  return (
    <Card style={{ padding: 18, gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        {isHolidayToday ? (
          <Pill
            icon={Sun}
            iconColor={dark ? '#FCD34D' : '#B45309'}
            bg={dark ? 'rgba(245,158,11,0.18)' : 'rgba(245,158,11,0.14)'}
            fg={dark ? '#FCD34D' : '#B45309'}
            style={{ flexShrink: 1 }}
          >
            {todayHolidays.every((h) => h.type === 'break') ? 'Academic break today' : 'Holiday today'}
          </Pill>
        ) : isFreeDayToday ? (
          <Pill
            icon={Coffee}
            iconColor={dark ? '#7DD3FC' : '#0369A1'}
            bg={dark ? 'rgba(14,165,233,0.16)' : 'rgba(14,165,233,0.12)'}
            fg={dark ? '#7DD3FC' : '#0369A1'}
            style={{ flexShrink: 1 }}
          >
            {isWeekendIso(today?.date) ? 'Weekend · No classes today' : 'Free day · No classes today'}
          </Pill>
        ) : (
          <Pill
            dot={accent}
            bg={next ? colors.brandBg : colors.inset}
            fg={next ? colors.brandFg : colors.ink}
            style={{ flexShrink: 1 }}
          >
            {next ? when : ahead ? `Next class, ${aheadLabel}` : "You're all done"}
          </Pill>
        )}
        {today?.date ? <Text style={{ fontSize: 12.5, color: colors.muted }}>{fmtShort(today.date)}</Text> : null}
      </View>

      {isHolidayToday ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 24, fontWeight: '800', letterSpacing: -0.5, lineHeight: 29, color: colors.ink }}>
            {todayHolidays.map((h) => h.title).filter(Boolean).join(' · ') || 'Holiday'}
          </Text>
          <Text style={{ fontSize: 13.5, color: colors.body }}>
            No regular classes count against your attendance today.
          </Text>
          {ahead ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Pill icon={CalendarDays} iconColor={colors.muted}>
                Next: {ahead.c.name} · {aheadLabel} {ahead.c.start}
              </Pill>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 26, fontWeight: '800', letterSpacing: -0.6, lineHeight: 31, color: colors.ink }}>
            {hero ? hero.name : 'No classes today'}
          </Text>

          {hero ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Pill icon={Clock} iconColor={colors.muted}>
                {hero.start} to {hero.end}
              </Pill>
              {hero.room ? (
                <Pill icon={MapPin} iconColor={colors.muted}>
                  {hero.room}
                </Pill>
              ) : null}
              {!next && ahead ? (
                <Pill icon={CalendarDays} iconColor={colors.muted}>
                  {fmtShort(ahead.date)}
                </Pill>
              ) : null}
            </View>
          ) : (
            <Text style={{ fontSize: 14, color: colors.muted }}>
              {isWeekendIso(today?.date)
                ? 'Enjoy your weekend — nothing scheduled on your timetable.'
                : 'Nothing scheduled in the next two weeks.'}
            </Text>
          )}
        </View>
      )}

      {counted.length > 0 && (
        <View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {counted.map((c) => {
              const barColor =
                c.status === 'pending'
                  ? c.id === nextId
                    ? accent
                    : colors.line
                  : c.status === 'absent'
                    ? colors.badSolid
                    : c.status === 'excused'
                      ? colors.infoSolid
                      : colors.okSolid;
              return <View key={c.id} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: barColor }} />;
            })}
          </View>
          <Text style={{ fontSize: 12, color: colors.muted, marginTop: 8 }}>
            {done} of {counted.length} marked today{toGo ? `, ${toGo} to go` : ''}
          </Text>
        </View>
      )}

      <AttentionTab subjects={att?.subjects || []} target={target} />

      <StatRow items={stats} />
    </Card>
  );
}