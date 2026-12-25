import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Archive, CalendarClock, ChevronRight, Pencil, X } from 'lucide-react-native';
import { toDateInput } from '@/api/endpoints';
import { isScheduleEnded } from '@/lib/dates';
import { useNavigate } from '@/lib/router';
import { Button, fmtDate } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const WIDE_BREAKPOINT = 720;

const sessionDismissed = new Set();

const dismissKey = (schedule) => {
  const id = schedule?._id || schedule?.id;
  return id ? `cr-ended:${id}:${toDateInput(schedule.semesterEnd)}` : '';
};

/**
 * Shown on CR Studio / CR Schedule when a non-archived official schedule's end date has passed.
 * Stacked on phones, single row on tablets and landscape.
 */
export default function OfficialScheduleEndedPrompt({
  schedule,
  extraEndedCount = 0,
  onArchive,
  onEdit,
  style,
}) {
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;
  const sid = schedule?._id || schedule?.id;
  const [dismissedKey, setDismissedKey] = useState('');

  const key = dismissKey(schedule);
  const dismissed = Boolean(key) && (dismissedKey === key || sessionDismissed.has(key));

  const ended = isScheduleEnded({
    endDate: schedule?.semesterEnd,
    status: schedule?.status,
  });

  if (!sid || !ended || dismissed) return null;

  const title =
    [schedule.branch, schedule.section && `Section ${schedule.section}`, schedule.semesterLabel]
      .filter(Boolean)
      .join(' · ') || 'Official schedule';

  const dismiss = () => {
    if (key) sessionDismissed.add(key);
    setDismissedKey(key);
  };

  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel="Official schedule ended"
      style={[
        s.card,
        wide && s.cardWide,
        { backgroundColor: colors.warnBg, borderColor: colors.warnLine },
        style,
      ]}
    >
      <View style={[s.header, wide && s.headerWide]}>
        <View style={[s.iconTile, { backgroundColor: colors.surface }]}>
          <CalendarClock size={18} color={colors.warnIcon} />
        </View>

        <View style={s.body}>
          <Text style={[s.title, { color: colors.ink }]} numberOfLines={2}>
            {title}
          </Text>
          <Text style={[s.meta, { color: colors.muted }]}>
            Ended {fmtDate(schedule.semesterEnd)}
            {extraEndedCount > 0 ? ` · +${extraEndedCount} more` : ''}
          </Text>
        </View>

        {!wide && <CloseButton onPress={dismiss} colors={colors} />}
      </View>

      {onArchive ? (
        <Text style={[s.note, wide && s.noteWide, { color: colors.muted }]}>
          Archiving makes it read-only and also archives attached students&apos; setups.
        </Text>
      ) : null}

      <View style={[s.actions, wide && s.actionsWide]}>
        {onArchive ? (
          <View style={!wide && s.grow}>
            <Button size="sm" onPress={() => onArchive(schedule)}>
              <Archive size={14} color="#FFFFFF" />
              Archive
            </Button>
          </View>
        ) : null}
        <View style={!wide && s.grow}>
          {onEdit ? (
            <Button size="sm" variant="glass" onPress={() => onEdit(schedule)}>
              <Pencil size={14} color={colors.ink} />
              Edit dates
            </Button>
          ) : (
            <Button size="sm" variant="glass" onPress={() => navigate(`/cr-studio/${sid}`)}>
              Open
              <ChevronRight size={14} color={colors.ink} />
            </Button>
          )}
        </View>
      </View>

      {wide && <CloseButton onPress={dismiss} colors={colors} />}
    </View>
  );
}

function CloseButton({ onPress, colors }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Remind me later"
      style={({ pressed }) => [s.closeBtn, pressed && { backgroundColor: colors.surface }]}
    >
      <X size={16} color={colors.muted} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  cardWide: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerWide: { flex: 1, minWidth: 0 },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, minWidth: 0 },
  title: { fontSize: 14.5, fontWeight: '700', lineHeight: 19 },
  meta: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  note: { fontSize: 12, lineHeight: 17 },
  noteWide: { maxWidth: 240 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionsWide: { flexWrap: 'nowrap' },
  grow: { flexGrow: 1, flexBasis: 0, minWidth: 96 },
});