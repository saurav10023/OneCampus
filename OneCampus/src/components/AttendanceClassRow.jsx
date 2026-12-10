import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  AlertTriangle, Ban, CalendarOff, Check, CheckCircle2, ClipboardList,
  GraduationCap, Lock, PartyPopper, ShieldCheck, Sparkles, Sun, X,
} from 'lucide-react-native';
import { Badge } from '@/components/Ui';
import { toneFor } from '@/styles/tones';

export const EVENT_KIND = { holiday: 'holiday', break: 'holiday', exam: 'exam', quiz: 'quiz', event: 'event' };

export const KINDS = {
  mass_bunk: { label: 'Mass bunk', icon: PartyPopper, toneKey: 'violet' },
  holiday: { label: 'Holiday', icon: Sun, toneKey: 'warn' },
  calendar_event: { label: 'Day off', icon: CalendarOff, toneKey: 'warn' },
  class_cancel: { label: 'Class cancelled', icon: Ban, toneKey: 'bad' },
  exam: { label: 'Exam', icon: GraduationCap, toneKey: 'brand' },
  quiz: { label: 'Quiz', icon: ClipboardList, toneKey: 'info' },
  event: { label: 'Event', icon: Sparkles, toneKey: 'mute' },
};

export const STATUSES = [
  { key: 'present', label: 'Present', colorKey: 'okSolid', lineKey: 'okLine', bgKey: 'okBg', txKey: 'okFg', icon: Check },
  { key: 'absent', label: 'Absent', colorKey: 'badSolid', lineKey: 'badLine', bgKey: 'badBg', txKey: 'badFg', icon: X },
  { key: 'excused', label: "Don't count", colorKey: 'infoSolid', lineKey: 'infoLine', bgKey: 'infoBg', txKey: 'infoFg', icon: ShieldCheck },
];

const ADVICE_ICONS = {
  must: AlertTriangle, should: AlertTriangle, cant_skip: AlertTriangle, close: AlertTriangle,
  safe: CheckCircle2, first: Sparkles,
};

const fmtPct = (v) => (v === null || v === undefined ? null : `${Math.round(v * 10) / 10}%`);
const num = (v) =>
  v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
const pick = (obj, keys) => {
  for (const k of keys) {
    const v = num(obj?.[k]);
    if (v !== null) return v;
  }
  return null;
};

const MIN_CLASSES_FOR_MESSAGE = 5;

/** Exact (unrounded) attendance projections for this class. */
export const projectAttendance = (advice, c) => {
  if (!advice) return null;
  const attended =
    pick(advice, ['attended', 'present', 'attendedUnits', 'presentUnits', 'attendedClasses']) ??
    pick(advice.counts, ['attended', 'present']) ??
    pick(advice.stats, ['attended', 'present']);
  const total =
    pick(advice, ['total', 'held', 'conducted', 'totalUnits', 'heldUnits', 'totalClasses']) ??
    pick(advice.counts, ['total', 'held', 'conducted']) ??
    pick(advice.stats, ['total', 'held', 'conducted']);
  const u = Math.max(1, num(c?.attendanceUnits) || 1);
  const status = c?.status || 'pending';
  const ratio = (a, t) => (t > 0 ? (a / t) * 100 : null);

  let current = attended !== null && total ? ratio(attended, total) : null;
  if (current === null) current = pick(advice, ['pct', 'percent', 'percentage', 'current']);

  const counted = attended !== null && total !== null && total >= u;
  const wasPresent = status === 'present' && counted && attended >= u;
  const wasAbsent = status === 'absent' && counted && attended + u <= total;

  if (wasPresent || wasAbsent) {
    const baseAtt = wasPresent ? attended - u : attended;
    const present = ratio(baseAtt + u, total);
    const absent = ratio(baseAtt, total);
    return {
      mode: status, current, present, absent, attended, total,
      excluded: ratio(baseAtt, total - u),
    };
  }

  let present = pick(advice, ['ifPresent', 'pctIfPresent', 'ifAttend', 'afterPresent']);
  let absent = pick(advice, ['ifAbsent', 'pctIfAbsent', 'ifBunk', 'afterAbsent']);
  if (attended !== null && total !== null) {
    present = present ?? ratio(attended + u, total + u);
    absent = absent ?? ratio(attended, total + u);
  }
  if (current === null && present === null && absent === null) return null;
  return {
    mode: status === 'excused' ? 'excused' : 'pending',
    current, present, absent, attended, total, excluded: current,
  };
};

