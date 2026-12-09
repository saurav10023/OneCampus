import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check, CheckCheck, X } from 'lucide-react-native';
import { Badge } from '@/components/Ui';
import { Link } from '@/lib/router';
import { Card, ROUTES, Title, dayName, fmtLong, fmtShort, local, tone } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';

const Mark = ({ st }) => {
  const { colors } = useThemeTokens();
  if (st === 'present') return <Check size={14} color={colors.okIcon} />;
  if (st === 'absent') return <X size={14} color={colors.badIcon} />;
  return null;
};

export function WeekCard({ week, demo }) {
  const { colors } = useThemeTokens();
  const [sel, setSel] = useState(() => (week.find((d) => d.isToday) || week[0]).date);
  const day = week.find((d) => d.date === sel) || week[0];

  return (
    <Card style={{ padding: 16 }}>
      <Title
        right={
          !demo && (
            <Link to={ROUTES.attendance}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.accentSoft }}>Timetable</Text>
            </Link>
          )
        }
      >
        This week
      </Title>

      <View style={{ flexDirection: 'row', gap: 4 }}>
        {week.map((d) => {
          const on = d.date === sel;
          return (
            <Pressable
              key={d.date}
              onPress={() => setSel(d.date)}
              style={{
                flex: 1,
                minHeight: 54,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: on ? colors.accent : d.isToday ? colors.brandRing : colors.line,
                backgroundColor: on ? colors.accent : colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 6,
                gap: 2,
              }}
            >
              <Text style={{ fontSize: 11, color: on ? 'rgba(255,255,255,0.85)' : colors.muted }}>{dayName(d.date)}</Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: on ? '#fff' : colors.ink }}>{local(d.date).getDate()}</Text>
              <View style={{ flexDirection: 'row', gap: 2, height: 6, alignItems: 'center' }}>
                {d.classes.slice(0, 4).map((c) => (
                  <View key={c.id} style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: on ? '#fff' : c.color }} />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>

      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink, marginTop: 12, marginBottom: 8 }}>
        {fmtLong(day.date)}
        {day.isToday ? ' (today)' : ''}
      </Text>

      {day.classes.length ? (
        <View style={{ gap: 6 }}>
          {day.classes.map((c) => (
            <View
              key={c.id}
              style={{
                position: 'relative',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                borderRadius: 12,
                backgroundColor: colors.inset,
                paddingLeft: 18,
                paddingRight: 12,
                paddingVertical: 10,
              }}
            >
              <View style={{ position: 'absolute', left: 8, top: 8, bottom: 8, width: 4, borderRadius: 2, backgroundColor: c.color }} />
              <Text style={{ width: 44, fontSize: 13, fontWeight: '700', color: colors.ink }}>{c.start}</Text>
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  fontSize: 13.5,
                  fontWeight: '600',
                  color: colors.ink,
                  textDecorationLine: c.status === 'cancelled' ? 'line-through' : 'none',
                  opacity: c.status === 'cancelled' ? 0.6 : 1,
                }}
              >
                {c.name || c.code}
              </Text>
              {c.status === 'cancelled' ? <Badge tone="red">Cancelled</Badge> : <Mark st={c.status} />}
            </View>
          ))}
        </View>
      ) : (
        <View style={{ borderRadius: 12, backgroundColor: colors.inset, paddingVertical: 18, alignItems: 'center' }}>
          <Text style={{ fontSize: 13.5, color: colors.muted }}>No classes this day.</Text>
        </View>
      )}
    </Card>
  );
}

export function EventsCard({ events, today, demo }) {
  const { colors } = useThemeTokens();
  const upcoming = events
    .filter((e) => e.endDate >= today && e.confirmed !== false)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 5);

  const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return (
    <Card style={{ padding: 16 }}>
      <Title
        right={
          !demo && (
            <Link to={ROUTES.calendar}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.accentSoft }}>Calendar</Text>
            </Link>
          )
        }
      >
        Coming up
      </Title>
      {upcoming.length ? (
        <View style={{ gap: 8 }}>
          {upcoming.map((e) => {
            const d = local(e.startDate);
            return (
              <View
                key={e.id}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, backgroundColor: colors.inset, paddingHorizontal: 10, paddingVertical: 8 }}
              >
                <View
                  style={{
                    width: 44,
                    borderRadius: 10,
                    paddingVertical: 6,
                    alignItems: 'center',
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.line,
                  }}
                >
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>{d.getDate()}</Text>
                  <Text style={{ fontSize: 10.5, color: colors.muted }}>{SHORT_MONTHS[d.getMonth()]}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '600', color: colors.ink }}>{e.title}</Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>
                    {e.endDate !== e.startDate ? `${fmtShort(e.startDate)} to ${fmtShort(e.endDate)}` : fmtShort(e.startDate)}
                  </Text>
                </View>
                <Badge tone={tone[e.type] || 'amber'}>{e.type}</Badge>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={{ fontSize: 13.5, color: colors.muted }}>Nothing scheduled. Holidays, exams and quizzes will show up here.</Text>
      )}
    </Card>
  );
}

export function OfficialCard({ official, onReadAll, demo }) {
  const { colors } = useThemeTokens();
  return (
    <Card style={{ padding: 16 }}>
      <Title
        right={
          official.joined && official.unread > 0 ? (
            <Pressable
              onPress={onReadAll}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                height: 34,
                paddingHorizontal: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: colors.inset,
              }}
            >
              <CheckCheck size={14} color={colors.ink} />
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.ink }}>Mark all read</Text>
            </Pressable>
          ) : null
        }
      >
        Official updates {official.unread > 0 ? `(${official.unread} new)` : ''}
      </Title>

      {official.joined ? (
        official.updates.length ? (
          <View style={{ gap: 8 }}>
            {official.updates.slice(0, 4).map((u) => (
              <View
                key={u.id || u._id}
                style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 12, backgroundColor: colors.inset, paddingHorizontal: 12, paddingVertical: 10 }}
              >
                <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 5, backgroundColor: u.readAt || u.read ? 'transparent' : colors.accent }} />
                <Text style={{ flex: 1, fontSize: 13, lineHeight: 18, color: colors.ink }}>
                  {typeof u.summary === 'string' ? u.summary : u.summary?.text || `A ${u.targetKind || 'schedule'} was ${u.change || 'updated'}.`}
                </Text>
                {u.status === 'pending' && <Badge tone="amber">Needs you</Badge>}
              </View>
            ))}
          </View>
        ) : (
          <Text style={{ fontSize: 13.5, color: colors.muted }}>You're in sync with your CR. Changes will appear here.</Text>
        )
      ) : official.joinable ? (
        <View style={{ borderRadius: 14, borderWidth: 1, borderColor: colors.brandLine, backgroundColor: colors.brandBg, padding: 14, gap: 10 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Your CR has published a timetable</Text>
          <Text style={{ fontSize: 13, color: colors.muted }}>
            Join it to get classes, exams and cancellations without retyping anything.
          </Text>
          <Link
            to={ROUTES.official}
            style={{
              alignSelf: 'flex-start',
              height: 38,
              paddingHorizontal: 14,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.surface,
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink }}>Preview and join</Text>
          </Link>
        </View>
      ) : (
        <Text style={{ fontSize: 13.5, color: colors.muted }}>
          No official timetable for your class yet. Once your CR publishes one, you can join it here.
        </Text>
      )}

      {!demo && official.joined && (
        <Link to={ROUTES.official} style={{ marginTop: 12, alignSelf: 'flex-start' }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.accentSoft }}>Review all updates</Text>
        </Link>
      )}
    </Card>
  );
}
