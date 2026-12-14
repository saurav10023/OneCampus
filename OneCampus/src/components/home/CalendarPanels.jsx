import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, CheckCheck, X } from 'lucide-react-native';
import { Badge } from '@/components/Ui';
import { Link } from '@/lib/router';
import { Card, ROUTES, Title, dayName, fmtLong, fmtShort, local, tone } from './Shared';
import { useThemeTokens } from '@/styles/darkTheme';
import { glassTokens } from '@/components/Glass';

const HAIR = StyleSheet.hairlineWidth;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Theme helper: tokens + glass tokens + a reusable "inner row" surface. */
const useSurfaces = () => {
  const { colors, dark } = useThemeTokens();
  const g = glassTokens(dark);
  // Resting inner row: clear glass with a lit edge in dark, soft inset (clay) in light.
  const row = dark
    ? {
        backgroundColor: g.fill,
        borderWidth: HAIR,
        borderTopColor: g.edgeTop,
        borderLeftColor: g.edgeSide,
        borderRightColor: g.edgeSide,
        borderBottomColor: g.edgeBottom,
      }
    : { backgroundColor: colors.inset };
  const rowPressed = dark ? g.fillPress : colors.line;
  return { colors, dark, g, row, rowPressed };
};

// Text link sized as a 40 px tap target.
const TitleLink = ({ to, children }) => {
  const { colors } = useThemeTokens();
  return (
    <Link to={to} accessibilityRole="link" style={{ minHeight: 40, justifyContent: 'center', paddingLeft: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.accentSoft }}>{children}</Text>
    </Link>
  );
};

const Mark = ({ st }) => {
  const { colors } = useThemeTokens();
  if (st === 'present') return <Check size={15} color={colors.okIcon} />;
  if (st === 'absent') return <X size={15} color={colors.badIcon} />;
  return null;
};

export const WeekCard = React.memo(function WeekCard({ week, demo }) {
  const { colors, dark, g, row } = useSurfaces();
  const [sel, setSel] = useState(() => ((week || []).find((d) => d?.isToday) || week?.[0])?.date || '');
  const day = week.find((d) => d.date === sel) || week[0];

  return (
    <Card style={{ padding: 14, gap: 10 }}>
      <Title right={!demo && <TitleLink to={ROUTES.attendance}>Timetable</TitleLink>}>This week</Title>

      <View style={{ flexDirection: 'row', gap: 4 }}>
        {week.map((d) => {
          const on = d.date === sel;
          return (
            <Pressable
              key={d.date}
              onPress={() => setSel(d.date)}
              accessibilityRole="button"
              accessibilityLabel={fmtShort(d.date)}
              accessibilityState={{ selected: on }}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 50,
                borderRadius: 12,
                borderWidth: !on && d.isToday ? 1.5 : 0,
                borderColor: colors.brandRing,
                // Active = brand tint (white-glass in dark); never a blue fill in dark mode.
                backgroundColor: on
                  ? colors.brandBg
                  : pressed
                    ? dark ? g.fillPress : colors.line
                    : dark ? g.fill : colors.inset,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1,
              })}
            >
              <Text style={{ fontSize: 11, fontWeight: '600', color: on ? colors.brandFg : colors.muted }}>{dayName(d.date)}</Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: on ? colors.brandFg : colors.ink }}>{local(d.date).getDate()}</Text>
              <View style={{ flexDirection: 'row', gap: 2, height: 5, alignItems: 'center' }}>
                {d.classes.slice(0, 4).map((c) => (
                  <View key={c.id} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: on ? colors.brandFg : c.color }} />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>

      <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.muted }}>
        {fmtLong(day.date)}
        {day.isToday ? ' (today)' : ''}
      </Text>

      {day.classes.length ? (
        <View style={{ gap: 6 }}>
          {day.classes.map((c) => {
            const cancelled = c.status === 'cancelled';
            return (
              <View key={c.id} style={[row, { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, overflow: 'hidden', paddingRight: 12 }]}>
                <View style={{ width: 3, alignSelf: 'stretch', backgroundColor: c.color }} />
                <Text style={{ minWidth: 46, fontSize: 13, fontWeight: '700', color: colors.ink, paddingVertical: 11 }}>{c.start}</Text>
                <Text
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: 13.5,
                    fontWeight: '600',
                    color: colors.ink,
                    textDecorationLine: cancelled ? 'line-through' : 'none',
                    opacity: cancelled ? 0.6 : 1,
                  }}
                >
                  {c.name || c.code}
                </Text>
                {cancelled ? <Badge tone="red">Cancelled</Badge> : <Mark st={c.status} />}
              </View>
            );
          })}
        </View>
      ) : (
        <View style={[row, { borderRadius: 12, paddingVertical: 14, alignItems: 'center' }]}>
          <Text style={{ fontSize: 13, color: colors.muted }}>No classes this day.</Text>
        </View>
      )}
    </Card>
  );
});

