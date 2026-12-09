import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { WEEKDAYS } from '@/lib/dates';
import { Checkbox, Field } from './Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const CLASS_TYPES = ['lecture', 'lab', 'tutorial'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

const DraftSections = ({ draft, upd, del, delSubject, semStart, semEnd, withCredits = false, holidayTitleMax = 100 }) => {
  const { colors } = useThemeTokens();

  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 8 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>Subjects ({draft.subjects.length})</Text>
        {draft.subjects.map((s) => (
          <View key={s.id} style={{ borderRadius: 12, backgroundColor: colors.inset, padding: 10, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Field
                containerStyle={{ flex: 1 }}
                value={s.name}
                maxLength={80}
                placeholder="Subject name"
                onChangeText={(v) => upd('subjects', s.id, { name: v })}
              />
              <Pressable
                onPress={() => delSubject(s.id)}
                style={{ width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={16} color={colors.badIcon} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Field
                containerStyle={{ flex: 1 }}
                value={s.code}
                maxLength={20}
                placeholder="Code"
                onChangeText={(v) => upd('subjects', s.id, { code: v })}
              />
              {withCredits && (
                <Field
                  containerStyle={{ width: 92 }}
                  type="number"
                  value={s.credits ?? ''}
                  placeholder="Credits"
                  onChangeText={(v) => upd('subjects', s.id, { credits: v })}
                />
              )}
            </View>
          </View>
        ))}
        {draft.subjects.length === 0 && <Text style={{ fontSize: 13, color: colors.muted }}>No subjects found.</Text>}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>Weekly classes ({draft.classes.length})</Text>
        {draft.classes.map((c) => (
          <View key={c.id} style={{ borderRadius: 12, backgroundColor: colors.inset, padding: 10, gap: 8, opacity: c.on ? 1 : 0.55 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Checkbox checked={c.on} onChange={(v) => upd('classes', c.id, { on: v })} label="Include this class" />
              <Pressable onPress={() => del('classes', c.id)} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
                <X size={16} color={colors.badIcon} />
              </Pressable>
            </View>
            <Field as="select" label="Day" value={String(c.weekday)} onChange={(e) => upd('classes', c.id, { weekday: Number(e.target.value) })}>
              {ORDER.map((d) => (
                <option key={d} value={String(d)}>{WEEKDAYS[d]}</option>
              ))}
            </Field>
            <Field as="select" label="Subject" value={c.subjectId} onChange={(e) => upd('classes', c.id, { subjectId: e.target.value })}>
              {draft.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Field>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Field containerStyle={{ flex: 1 }} type="time" label="Start" value={c.startTime} onChange={(e) => upd('classes', c.id, { startTime: e.target.value })} />
              <Field containerStyle={{ flex: 1 }} type="time" label="End" value={c.endTime} onChange={(e) => upd('classes', c.id, { endTime: e.target.value })} />
            </View>
            <Field as="select" label="Type" value={c.classType} onChange={(e) => upd('classes', c.id, { classType: e.target.value })}>
              {CLASS_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Field>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Field containerStyle={{ flex: 1 }} value={c.room || ''} maxLength={30} placeholder="Room" onChangeText={(v) => upd('classes', c.id, { room: v })} />
              <Field containerStyle={{ flex: 1 }} value={c.professor || ''} maxLength={80} placeholder="Professor" onChangeText={(v) => upd('classes', c.id, { professor: v })} />
            </View>
          </View>
        ))}
        {draft.classes.length === 0 && <Text style={{ fontSize: 13, color: colors.muted }}>No classes found.</Text>}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>Holidays ({draft.holidays.length})</Text>
        {draft.holidays.map((h) => {
          const out = Boolean((semStart && h.startDate < semStart) || (semEnd && h.endDate > semEnd));
          return (
            <View key={h.id} style={{ borderRadius: 12, backgroundColor: colors.inset, padding: 10, gap: 8, opacity: h.on ? 1 : 0.55 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Checkbox checked={h.on} onChange={(v) => upd('holidays', h.id, { on: v })} label="Include this holiday" />
                <Pressable onPress={() => del('holidays', h.id)} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
                  <X size={16} color={colors.badIcon} />
                </Pressable>
              </View>
              <Field value={h.title} maxLength={holidayTitleMax} placeholder="Title" onChangeText={(v) => upd('holidays', h.id, { title: v })} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Field
                  containerStyle={{ flex: 1 }}
                  type="date"
                  label="Start"
                  value={h.startDate}
                  onChange={(e) => upd('holidays', h.id, { startDate: e.target.value, endDate: h.endDate < e.target.value ? e.target.value : h.endDate })}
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
              {out && <Text style={{ fontSize: 12, color: colors.warnFg }}>Outside the semester dates, so it is unchecked.</Text>}
            </View>
          );
        })}
        {draft.holidays.length === 0 && <Text style={{ fontSize: 13, color: colors.muted }}>No holidays found.</Text>}
      </View>
    </View>
  );
};

export default DraftSections;
