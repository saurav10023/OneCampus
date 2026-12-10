import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Lock, Plus, X } from 'lucide-react-native';
import { rulesApi, errMsg } from '@/api/endpoints';
import { WEEKDAYS } from '@/lib/dates';
import { Alert, Badge, Button, Field, Modal } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

// BIT periods. Edit here if the college timing changes.
const PERIODS = [
  ['08:00', '08:50'], ['09:00', '09:50'], ['10:00', '10:50'], ['11:00', '11:50'], ['12:00', '12:50'],
  ['13:30', '14:20'], ['14:30', '15:20'], ['15:30', '16:20'], ['16:30', '17:20'],
];
const LUNCH_BEFORE = 5; // index of the first afternoon period
const DAYS = [1, 2, 3, 4, 5, 6, 0];
const TYPES = ['lecture', 'lab', 'tutorial'];

const idOf = (x) => x?._id || x?.id;
const refId = (x) => (x && typeof x === 'object' ? idOf(x) : x);
// Labs count once per block. Lectures and tutorials count once per period.
const unitsOf = (b) => (b.classType === 'lab' ? 1 : b.to - b.from + 1);
const t12 = (t) => `${Number(t.slice(0, 2)) % 12 || 12}${t.slice(2)}`;
const today = () => new Date().getDay() || 1;

// Back-to-back periods with the same details become one class. Lunch always splits.
const toBlocks = (cells) => {
  const blocks = [];
  DAYS.forEach((day) => {
    let last = null;
    PERIODS.forEach((_, i) => {
      const c = cells[`${day}-${i}`];
      if (!c) {
        last = null;
        return;
      }
      const same =
        last && i !== LUNCH_BEFORE && last.subjectId === c.subjectId && last.classType === c.classType &&
        last.room === c.room && last.professor === c.professor;
      if (same) last.to = i;
      else {
        last = { ...c, day, from: i, to: i };
        blocks.push(last);
      }
    });
  });
  return blocks;
};

const Pill = ({ label, on, onPress, colors, dot }) => (
  <Pressable
    onPress={onPress}
    hitSlop={5}
    accessibilityRole="button"
    accessibilityState={{ selected: on }}
    style={[styles.pill, { borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : colors.surface }]}
  >
    {dot ? <View style={[styles.dot, { backgroundColor: on ? '#FFFFFF' : dot }]} /> : null}
    <Text style={[styles.pillText, { color: on ? '#FFFFFF' : colors.body }]}>{label}</Text>
  </Pressable>
);