/** Three buttons. With `preview`, each shows the % you'd have after choosing it. */
export const MarkButtons = ({ c, future = false, busy = false, onMark, colors, subjectName, preview }) => (
  <View style={styles.markGrid}>
    {STATUSES.map((s) => {
      const disabled = busy || (s.key === 'present' && future);
      const active = c.status === s.key;
      const pct = fmtPct(preview?.[s.key]);
      const fg = active ? '#FFFFFF' : colors[s.txKey] || colors.ink;
      return (
        <Pressable
          key={s.key}
          disabled={disabled}
          hitSlop={{ top: 5, bottom: 5 }}
          onPress={() => onMark(c, s.key)}
          accessibilityRole="button"
          accessibilityState={{ selected: active, disabled, busy }}
          accessibilityLabel={`Mark ${subjectName ? `${subjectName} ` : ''}${s.label}${pct ? `, attendance ${pct}` : ''}`}
          style={({ pressed }) => [
            styles.markBtn,
            s.key === 'excused' && styles.markWide,
            {
              backgroundColor: active ? colors[s.colorKey] : colors.surface,
              borderColor: active ? colors[s.colorKey] : colors[s.lineKey] || colors.line,
            },
            pressed && { transform: [{ scale: 0.96 }] },
            disabled && { opacity: 0.4 },
          ]}
        >
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.markText, { color: fg }]}>
            {s.label}
            {pct ? <Text style={styles.markPct}>{` ${pct}`}</Text> : null}
          </Text>
        </Pressable>
      );
    })}
  </View>
);

/** One quiet verdict line, e.g. "Can skip  4 spare". */
export const AdviceLine = ({ advice, colors }) => {
  const tone = toneFor(colors, advice.toneKey || 'mute');
  const Icon = ADVICE_ICONS[advice.level] || CheckCircle2;
  return (
    <View style={styles.adviceRow}>
      <Icon size={12} color={tone.tx} />
      <Text numberOfLines={1} style={[styles.advice, { color: tone.tx }]}>
        {advice.label}
        {advice.detail ? <Text style={styles.adviceDetail}>{`  ${advice.detail}`}</Text> : null}
      </Text>
    </View>
  );
};