export const EventsCard = React.memo(function EventsCard({ events, today, demo }) {
  const { colors, dark, g, row } = useSurfaces();
  const upcoming = (Array.isArray(events) ? events : [])
    .filter((e) => e && e.endDate && e.startDate && e.endDate >= today && e.confirmed !== false)
    .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)))
    .slice(0, 5);

  return (
    <Card style={{ padding: 14, gap: 10 }}>
      <Title right={!demo && <TitleLink to={ROUTES.calendar}>Calendar</TitleLink>}>Coming up</Title>
      {upcoming.length ? (
        <View style={{ gap: 6 }}>
          {upcoming.map((e) => {
            const d = local(e.startDate);
            return (
              <View key={e.id} style={[row, { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, padding: 8 }]}>
                <View
                  style={{
                    width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: dark ? g.fillStrong : colors.surface,
                    borderWidth: HAIR,
                    borderColor: dark ? g.hairline : colors.line,
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', lineHeight: 16, color: colors.ink }}>{d.getDate()}</Text>
                  <Text style={{ fontSize: 11, lineHeight: 12, color: colors.muted }}>{SHORT_MONTHS[d.getMonth()]}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '600', color: colors.ink }}>{e.title}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted }}>
                    {e.endDate !== e.startDate ? `${fmtShort(e.startDate)} to ${fmtShort(e.endDate)}` : fmtShort(e.startDate)}
                  </Text>
                </View>
                <Badge tone={tone[e.type] || 'amber'}>
                  {e.type ? `${e.type.charAt(0).toUpperCase()}${e.type.slice(1)}` : 'Event'}
                </Badge>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={{ fontSize: 13.5, color: colors.muted }}>Nothing scheduled. Holidays, exams and quizzes will show up here.</Text>
      )}
    </Card>
  );
});

export const OfficialCard = React.memo(function OfficialCard({ official: rawOfficial, onReadAll, demo }) {
  const { colors, dark, g, row } = useSurfaces();
  const official = rawOfficial || {};
  const updates = Array.isArray(official.updates) ? official.updates : [];
  const unreadCount = official.joined ? official.unread || 0 : 0;
  const joinMeta = official.joinable
    ? [
        [official.joinable.semesterLabel, official.joinable.academicYear].filter(Boolean).join(', '),
        [official.joinable.branch, official.joinable.section && `Sec ${official.joinable.section}`].filter(Boolean).join(' '),
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <Card style={{ padding: 14, gap: 10 }}>
      <Title right={!demo && official.joined ? <TitleLink to={ROUTES.official}>Review all</TitleLink> : null}>
        Official updates
      </Title>

      {/* Separate row, so the title never gets squeezed on small screens */}
      {unreadCount > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Badge tone="amber">{`${unreadCount} new`}</Badge>
          <Pressable
            onPress={onReadAll}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Mark all updates read"
            style={({ pressed }) => [
              row,
              { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34, paddingHorizontal: 10, borderRadius: 10 },
              pressed && { backgroundColor: dark ? g.fillPress : colors.line },
            ]}
          >
            <CheckCheck size={14} color={colors.ink} />
            <Text style={{ fontSize: 12, fontWeight: '600', color: colors.ink }}>Mark all read</Text>
          </Pressable>
        </View>
      ) : null}

      {official.joined ? (
        updates.length ? (
          <View style={{ gap: 6 }}>
            {updates.slice(0, 4).map((u) => {
              const unread = !(u.readAt || u.read);
              return (
                <View
                  key={u.id || u._id}
                  style={[row, { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }]}
                >
                  <View style={{ width: 7, height: 7, borderRadius: 4, marginTop: 6, flexShrink: 0, backgroundColor: unread ? colors.accentSoft : 'transparent' }} />
                  {/* Badge sits under the text, so the text keeps the full width */}
                  <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                    <Text numberOfLines={3} style={{ fontSize: 13, lineHeight: 19, color: colors.ink, fontWeight: unread ? '600' : '400' }}>
                      {typeof u.summary === 'string'
                        ? u.summary
                        : u.summary?.text || `A ${u.targetKind || 'schedule'} was ${u.change || 'updated'}.`}
                    </Text>
                    {u.status === 'pending' ? (
                      <View style={{ alignSelf: 'flex-start' }}>
                        <Badge tone="amber">Needs you</Badge>
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.muted }}>You're in sync with your CR. Changes will appear here.</Text>
        )
      ) : official.joinable ? (
        <View style={{ borderRadius: 14, borderWidth: HAIR, borderColor: colors.brandLine, backgroundColor: colors.brandBg, padding: 12, gap: 10 }}>
          <View style={{ gap: 3 }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Your CR has published a timetable</Text>
            {joinMeta ? <Text style={{ fontSize: 12, fontWeight: '600', color: colors.brandFg }}>{joinMeta}</Text> : null}
            <Text style={{ fontSize: 13, lineHeight: 18, color: colors.muted }}>Join it to get classes, exams and cancellations automatically.</Text>
          </View>
          <Link
            to={ROUTES.official}
            accessibilityRole="link"
            style={{
              alignSelf: 'flex-start',
              minHeight: 40,
              paddingHorizontal: 16,
              paddingVertical: 8,
              borderRadius: 12,
              backgroundColor: colors.accent,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.onAccent }}>Preview and join</Text>
          </Link>
        </View>
      ) : (
        <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.muted }}>
          No official timetable for your class yet. Once your CR publishes one, you can join it here.
        </Text>
      )}
    </Card>
  );
});