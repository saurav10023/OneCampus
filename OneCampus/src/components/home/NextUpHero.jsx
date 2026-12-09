import React from 'react';
import { Text, View } from 'react-native';
import { CalendarDays, Clock, MapPin } from 'lucide-react-native';
import { Card, LOOKAHEAD, Pill, StatRow, addDays, dayName, fmtShort, local, mins, toIso } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

export default function NextUpHero({ vm }) {
  const { colors } = useThemeTokens();
  const { today, att, official, target, days } = vm;
  const list = today?.classes || [];
  const next = today?.nextClass || list.find((c) => c.status === 'pending');
  const counted = list.filter((c) => c.status !== 'cancelled' && c.status !== 'not_counted');
  const done = counted.filter((c) => c.status !== 'pending').length;
  const toGo = counted.length - done;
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
  const accent = /^#[0-9a-f]{6}$/i.test(hero?.color || '') ? hero.color : colors.accent;
  const good = (att?.pct ?? 0) >= target;
  const nextId = next?.id;

  const stats = [
    { k: 'Attendance', v: att?.pct == null ? '–' : `${Math.round(att.pct)}%`, s: `target ${target}%`, color: good ? colors.okFg : colors.warnFg },
    { k: 'Marked', v: `${done}/${counted.length}`, s: toGo ? `${toGo} to go` : counted.length ? 'all done' : 'no classes' },
    { k: 'Updates', v: String(official.unread), s: official.joined ? 'unread' : 'not joined' },
  ];

  return (
    <Card style={{ padding: 18, gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pill
          dot={accent}
          bg={next ? colors.brandBg : colors.inset}
          fg={next ? colors.brandFg : colors.ink}
        >
          {next ? when : ahead ? `Next class, ${aheadLabel}` : "You're all done"}
        </Pill>
        {today?.date ? <Text style={{ fontSize: 12.5, color: colors.muted }}>{fmtShort(today.date)}</Text> : null}
      </View>

      <View style={{ gap: 10 }}>
        <Text style={{ fontSize: 26, fontWeight: '800', letterSpacing: -0.6, lineHeight: 31, color: colors.ink }}>
          {hero ? hero.name : 'No more classes today'}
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
          <Text style={{ fontSize: 14, color: colors.muted }}>Nothing scheduled in the next two weeks.</Text>
        )}
      </View>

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

      <StatRow items={stats} />
    </Card>
  );
}