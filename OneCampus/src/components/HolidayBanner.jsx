import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, Coffee, Sparkles, Sun } from 'lucide-react-native';
import { useThemeTokens } from '@/styles/darkTheme';

export const isHolidayEvent = (e) => e?.type === 'holiday' || e?.type === 'break';

export const isHolidayClass = (c) =>
  c?.status === 'cancelled' &&
  (c?.cancelledBy?.type === 'holiday' ||
    c?.cancelledBy?.type === 'break' ||
    /holiday/i.test(c?.cancelledBy?.title || c?.reason || ''));

export const isWeekendIso = (iso = '') => {
  if (!iso) return false;
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
};

export const collectDayHolidays = (events = [], iso = '', classes = []) => {
  const fromEvents = (events || []).filter((e) => {
    if (!isHolidayEvent(e)) return false;
    const s = e.startDate || e.start;
    const end = e.endDate || e.end || s;
    return Boolean(s && s <= iso && end >= iso);
  });
  if (fromEvents.length > 0) return fromEvents;

  const seen = new Set();
  const inferred = [];
  for (const c of classes || []) {
    if (!isHolidayClass(c)) continue;
    const title = c.cancelledBy?.title || c.reason || 'Holiday';
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    inferred.push({
      id: `inferred-${key}`,
      title,
      type: c.cancelledBy?.type === 'break' ? 'break' : 'holiday',
      startDate: iso,
      endDate: iso,
    });
  }
  return inferred;
};

export default function HolidayBanner({
  holidays = [],
  cancelledCount = 0,
  showClasses = false,
  onToggleClasses,
  compact = false,
  footer = null,
}) {
  const { colors, dark } = useThemeTokens();
  if (!holidays.length) return null;

  const primary = holidays[0];
  const isBreak = holidays.every((h) => h.type === 'break');
  const titleText =
    holidays.map((h) => h.title).filter(Boolean).join(' · ') || (isBreak ? 'Break' : 'Holiday');
  const extraNotes = holidays.map((h) => h.note).filter(Boolean);

  const bgCol = dark ? 'rgba(245,158,11,0.14)' : 'rgba(245,158,11,0.10)';
  const borderCol = dark ? 'rgba(251,191,36,0.28)' : 'rgba(245,158,11,0.35)';
  const amberText = dark ? '#FCD34D' : '#B45309';

  return (
    <View
      style={[
        st.card,
        { backgroundColor: bgCol, borderColor: borderCol, padding: compact ? 12 : 15 },
      ]}
    >
      <View style={st.row}>
        <View
          style={[
            st.iconBox,
            {
              width: compact ? 34 : 42,
              height: compact ? 34 : 42,
              borderRadius: compact ? 11 : 14,
              backgroundColor: 'rgba(245,158,11,0.20)',
              borderColor: 'rgba(245,158,11,0.32)',
            },
          ]}
        >
          <Sun size={compact ? 16 : 20} color={amberText} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            <View style={[st.pill, { backgroundColor: 'rgba(245,158,11,0.20)', borderColor: 'rgba(245,158,11,0.28)' }]}>
              <Sparkles size={10} color={amberText} />
              <Text style={{ fontSize: 10.5, fontWeight: '700', color: amberText, textTransform: 'uppercase' }}>
                {isBreak ? (compact ? 'Break' : 'Academic break') : 'Holiday'}
              </Text>
            </View>
            {primary?.draft ? (
              <View style={[st.pill, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                <Text style={{ fontSize: 10.5, fontWeight: '600', color: colors.muted }}>Unconfirmed draft</Text>
              </View>
            ) : null}
          </View>

          <Text style={{ fontSize: compact ? 14 : 16.5, fontWeight: '700', color: colors.ink, marginTop: 5 }}>
            {titleText}
          </Text>
          <Text style={{ fontSize: compact ? 12 : 13, color: colors.body, marginTop: 2 }}>
            {cancelledCount > 0
              ? `${cancelledCount} regular class${cancelledCount === 1 ? ' is' : 'es are'} off — attendance won't be affected.`
              : "Enjoy your day off. No regular classes count against your attendance."}
          </Text>
          {!compact && extraNotes.length > 0 ? (
            <Text style={{ fontSize: 12, color: colors.muted, marginTop: 3 }}>{extraNotes.join(' · ')}</Text>
          ) : null}

          {onToggleClasses && cancelledCount > 0 ? (
            <Pressable
              onPress={onToggleClasses}
              style={[
                st.toggleBtn,
                {
                  backgroundColor: dark ? 'rgba(13,16,23,0.72)' : 'rgba(255,255,255,0.85)',
                  borderColor: borderCol,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: colors.ink }}>
                {showClasses ? 'Hide' : 'View'} {cancelledCount} off-day class{cancelledCount === 1 ? '' : 'es'}
              </Text>
              <ChevronDown
                size={14}
                color={colors.ink}
                style={{ transform: [{ rotate: showClasses ? '180deg' : '0deg' }] }}
              />
            </Pressable>
          ) : null}
          {footer}
        </View>
      </View>
    </View>
  );
}

export function FreeDayBanner({
  isToday = false,
  isWeekend = false,
  label = '',
  compact = false,
}) {
  const { colors, dark } = useThemeTokens();
  const badgeText = isWeekend ? 'Weekend' : 'Free day';
  const titleText = label
    ? `No classes ${label.toLowerCase()}`
    : isToday
      ? 'No classes today'
      : 'No classes scheduled';
  const bodyText = isWeekend
    ? 'Enjoy your weekend — nothing scheduled on your timetable.'
    : isToday
      ? 'Your schedule is clear today. Catch up on anything else or take a breather.'
      : "Nothing scheduled on this day. Browse another date if you're looking ahead.";

  const bgCol = dark ? 'rgba(14,165,233,0.12)' : 'rgba(14,165,233,0.09)';
  const borderCol = dark ? 'rgba(56,189,248,0.22)' : 'rgba(14,165,233,0.25)';
  const skyText = dark ? '#7DD3FC' : '#0369A1';

  return (
    <View
      style={[st.card, { backgroundColor: bgCol, borderColor: borderCol, padding: compact ? 12 : 15 }]}
    >
      <View style={st.row}>
        <View
          style={[
            st.iconBox,
            {
              width: compact ? 34 : 42,
              height: compact ? 34 : 42,
              borderRadius: compact ? 11 : 14,
              backgroundColor: 'rgba(14,165,233,0.16)',
              borderColor: 'rgba(14,165,233,0.28)',
            },
          ]}
        >
          <Coffee size={compact ? 16 : 20} color={skyText} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={[st.pill, { alignSelf: 'flex-start', backgroundColor: 'rgba(14,165,233,0.16)', borderColor: 'rgba(14,165,233,0.25)' }]}>
            <Sparkles size={10} color={skyText} />
            <Text style={{ fontSize: 10.5, fontWeight: '700', color: skyText, textTransform: 'uppercase' }}>
              {badgeText}
            </Text>
          </View>
          <Text style={{ fontSize: compact ? 14 : 16.5, fontWeight: '700', color: colors.ink, marginTop: 5 }}>
            {titleText}
          </Text>
          <Text style={{ fontSize: compact ? 12 : 13, color: colors.body, marginTop: 2 }}>
            {bodyText}
          </Text>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconBox: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  toggleBtn: {
    marginTop: 10,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
