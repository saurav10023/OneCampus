import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Lock, Pencil, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react-native';
import { rulesApi, errMsg } from '@/api/endpoints';
import { WEEKDAYS } from '@/lib/dates';
import { Alert, Field, Modal } from '@/components/Ui';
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

/* ---------- glass helpers (same as Setups) ---------- */

const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.10)';
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';

const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: dark ? (pressed ? colors.hover || '#141A28' : colors.cardSurface || '#0D1017') : pressed ? colors.inset : colors.surface,
  borderColor: dark ? LINE : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});

const alpha = (c, a, fallback) => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fallback;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

const tinted = (color, dark) => ({
  borderWidth: 1,
  backgroundColor: alpha(color, dark ? 0.14 : 0.08, '#F1F5F9'),
  borderColor: alpha(color, dark ? 0.36 : 0.24, 'rgba(15,23,42,0.08)'),
});

/* ---------- building blocks ---------- */

// Selectable chip: glass when off, solid when on.
const Chip = ({ label, on, onPress, dot }) => {
  const { colors, dark } = useThemeTokens();
  const fg = on ? (dark ? ON_SOLID : '#FFFFFF') : colors.body;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={5}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [styles.chip, on ? { backgroundColor: dark ? SOLID : colors.accent } : surface(colors, dark, pressed)]}
    >
      {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

const Btn = ({ label, onPress, disabled, busy, primary, icon: Icon }) => {
  const { colors, dark } = useThemeTokens();
  const fg = primary ? (dark ? ON_SOLID : '#FFFFFF') : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        primary ? { backgroundColor: dark ? SOLID : colors.accent, opacity: pressed ? 0.88 : 1 } : surface(colors, dark, pressed),
        (disabled || busy) && { opacity: 0.5 },
      ]}
    >
      {Icon ? <Icon size={14} color={fg} /> : null}
      <Text style={[styles.btnText, { color: fg }]}>{busy ? 'Saving…' : label}</Text>
    </Pressable>
  );
};

/* ---------- modal ---------- */

