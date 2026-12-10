import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BookOpen, CalendarClock, PartyPopper, X } from 'lucide-react-native';
import { WEEKDAYS } from '@/lib/dates';
import { Badge, Checkbox, Field } from './Ui';
import { AuthInput } from './AuthKit';
import { Chip, GroupLabel, Segmented, SectionHead } from './FormKit';
import { useThemeTokens } from '@/styles/darkTheme';

const CLASS_TYPES = ['lecture', 'lab', 'tutorial'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const dayShort = (d) => String(WEEKDAYS[d] || '').slice(0, 3);

const RemoveBtn = ({ onPress, label }) => {
  const { colors } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.removeBtn, { backgroundColor: pressed ? colors.line : colors.surface, borderColor: colors.line }]}
    >
      <X size={16} color={colors.badIcon} />
    </Pressable>
  );
};

const Empty = ({ children }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={[styles.empty, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]}>
      <Text style={[styles.emptyText, { color: colors.muted }]}>{children}</Text>
    </View>
  );
};

const DraftSections = ({ draft, upd, del, delSubject, semStart, semEnd, withCredits = false, holidayTitleMax = 100 }) => {
  const { colors } = useThemeTokens();
  const subjectName = (id) => draft.subjects.find((s) => s.id === id)?.name || 'Class';

  return (
    <View style={styles.root}>
      {/* Subjects */}
      <View style={styles.section}>
        <SectionHead
          icon={BookOpen}
          title="Subjects"
          right={<Badge tone="brand">{draft.subjects.length}</Badge>}
        />
        {draft.subjects.map((s) => (
          <View key={s.id} style={[styles.card, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]}>
            <View style={styles.rowTop}>
              <View style={{ flex: 1 }}>
                <AuthInput
                  label="Subject name"
                  value={s.name}
                  maxLength={80}
                  placeholder="Subject name"
                  onChangeText={(v) => upd('subjects', s.id, { name: v })}
                />
              </View>
              <RemoveBtn onPress={() => delSubject(s.id)} label={`Remove subject ${s.name}`} />
            </View>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <AuthInput
                  label="Code"
                  value={s.code}
                  maxLength={20}
                  placeholder="Code"
                  autoCapitalize="characters"
                  onChangeText={(v) => upd('subjects', s.id, { code: v })}
                />
              </View>
              {withCredits && (
                <View style={{ width: 104 }}>
                  <AuthInput
                    label="Credits"
                    keyboardType="numeric"
                    value={String(s.credits ?? '')}
                    placeholder="0"
                    onChangeText={(v) => upd('subjects', s.id, { credits: v })}
                  />
                </View>
              )}
            </View>
          </View>
        ))}
        {draft.subjects.length === 0 && <Empty>No subjects found.</Empty>}
      </View>

      {/* Classes */}
      <View style={styles.section}>
        <SectionHead
          icon={CalendarClock}
          title="Weekly classes"
          right={<Badge tone="brand">{draft.classes.length}</Badge>}
        />
        {draft.classes.map((c) => (
          <View
            key={c.id}
            style={[styles.card, { backgroundColor: colors.inset, borderColor: colors.lineSoft, opacity: c.on ? 1 : 0.6 }]}
          >
            <View style={styles.rowTop}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.cardTitle, { color: colors.ink }]} numberOfLines={1}>
                  {subjectName(c.subjectId)}
                </Text>
                <Text style={[styles.cardSub, { color: colors.muted }]} numberOfLines={1}>
                  {dayShort(c.weekday)} · {c.startTime || '--:--'} to {c.endTime || '--:--'} · {cap(c.classType)}
                </Text>
              </View>
              <RemoveBtn onPress={() => del('classes', c.id)} label="Remove this class" />
            </View>

            <Checkbox checked={c.on} onChange={(v) => upd('classes', c.id, { on: v })} label="Include this class" />

            <View style={styles.fieldWrap}>
              <GroupLabel>Day</GroupLabel>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollRow}>
                {ORDER.map((d) => (
                  <Chip
                    key={d}
                    label={dayShort(d)}
                    minWidth={58}
                    selected={Number(c.weekday) === d}
                    onPress={() => upd('classes', c.id, { weekday: d })}
                  />
                ))}
              </ScrollView>
            </View>

            <View style={styles.fieldWrap}>
              <GroupLabel>Subject</GroupLabel>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollRow}>
                {draft.subjects.map((s) => (
                  <Chip
                    key={s.id}
                    label={s.name || 'Untitled'}
                    minWidth={0}
                    selected={c.subjectId === s.id}
                    onPress={() => upd('classes', c.id, { subjectId: s.id })}
                  />
                ))}
              </ScrollView>
            </View>

            <View style={styles.row}>
              <Field
                containerStyle={{ flex: 1 }}
                type="time"
                label="Start"
                value={c.startTime}
                onChange={(e) => upd('classes', c.id, { startTime: e.target.value })}
              />
              <Field
                containerStyle={{ flex: 1 }}
                type="time"
                label="End"
                value={c.endTime}
                onChange={(e) => upd('classes', c.id, { endTime: e.target.value })}
              />
            </View>

            <View style={styles.fieldWrap}>
              <GroupLabel>Type</GroupLabel>
              <Segmented
                value={c.classType}
                onChange={(t) => upd('classes', c.id, { classType: t })}
                options={CLASS_TYPES.map((t) => ({ key: t, label: cap(t) }))}
              />
            </View>

            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <AuthInput
                  label="Room"
                  optional
                  value={c.room || ''}
                  maxLength={30}
                  placeholder="Room"
                  onChangeText={(v) => upd('classes', c.id, { room: v })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AuthInput
                  label="Professor"
                  optional
                  value={c.professor || ''}
                  maxLength={80}
                  placeholder="Professor"
                  autoCapitalize="words"
                  onChangeText={(v) => upd('classes', c.id, { professor: v })}
                />
              </View>
            </View>
          </View>
        ))}
        {draft.classes.length === 0 && <Empty>No classes found.</Empty>}
      </View>

      {/* Holidays */}
      <View style={styles.section}>
        <SectionHead
          icon={PartyPopper}
          title="Holidays"
          right={<Badge tone="brand">{draft.holidays.length}</Badge>}
        />
        {draft.holidays.map((h) => {
          const out = Boolean((semStart && h.startDate < semStart) || (semEnd && h.endDate > semEnd));
          return (
            <View
              key={h.id}
              style={[styles.card, { backgroundColor: colors.inset, borderColor: colors.lineSoft, opacity: h.on ? 1 : 0.6 }]}
            >
              <View style={styles.rowTop}>
                <View style={{ flex: 1 }}>
                  <AuthInput
                    label="Title"
                    value={h.title}
                    maxLength={holidayTitleMax}
                    placeholder="Title"
                    onChangeText={(v) => upd('holidays', h.id, { title: v })}
                  />
                </View>
                <RemoveBtn onPress={() => del('holidays', h.id)} label={`Remove holiday ${h.title}`} />
              </View>

              <Checkbox checked={h.on} onChange={(v) => upd('holidays', h.id, { on: v })} label="Include this holiday" />

              <View style={styles.row}>
                <Field
                  containerStyle={{ flex: 1 }}
                  type="date"
                  label="Start"
                  value={h.startDate}
                  onChange={(e) =>
                    upd('holidays', h.id, {
                      startDate: e.target.value,
                      endDate: h.endDate < e.target.value ? e.target.value : h.endDate,
                    })
                  }
                />
                <Field
                  containerStyle={{ flex: 1 }}
                  type="date"
                  label="End"
                  min={h.startDate}
                  value={h.endDate}
                  onChange={(e) => upd('holidays', h.id, { endDate: e.target.value })}
                />
              </View>

              {out && (
                <View style={[styles.outBox, { backgroundColor: colors.warnBg, borderColor: colors.warnLine }]}>
                  <Text style={[styles.outText, { color: colors.warnFg }]}>
                    Outside the semester dates, so it is unchecked.
                  </Text>
                </View>
              )}
            </View>
          );
        })}
        {draft.holidays.length === 0 && <Empty>No holidays found.</Empty>}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 24 },
  section: { gap: 12 },
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 14 },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  fieldWrap: { gap: 8 },
  scrollRow: { gap: 8, paddingRight: 4 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardSub: { fontSize: 12.5, marginTop: 2 },
  removeBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 22, alignItems: 'center' },
  emptyText: { fontSize: 13.5 },
  outBox: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 8 },
  outText: { fontSize: 12.5, fontWeight: '600' },
});

export default DraftSections;