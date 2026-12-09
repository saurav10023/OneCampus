import React from 'react';
import { Text, View } from 'react-native';
import { Bell, CalendarDays, CheckCheck, Clock, MapPin, Target } from 'lucide-react-native';
import { Glass, LOOKAHEAD, addDays, dayName, fmtShort, local, mins, toIso } from './Shared';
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
  const when = left == null || left <= 0 ? 'Up next today' : `Starts in ${left >= 60 ? `${Math.floor(left / 60)}h ${left % 60}m` : `${left} min`}`;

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

  const stats = [
    { k: 'Attendance', v: att?.pct == null ? '–' : `${Math.round(att.pct)}%`, s: `target ${target}%`, Icon: Target, vc: good ? colors.okFg : colors.warnFg },
    { k: 'Marked', v: `${done}/${counted.length}`, s: toGo ? `${toGo} to go` : counted.length ? 'all done' : 'no classes', Icon: CheckCheck, vc: colors.ink },
    { k: 'Updates', v: String(official.unread), s: official.joined ? 'unread' : 'not joined', Icon: Bell, vc: colors.ink },
  ];

  const nextId = next?.id;

  return (
    <Glass style={{ overflow: 'hidden', padding: 16, gap: 14, position: 'relative' }}>
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: accent }} />

      <View style={{ paddingLeft: 4 }}>
        <View
          style={{
            alignSelf: 'flex-start',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            borderRadius: 999,
            backgroundColor: next ? colors.brandBg : colors.inset,
            paddingHorizontal: 12,
            paddingVertical: 5,
          }}
        >
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: accent }} />
          <Text style={{ fontSize: 12, fontWeight: '600', color: next ? colors.brandFg : colors.ink }}>
            {next ? when : ahead ? `Next class, ${aheadLabel}` : "You're all done"}
          </Text>
        </View>

        <Text style={{ fontSize: 24, fontWeight: '700', letterSpacing: -0.4, color: colors.ink, marginTop: 10 }}>
          {hero ? hero.name : 'No more classes today'}
        </Text>

        {hero ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.inset, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Clock size={14} color={colors.muted} />
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink }}>
                {hero.start} to {hero.end}
              </Text>
            </View>
            {hero.room ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.inset, paddingHorizontal: 12, paddingVertical: 6 }}>
                <MapPin size={14} color={colors.muted} />
                <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink }}>{hero.room}</Text>
              </View>
            ) : null}
            {!next && ahead ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: colors.inset, paddingHorizontal: 12, paddingVertical: 6 }}>
                <CalendarDays size={14} color={colors.muted} />
                <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink }}>{fmtShort(ahead.date)}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <Text style={{ fontSize: 14, color: colors.muted, marginTop: 8 }}>Nothing scheduled in the next two weeks.</Text>
        )}

        {counted.length > 0 && (
          <View style={{ marginTop: 14 }}>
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
                return <View key={c.id} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: barColor }} />;
              })}
            </View>
            <Text style={{ fontSize: 12, color: colors.muted, marginTop: 6 }}>
              {done} of {counted.length} marked today{toGo ? `, ${toGo} to go` : ''}
            </Text>
          </View>
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: 8, paddingLeft: 4 }}>
        {stats.map(({ k, v, s, vc }) => (
          <View
            key={k}
            style={{
              flex: 1,
              borderRadius: 12,
              backgroundColor: colors.inset,
              paddingHorizontal: 8,
              paddingVertical: 10,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: '700', color: vc }}>{v}</Text>
            <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.body, marginTop: 4 }}>{k}</Text>
            <Text style={{ fontSize: 10.5, color: colors.muted, marginTop: 1 }}>{s}</Text>
          </View>
        ))}
      </View>
    </Glass>
  );
}