const BitAddClasses = ({ open, onClose, setupId, setup, subjects, rules, onDone }) => {
  const { colors } = useThemeTokens();
  const [day, setDay] = useState(today);
  const [brush, setBrush] = useState({ subjectId: '', classType: 'lecture', room: '', professor: '' });
  const [cells, setCells] = useState({});
  const [showDetails, setShowDetails] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [overlapOk, setOverlapOk] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDay(today());
    setBrush({ subjectId: '', classType: 'lecture', room: '', professor: '' });
    setCells({});
    setShowDetails(false);
    setDiscard(false);
    setError('');
    setOverlapOk(false);
  }, [open]);

  const blocks = toBlocks(cells);
  const total = blocks.reduce((n, b) => n + unitsOf(b), 0);
  // Closing with unsaved periods asks once before discarding.
  const close = () => {
    if (saving) return;
    if (blocks.length && !discard) setDiscard(true);
    else onClose();
  };
  const nameOf = (id) => {
    const s = subjects.find((x) => idOf(x) === refId(id));
    return s?.name || id?.name || 'Subject';
  };
  const colorOf = (id) => subjects.find((x) => idOf(x) === refId(id))?.color || colors.accent;
  const takenBy = (i) =>
    rules.find((r) => r.weekday === day && r.startTime < PERIODS[i][1] && r.endTime > PERIODS[i][0]);

  const setB = (k) => (v) => setBrush((b) => ({ ...b, [k]: v }));

  const tap = (i) => {
    const key = `${day}-${i}`;
    const cur = cells[key];
    const clear = cur && (!brush.subjectId || cur.subjectId === brush.subjectId);
    if (!clear && !brush.subjectId) {
      setError('Pick a subject first, then tap its periods.');
      return;
    }
    setError('');
    setDiscard(false);
    setOverlapOk(false);
    setCells((all) => {
      const next = { ...all };
      if (clear) delete next[key];
      else next[key] = { ...brush, room: brush.room.trim(), professor: brush.professor.trim() };
      return next;
    });
  };

  const save = async () => {
    if (saving) return;
    if (!blocks.length) {
      setError('Tap at least one period.');
      return;
    }
    setSaving(true);
    setError('');
    const left = { ...cells };
    const failed = [];
    let created = 0;
    for (const b of blocks) {
      try {
        await rulesApi.create(setupId, {
          subjectId: b.subjectId,
          weekday: b.day,
          startTime: PERIODS[b.from][0],
          endTime: PERIODS[b.to][1],
          classType: b.classType,
          group: null,
          room: b.room,
          professor: b.professor,
          attendanceUnits: unitsOf(b),
          ...(setup?.startDate && setup?.endDate
            ? { effectiveStartDate: String(setup.startDate).slice(0, 10), effectiveEndDate: String(setup.endDate).slice(0, 10) }
            : {}),
          ...(overlapOk ? { confirmOverlap: true } : {}),
        });
        created++;
        for (let i = b.from; i <= b.to; i++) delete left[`${b.day}-${i}`];
      } catch (e) {
        if (e?.response?.status === 409) setOverlapOk(true);
        failed.push(`${WEEKDAYS[b.day]} ${t12(PERIODS[b.from][0])}: ${errMsg(e, 'could not be added')}`);
      }
    }
    setCells(left);
    setSaving(false);
    if (created) onDone(created);
    if (failed.length) setError(`${created} added. ${failed.join(' | ')}. Press save to retry.`);
    else onClose();
  };

  return (
    <Modal open={open} onClose={close} title="BIT Format">
      <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Badge tone="green">Recommended</Badge>
        <Text style={{ fontSize: 12.5, color: colors.muted, flexShrink: 1 }}>
          Standard BIT period slots · tap to mark or clear
        </Text>
      </View>
      {error ? <Alert type="error">{error}</Alert> : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {subjects.map((s) => (
          <Pill key={idOf(s)} colors={colors} label={s.code || s.name} dot={s.color || colors.accent}
            on={brush.subjectId === idOf(s)} onPress={() => setB('subjectId')(idOf(s))} />
        ))}
      </ScrollView>

      <View style={styles.chips}>
        {TYPES.map((t) => (
          <Pill key={t} colors={colors} label={t[0].toUpperCase() + t.slice(1)} on={brush.classType === t} onPress={() => setB('classType')(t)} />
        ))}
        <Pressable onPress={() => setShowDetails((v) => !v)} hitSlop={8} accessibilityRole="button" style={styles.detailsBtn}>
          <Text style={[styles.pillText, { color: colors.accent }]}>{showDetails ? 'Hide details' : 'Room and professor'}</Text>
        </Pressable>
      </View>
      {showDetails && (
        <View style={styles.two}>
          <View style={styles.flex}>
            <Field label="Room" value={brush.room} onChangeText={setB('room')} placeholder="LH-201" />
          </View>
          <View style={styles.flex}>
            <Field label="Professor" value={brush.professor} onChangeText={setB('professor')} placeholder="Optional" />
          </View>
        </View>
      )}

      <View style={[styles.days, { backgroundColor: colors.inset }]}>
        {DAYS.map((d) => {
          const on = d === day;
          const marked = blocks.some((b) => b.day === d);
          return (
            <Pressable key={d} onPress={() => setDay(d)} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={[styles.day, on && { backgroundColor: colors.accent }]}>
              <Text style={[styles.dayText, { color: on ? '#FFFFFF' : colors.body }]}>{WEEKDAYS[d].slice(0, 3)}</Text>
              <View style={[styles.mark, marked && { backgroundColor: on ? '#FFFFFF' : colors.accent }]} />
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.grid, { borderColor: colors.line }]}>
        {PERIODS.map(([start, end], i) => {
          const cell = cells[`${day}-${i}`];
          const taken = takenBy(i);
          const subject = cell?.subjectId || taken?.subjectId;
          const Icon = taken ? Lock : cell ? X : Plus;
          const block = blocks.find((b) => b.day === day && i >= b.from && i <= b.to);
          const tag = !block ? '' : i === block.from ? `${unitsOf(block)}×` : '';
          return (
            <React.Fragment key={start}>
              {i === LUNCH_BEFORE && (
                <Text style={[styles.lunch, { color: colors.muted, backgroundColor: colors.inset }]}>Lunch, 12:50 to 1:30</Text>
              )}
              <Pressable
                onPress={() => tap(i)}
                disabled={Boolean(taken) || saving}
                accessibilityRole="button"
                accessibilityLabel={`${t12(start)} to ${t12(end)}, ${subject ? nameOf(subject) : 'free'}`}
                style={[styles.period, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }, cell && { backgroundColor: colors.brandBg }]}
              >
                <Text style={[styles.time, { color: colors.muted }]}>{t12(start)} – {t12(end)}</Text>
                <View style={[styles.stripe, subject && { backgroundColor: colorOf(subject) }]} />
                <Text style={[styles.subject, { color: cell ? colors.ink : colors.faint }]} numberOfLines={1}>
                  {subject ? nameOf(subject) : 'Free'}
                  {cell ? `, ${cell.classType}` : taken ? ' (already added)' : ''}
                </Text>
                {tag ? <Text style={[styles.tag, { color: colors.accent }]}>{tag}</Text> : null}
                <Icon size={14} color={colors.faint} />
              </Pressable>
            </React.Fragment>
          );
        })}
      </View>
      <Text style={[styles.hint, { color: colors.muted }]}>
        Lectures and tutorials count each period. A lab block counts as 1.
      </Text>

      {discard ? (
        <Text style={[styles.hint, { color: colors.badFg }]}>Unsaved periods. Close again to discard them.</Text>
      ) : null}

      <View style={styles.footer}>
        <Text style={[styles.summary, { color: colors.body }]}>
          {blocks.length ? `${blocks.length} class${blocks.length === 1 ? '' : 'es'}, counts as ${total}` : 'Nothing selected'}
        </Text>
        <Button size="sm" onPress={save} loading={saving} disabled={!blocks.length}>
          Save
        </Button>
      </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  two: { flexDirection: 'row', gap: 8 },
  scroll: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  pill: { height: 30, paddingHorizontal: 11, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pillText: { fontSize: 12.5, fontWeight: '700' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  detailsBtn: { marginLeft: 'auto', height: 30, justifyContent: 'center' },
  days: { flexDirection: 'row', borderRadius: 10, padding: 2 },
  day: { flex: 1, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dayText: { fontSize: 11.5, fontWeight: '700' },
  mark: { width: 4, height: 4, borderRadius: 2 },
  grid: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, overflow: 'hidden' },
  period: { height: 38, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10 },
  time: { width: 78, fontSize: 11.5, fontVariant: ['tabular-nums'] },
  stripe: { width: 3, height: 18, borderRadius: 2 },
  subject: { flex: 1, fontSize: 13, fontWeight: '600' },
  tag: { fontSize: 11.5, fontWeight: '800' },
  lunch: { fontSize: 11, textAlign: 'center', paddingVertical: 2 },
  hint: { fontSize: 12 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summary: { flex: 1, fontSize: 12.5, fontWeight: '700' },
});

export default BitAddClasses;