const BitAddClasses = ({ open, onClose, setupId, setup, subjects, rules, onDone, onSwitchToCustom }) => {
  const { colors, dark } = useThemeTokens();
  const [day, setDay] = useState(today);
  const [brush, setBrush] = useState({ subjectId: '', classType: 'lecture', room: '', professor: '' });
  const [cells, setCells] = useState({});
  const [showDetails, setShowDetails] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [overlapOk, setOverlapOk] = useState(false);
  const [selectedRule, setSelectedRule] = useState(null);
  const [editForm, setEditForm] = useState({ subjectId: '', classType: 'lecture', room: '', professor: '', attendanceUnits: '1' });
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [ruleBusy, setRuleBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDay(today());
    setBrush({ subjectId: '', classType: 'lecture', room: '', professor: '' });
    setCells({});
    setShowDetails(false);
    setDiscard(false);
    setError('');
    setStatusMsg('');
    setOverlapOk(false);
    setSelectedRule(null);
    setConfirmDeleteId('');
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
    return s?.code || s?.name || id?.code || id?.name || 'Subject';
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
    if (created) {
      onDone(created);
      setStatusMsg(`${created} class${created === 1 ? '' : 'es'} added. You can keep adding or editing.`);
    }
    if (failed.length) setError(`${created} added. ${failed.join(' | ')}. Press save to retry.`);
  };

  const openEditRule = (r) => {
    setSelectedRule(r);
    setConfirmDeleteId('');
    setError('');
    setStatusMsg('');
    setEditForm({
      subjectId: refId(r.subjectId),
      classType: r.classType || 'lecture',
      room: r.room || '',
      professor: r.professor || '',
      attendanceUnits: String(r.attendanceUnits || 1),
    });
  };

  const saveEditRule = async () => {
    if (!selectedRule || ruleBusy) return;
    setRuleBusy(true);
    setError('');
    try {
      await rulesApi.update(setupId, idOf(selectedRule), {
        subjectId: editForm.subjectId,
        classType: editForm.classType,
        room: editForm.room.trim(),
        professor: editForm.professor.trim(),
        attendanceUnits: Math.max(1, Number(editForm.attendanceUnits) || 1),
      });
      setSelectedRule(null);
      setStatusMsg('Class updated.');
      onDone?.(0);
    } catch (e) {
      setError(errMsg(e, 'Could not update class.'));
    } finally {
      setRuleBusy(false);
    }
  };

  const deleteExistingRule = async () => {
    if (!selectedRule || ruleBusy) return;
    const rid = idOf(selectedRule);
    if (confirmDeleteId !== rid) {
      setConfirmDeleteId(rid);
      return;
    }
    setRuleBusy(true);
    setError('');
    try {
      await rulesApi.remove(setupId, rid, true);
      setSelectedRule(null);
      setConfirmDeleteId('');
      setStatusMsg('Class deleted.');
      onDone?.(0);
    } catch (e) {
      setError(errMsg(e, 'Could not delete class.'));
    } finally {
      setRuleBusy(false);
    }
  };

  const DetailsChevron = showDetails ? ChevronUp : ChevronDown;
  const divider = dark ? LINE : colors.line;

  return (
    <Modal open={open} onClose={close} title="BIT Format">
      <View style={styles.stack}>
        <View style={[styles.note, tinted(colors.okSolid, dark)]}>
          <CheckCircle2 size={14} color={colors.okSolid} />
          <Text style={[styles.sub, styles.flex, { color: colors.body }]}>
            <Text style={{ fontWeight: '700', color: colors.ink }}>Recommended.</Text> Standard BIT period slots. Tap free slots to add, or saved slots to edit/delete.
          </Text>
          {onSwitchToCustom ? (
            <Pressable
              onPress={onSwitchToCustom}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: dark ? 'rgba(255,255,255,0.08)' : colors.surface }}
            >
              <SlidersHorizontal size={12} color={colors.ink} />
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.ink }}>Custom</Text>
            </Pressable>
          ) : null}
        </View>
        {error ? <Alert type="error">{error}</Alert> : null}
        {statusMsg ? <Alert type="success">{statusMsg}</Alert> : null}

        {/* brush: subject */}
        <Text style={[styles.label, { color: colors.muted }]}>Subject</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          {subjects.map((s) => (
            <Chip key={idOf(s)} label={s.code || s.name} dot={s.color || colors.accent}
              on={brush.subjectId === idOf(s)} onPress={() => setB('subjectId')(idOf(s))} />
          ))}
        </ScrollView>

        {/* brush: type */}
        <View style={[styles.segment, surface(colors, dark)]}>
          {TYPES.map((t) => {
            const on = brush.classType === t;
            return (
              <Pressable key={t} onPress={() => setB('classType')(t)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                style={[styles.segBtn, on && { backgroundColor: dark ? SOLID : colors.accent }]}>
                <Text style={[styles.btnText, { color: on ? (dark ? ON_SOLID : '#FFFFFF') : colors.body }]}>
                  {t[0].toUpperCase() + t.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* brush: details */}
        <View style={[styles.card, surface(colors, dark)]}>
          <Pressable
            onPress={() => setShowDetails((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showDetails }}
            style={({ pressed }) => [styles.trigger, pressed && { opacity: 0.7 }]}
          >
            <Text style={[styles.itemName, styles.flex, { color: colors.ink }]}>Room and professor</Text>
            {brush.room || brush.professor ? (
              <Text numberOfLines={1} style={[styles.meta, { color: colors.muted, maxWidth: 140 }]}>
                {[brush.room, brush.professor].filter(Boolean).join(' · ')}
              </Text>
            ) : (
              <Text style={[styles.meta, { color: colors.faint }]}>Optional</Text>
            )}
            <DetailsChevron size={16} color={colors.muted} />
          </Pressable>
          {showDetails ? (
            <View style={[styles.body, { borderTopColor: divider }]}>
              <View style={styles.two}>
                <View style={styles.flex}>
                  <Field label="Room" value={brush.room} onChangeText={setB('room')} placeholder="LH-201" />
                </View>
                <View style={styles.flex}>
                  <Field label="Professor" value={brush.professor} onChangeText={setB('professor')} placeholder="Optional" />
                </View>
              </View>
            </View>
          ) : null}
        </View>

        {/* day picker */}
        <View style={[styles.segment, surface(colors, dark)]}>
          {DAYS.map((d) => {
            const on = d === day;
            const marked = blocks.some((b) => b.day === d);
            const fg = on ? (dark ? ON_SOLID : '#FFFFFF') : colors.body;
            return (
              <Pressable key={d} onPress={() => setDay(d)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                style={[styles.dayBtn, on && { backgroundColor: dark ? SOLID : colors.accent }]}>
                <Text style={[styles.dayText, { color: fg }]}>{WEEKDAYS[d].slice(0, 3)}</Text>
                <View style={[styles.mark, marked && { backgroundColor: on ? fg : dark ? colors.ink : colors.accent }]} />
              </Pressable>
            );
          })}
        </View>

        {/* periods */}
        <View style={[styles.card, surface(colors, dark)]}>
          {PERIODS.map(([start, end], i) => {
            const cell = cells[`${day}-${i}`];
            const taken = takenBy(i);
            const isOfficial = taken?.origin === 'official';
            const subject = cell?.subjectId || taken?.subjectId;
            const c = subject ? colorOf(subject) : null;
            const Icon = isOfficial ? Lock : taken ? Pencil : cell ? X : Plus;
            const block = blocks.find((b) => b.day === day && i >= b.from && i <= b.to);
            const tag = !block ? '' : i === block.from ? `${unitsOf(block)}×` : '';
            return (
              <React.Fragment key={start}>
                {i === LUNCH_BEFORE ? (
                  <View style={[styles.lunch, { borderTopColor: divider, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : colors.inset }]}>
                    <Text style={[styles.lunchText, { color: colors.muted }]}>Lunch · 12:50 – 1:30</Text>
                  </View>
                ) : null}
                <Pressable
                  onPress={() => (taken ? !isOfficial && openEditRule(taken) : tap(i))}
                  disabled={Boolean(isOfficial) || saving || ruleBusy}
                  accessibilityRole="button"
                  accessibilityLabel={`${t12(start)} to ${t12(end)}, ${subject ? nameOf(subject) : 'free'}`}
                  style={({ pressed }) => [
                    styles.period,
                    i > 0 && i !== LUNCH_BEFORE && { borderTopWidth: HAIR, borderTopColor: divider },
                    i === LUNCH_BEFORE && { borderTopWidth: HAIR, borderTopColor: divider },
                    cell && { backgroundColor: alpha(c, dark ? 0.16 : 0.1, colors.inset) },
                    pressed && !cell && { backgroundColor: dark ? 'rgba(255,255,255,0.05)' : colors.inset },
                  ]}
                >
                  {cell ? <View style={[styles.edge, { backgroundColor: c }]} /> : null}
                  <Text style={[styles.time, { color: colors.muted }]}>{t12(start)} – {t12(end)}</Text>
                  <View style={[styles.stripe, { backgroundColor: c || (dark ? LINE : colors.line) }]} />
                  <Text
                    style={[styles.subject, { color: cell ? colors.ink : taken ? colors.muted : colors.faint }]}
                    numberOfLines={1}
                  >
                    {subject ? nameOf(subject) : 'Free'}
                    {cell ? ` · ${cell.classType}` : taken ? ' · added' : ''}
                  </Text>
                  {tag ? (
                    <View style={[styles.tag, { backgroundColor: alpha(c, dark ? 0.28 : 0.18, colors.inset) }]}>
                      <Text style={[styles.tagText, { color: dark ? colors.ink : c }]}>{tag}</Text>
                    </View>
                  ) : null}
                  <Icon size={14} color={taken ? colors.faint : cell ? colors.body : colors.muted} />
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>
        <Text style={[styles.meta, { color: colors.muted }]}>
          Lectures and tutorials count each period. A lab block counts as 1.
        </Text>

        {selectedRule ? (
          <View style={[styles.card, surface(colors, dark), { padding: 12, gap: 10, borderColor: colors.accent }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[styles.itemName, { color: colors.ink }]}>
                Edit {t12(selectedRule.startTime)} – {t12(selectedRule.endTime)}
              </Text>
              <Pressable onPress={() => { setSelectedRule(null); setConfirmDeleteId(''); }} hitSlop={8}>
                <X size={16} color={colors.muted} />
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
              {subjects.map((s) => (
                <Chip
                  key={idOf(s)}
                  label={s.code || s.name}
                  dot={s.color || colors.accent}
                  on={editForm.subjectId === idOf(s)}
                  onPress={() => setEditForm((f) => ({ ...f, subjectId: idOf(s) }))}
                />
              ))}
            </ScrollView>
            <View style={styles.two}>
              <View style={styles.flex}>
                <Field label="Room" value={editForm.room} onChangeText={(v) => setEditForm((f) => ({ ...f, room: v }))} placeholder="LH-201" />
              </View>
              <View style={styles.flex}>
                <Field label="Units" value={editForm.attendanceUnits} onChangeText={(v) => setEditForm((f) => ({ ...f, attendanceUnits: v }))} keyboardType="number-pad" />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={deleteExistingRule}
                disabled={ruleBusy}
                style={[styles.btn, { backgroundColor: '#EF4444' }]}
              >
                <Trash2 size={14} color="#FFFFFF" />
                <Text style={[styles.btnText, { color: '#FFFFFF' }]}>
                  {confirmDeleteId === idOf(selectedRule) ? 'Tap to confirm' : 'Delete'}
                </Text>
              </Pressable>
              <Btn
                primary
                label="Save edit"
                busy={ruleBusy}
                onPress={saveEditRule}
              />
            </View>
          </View>
        ) : null}

        {discard ? (
          <View style={[styles.note, tinted(colors.badSolid, dark)]}>
            <AlertTriangle size={14} color={colors.badFg} />
            <Text style={[styles.sub, styles.flex, { color: colors.badFg }]}>Unsaved periods. Close again to discard them.</Text>
          </View>
        ) : null}

        {/* footer */}
        <View style={[styles.footer, surface(colors, dark)]}>
          <View style={styles.flex}>
            <Text style={[styles.itemName, { color: colors.ink }]}>
              {blocks.length ? `${blocks.length} class${blocks.length === 1 ? '' : 'es'}` : 'Nothing selected'}
            </Text>
            {blocks.length ? <Text style={[styles.meta, { color: colors.muted }]}>Counts as {total}</Text> : null}
          </View>
          <Btn primary label="Save" busy={saving} disabled={!blocks.length} onPress={save} />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  stack: { gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  two: { flexDirection: 'row', gap: 8 },
  scroll: { gap: 6, paddingRight: 4 },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 2 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, padding: 11 },
  chip: { height: 34, paddingHorizontal: 11, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  btn: { minHeight: 36, borderRadius: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  btnText: { fontSize: 12.5, fontWeight: '700' },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dayBtn: { flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 3 },
  dayText: { fontSize: 11.5, fontWeight: '700' },
  mark: { width: 4, height: 4, borderRadius: 2 },
  card: { borderRadius: 20, overflow: 'hidden' },
  trigger: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  body: { borderTopWidth: HAIR, padding: 12 },
  itemName: { fontSize: 13.5, lineHeight: 18, fontWeight: '700' },
  meta: { fontSize: 11.5, lineHeight: 16 },
  sub: { fontSize: 12.5, lineHeight: 18 },
  period: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  edge: { position: 'absolute', left: 0, top: 8, bottom: 8, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  time: { width: 82, fontSize: 11.5, fontVariant: ['tabular-nums'] },
  stripe: { width: 3, height: 18, borderRadius: 2 },
  subject: { flex: 1, fontSize: 13, fontWeight: '600' },
  tag: { minWidth: 26, height: 20, paddingHorizontal: 6, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  tagText: { fontSize: 11, fontWeight: '800' },
  lunch: { borderTopWidth: HAIR, paddingVertical: 4, alignItems: 'center' },
  lunchText: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingVertical: 9, paddingLeft: 13, paddingRight: 9 },
});

export default BitAddClasses;