export const AttendanceClassRow = ({
  c, future = false, readOnly = false, busy = false, next = false, onMark, onOpen, colors, advice,
}) => {
  const official = c.lock === 'official_cancellation';
  const outside = c.lock === 'outside_range';
  const notCounted = c.status === 'not_counted';
  const cancelled = c.status === 'cancelled';
  const causeType = c.cancelledBy?.type;
  const K = cancelled
    ? KINDS[causeType] || KINDS[official ? 'class_cancel' : 'calendar_event']
    : null;
  const kTone = K ? toneFor(colors, K.toneKey) : null;

  const name = c.subject?.name || c.name || c.code || 'Class';
  const showMarks = !readOnly && !official && !outside && !notCounted && typeof onMark === 'function';
  const showAdvice = Boolean(advice) && !cancelled && !outside && !notCounted;
  const proj = projectAttendance(advice, c);
  const current = fmtPct(proj?.current);
  const preview = showAdvice && proj
    ? { present: proj.present, absent: proj.absent, excused: proj.excluded }
    : null;
  // Verdict and its colors wait until enough classes are held (shown if the count is unknown).
  const total = proj?.total ?? null;
  const showMessage = showAdvice && (total === null || total >= MIN_CLASSES_FOR_MESSAGE);
  const aTone = showMessage ? toneFor(colors, advice.toneKey || 'mute') : null;
  const marked = STATUSES.find((st) => st.key === c.status);
  // Card color priority: cancellation, then your mark, then attendance verdict.
  const surface = kTone
    ? { backgroundColor: kTone.bg, borderColor: kTone.bd }
    : marked
      ? { backgroundColor: colors[marked.bgKey], borderColor: colors[marked.lineKey] }
      : aTone
        ? { backgroundColor: aTone.bg, borderColor: aTone.bd }
        : { backgroundColor: colors.surface, borderColor: colors.lineSoft };
  const pctColor = aTone ? aTone.tx : colors.ink;
  const isNext = next && !cancelled;

  const time = [c.plannedStartTime || c.start, c.plannedEndTime || c.end].filter(Boolean).join(' – ');
  const meta = [time, c.room, c.group, c.attendanceUnits > 1 && `${c.attendanceUnits} units`]
    .filter(Boolean)
    .join(' · ');
  const note = future
    ? 'You can mark Present once class starts.'
    : c.lock === 'cancelled_by_cause'
      ? 'Marking overrides the cancellation.'
      : '';

  return (
    <View
      style={[
        styles.card,
        surface,
        isNext && { borderColor: colors.accent },
        isNext && styles.cardNext,
      ]}
    >
      <Pressable
        disabled={!onOpen}
        onPress={() => onOpen?.(c)}
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={[name, meta, current && `attendance ${current}`, showMessage && advice.label]
          .filter(Boolean)
          .join(', ')}
        style={({ pressed }) => [styles.head, pressed && { opacity: 0.6 }]}
      >
        <View style={[styles.bar, { backgroundColor: c.subject?.color || c.color || '#6366F1' }]} />
        <View style={styles.info}>
          {isNext ? <Text style={[styles.next, { color: colors.accent }]}>Up next</Text> : null}
          <Text
            numberOfLines={1}
            style={[
              styles.name,
              { color: cancelled ? colors.muted : colors.ink },
              cancelled && styles.struck,
            ]}
          >
            {name}
          </Text>
          <Text style={[styles.meta, { color: colors.muted }]}>{meta}</Text>
          {showMessage ? <AdviceLine advice={advice} colors={colors} /> : null}
        </View>
        {current ? (
          <View style={styles.score}>
            <Text style={[styles.scorePct, { color: cancelled ? colors.muted : pctColor }]}>{current}</Text>
            {proj.attended !== null && proj.total !== null ? (
              <Text style={[styles.meta, { color: colors.muted }]}>{`${proj.attended}/${proj.total}`}</Text>
            ) : null}
          </View>
        ) : null}
      </Pressable>

      {K || outside || notCounted || c.oneOff ? (
        <View style={styles.badges}>
          {K ? (
            <View style={[styles.kind, { backgroundColor: colors.surface }]}>
              <K.icon size={12} color={kTone.tx} />
              <Text style={[styles.kindText, { color: kTone.tx }]}>{K.label}</Text>
              {official ? (
                <>
                  <Lock size={11} color={kTone.tx} />
                  <Text style={[styles.kindText, { color: kTone.tx }]}>CR</Text>
                </>
              ) : null}
            </View>
          ) : null}
          {outside ? <Badge tone="neutral">Outside semester</Badge> : null}
          {notCounted ? <Badge tone="amber">Not counted</Badge> : null}
          {c.oneOff ? <Badge tone="amber">Extra class</Badge> : null}
        </View>
      ) : null}

      {cancelled && c.reason ? (
        <Text numberOfLines={2} style={[styles.meta, { color: colors.muted }]}>{c.reason}</Text>
      ) : null}

      {showMarks ? (
        <MarkButtons
          c={c} future={future} busy={busy} onMark={onMark}
          colors={colors} subjectName={name} preview={preview}
        />
      ) : preview && (preview.present !== null || preview.absent !== null) ? (
        <Text style={[styles.meta, { color: colors.muted }]}>
          {[
            preview.present !== null && `If present ${fmtPct(preview.present)}`,
            preview.absent !== null && `If absent ${fmtPct(preview.absent)}`,
          ].filter(Boolean).join('   ')}
        </Text>
      ) : null}

      {showMarks && note ? <Text style={[styles.meta, { color: colors.muted }]}>{note}</Text> : null}
    </View>
  );
};

const tabular = ['tabular-nums'];
const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 10, gap: 6 },
  cardNext: { borderWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  info: { flex: 1, minWidth: 0, gap: 1 },
  next: { fontSize: 10.5, fontWeight: '700' },
  name: { fontSize: 14, fontWeight: '700', letterSpacing: -0.2 },
  struck: { textDecorationLine: 'line-through' },
  meta: { fontSize: 11, lineHeight: 14, fontVariant: tabular },
  score: { alignItems: 'flex-end' },
  scorePct: { fontSize: 17, fontWeight: '800', letterSpacing: -0.6, fontVariant: tabular },
  adviceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  advice: { flexShrink: 1, fontSize: 11.5, fontWeight: '700' },
  adviceDetail: { fontWeight: '500' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  kind: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  kindText: { fontSize: 11, fontWeight: '700' },
  markGrid: { flexDirection: 'row', gap: 8 },
  markBtn: { flex: 1, height: 34, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  markWide: { flex: 1.25 },
  markText: { fontSize: 11.5, fontWeight: '600', fontVariant: tabular },
  markPct: { fontWeight: '800' },
});

export default AttendanceClassRow;