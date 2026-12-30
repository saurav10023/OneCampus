import React, { useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Ban, CalendarOff, Check, ChevronRight, ClipboardList,
  GraduationCap, Lock, PartyPopper, ShieldCheck, Sparkles, Sun, X,
} from 'lucide-react-native';
import { toneFor } from '@/styles/tones';
import { useThemeTokens } from '@/styles/darkTheme';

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

/* ───────── Smoked glass / clay row theme (matches Frontend AttendanceClassRow) ───────── */
const surface = (colors, dark, cancelled = false) => ({
  borderWidth: 1,
  backgroundColor: cancelled
    ? (dark ? 'rgba(12, 16, 24, 0.7)' : colors.inset)
    : (dark ? '#070A10' : colors.surface),
  borderColor: cancelled ? colors.lineSoft : colors.line,
});

const alpha = (c, a, fallback) => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fallback;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

const tinted = (color, dark) => ({
  borderWidth: 1,
  backgroundColor: alpha(color, dark ? 0.14 : 0.08, dark ? 'rgba(255,255,255,0.07)' : '#F1F5F9'),
  borderColor: alpha(color, dark ? 0.34 : 0.24, dark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)'),
});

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

/** Colour-coded attendance control. With `preview`, each shows the % you'd have after choosing it. */
export const MarkButtons = React.memo(function MarkButtons({ c, future = false, busy = false, onMark, colors, subjectName, preview }) {
  const { dark } = useThemeTokens();
  const [tapped, setTapped] = useState(null);
  const pulseRef = useRef({});
  const getPulse = (key) => {
    if (!pulseRef.current[key]) pulseRef.current[key] = new Animated.Value(1);
    return pulseRef.current[key];
  };
  const triggerPop = (key) => {
    const val = getPulse(key);
    val.setValue(0.94);
    Animated.spring(val, {
      toValue: 1,
      speed: 28,
      bounciness: 6,
      useNativeDriver: true,
    }).start();
  };

  return (
    <View style={[styles.segment, { backgroundColor: colors.inset }]}>
      {STATUSES.map((s) => {
        const locked = s.key === 'present' && future;
        const disabled = busy || locked;
        const active = c.status === s.key;
        const saving = busy && tapped === s.key;
        const pct = fmtPct(preview?.[s.key]);
        const Icon = locked ? Lock : s.icon;
        const solid = colors[s.colorKey];
        const activeBg =
          s.key === 'present' ? colors.okBtn : s.key === 'absent' ? colors.badBtn : colors.ink;
        const activeFg = s.key === 'excused' ? colors.page : '#FFFFFF';
        const idleBg = (pressed) => (pressed ? colors.hover : dark ? 'rgba(255,255,255,0.04)' : colors.surface);
        const fg = active ? activeFg : s.key === 'excused' ? colors.muted : colors.body;
        const iconFg = active ? activeFg : s.key === 'excused' ? colors.muted : solid;
        const scale = getPulse(s.key);

        return (
          <Animated.View key={s.key} style={{ flex: 1, transform: [{ scale }] }}>
            <Pressable
              disabled={disabled}
              hitSlop={{ top: 6, bottom: 6 }}
              onPress={() => {
                setTapped(s.key);
                triggerPop(s.key);
                onMark(c, s.key);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: active, disabled, busy: saving }}
              accessibilityLabel={`Mark ${subjectName ? `${subjectName} ` : ''}${s.label}${pct ? `, attendance ${pct}` : ''}`}
              accessibilityHint={active && !c.lock ? 'Tap again to clear' : undefined}
              style={({ pressed }) => [
                styles.segBtn,
                active
                  ? { backgroundColor: activeBg, borderColor: activeBg }
                  : {
                      backgroundColor: idleBg(pressed),
                      borderColor: colors.line,
                    },
                pressed && { opacity: 0.9 },
                locked && { opacity: 0.45 },
              ]}
            >
              <View style={styles.markLabelRow}>
                {saving ? (
                  <ActivityIndicator size="small" color={fg} style={styles.spinner} />
                ) : (
                  <Icon size={12} color={iconFg} strokeWidth={2.6} />
                )}
                <Text numberOfLines={1} style={[styles.markText, { color: fg }]}>
                  {s.key === 'excused' ? 'Exclude' : s.label}
                </Text>
              </View>
              {pct ? (
                <Text numberOfLines={1} style={[styles.markPct, { color: fg, opacity: active ? 0.9 : 0.8 }]}>
                  {pct}
                </Text>
              ) : null}
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
});

/** One verdict line, e.g. "Can skip · 4 spare". */
export const AdviceLine = React.memo(function AdviceLine({ advice, colors }) {
  const tone = toneFor(colors, advice.toneKey || 'mute');
  return (
    <View style={[styles.advicePill, { backgroundColor: tone.bg, borderColor: tone.bd }]}>
      <View style={[styles.adviceDot, { backgroundColor: tone.solid }]} />
      <Text numberOfLines={2} style={[styles.advice, { color: tone.tx }]}>
        {advice.label}
        {advice.detail ? ` · ${advice.detail}` : ''}
      </Text>
    </View>
  );
});

/* Small status pill. Without a colour it is neutral glass. */
const Chip = ({ icon: Icon, color, textColor, children }) => {
  const { colors, dark } = useThemeTokens();
  const fg = textColor || colors.body;
  return (
    <View style={[styles.chip, color ? tinted(color, dark) : surface(colors, dark)]}>
      {Icon ? <Icon size={11} color={fg} /> : null}
      <Text style={[styles.chipText, { color: fg }]}>{children}</Text>
    </View>
  );
};

export const AttendanceClassRow = React.memo(function AttendanceClassRow({
  c, future = false, readOnly = false, busy = false, next = false, onMark, onOpen, colors, advice,
}) {
  const { dark } = useThemeTokens();

  const official = c.lock === 'official_cancellation';
  const outside = c.lock === 'outside_range';
  const notCounted = c.status === 'not_counted';
  const cancelled = c.status === 'cancelled';
  const causeType = c.cancelledBy?.type;
  const holidayCancelled =
    cancelled &&
    (causeType === 'holiday' ||
      causeType === 'break' ||
      /holiday/i.test(c.cancelledBy?.title || c.reason || ''));
  const K = cancelled
    ? holidayCancelled
      ? KINDS.holiday
      : KINDS[causeType] || KINDS[official ? 'class_cancel' : 'calendar_event']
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
  const total = proj?.total ?? null;
  const showMessage = showAdvice && (total === null || total >= MIN_CLASSES_FOR_MESSAGE);
  const aTone = showMessage ? toneFor(colors, advice.toneKey || 'mute') : null;
  const marked = STATUSES.find((st) => st.key === c.status);
  const isNext = next && !cancelled;
  const nextColor = colors.brandRing;

  // Edge colour follows the situation: cancellation, your mark, then an attendance warning.
  const urgent = advice?.toneKey === 'bad' || advice?.toneKey === 'warn';
  const edge = kTone
    ? kTone.solid
    : marked
      ? colors[marked.colorKey]
      : aTone && urgent
        ? aTone.solid
        : null;

  const time = [c.plannedStartTime || c.start, c.plannedEndTime || c.end].filter(Boolean).join(' – ');
  const meta = [time, c.room, c.group, c.attendanceUnits > 1 && `${c.attendanceUnits} units`]
    .filter(Boolean)
    .join(' · ');
  const note = future
    ? 'You can mark Present once class starts.'
    : c.lock === 'cancelled_by_cause'
      ? 'Marking overrides the cancellation.'
      : '';
  const hasChips = K || outside || notCounted || c.oneOff;

  return (
    <View
      style={[
        styles.card,
        surface(colors, dark, cancelled),
        isNext && { borderColor: nextColor },
        cancelled && { opacity: 0.85 },
      ]}
    >
      {edge ? <View pointerEvents="none" style={[styles.edge, { backgroundColor: edge }]} /> : null}

      <Pressable
        disabled={!onOpen}
        onPress={() => onOpen?.(c)}
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={[name, meta, current && `attendance ${current}`, showMessage && advice.label]
          .filter(Boolean)
          .join(', ')}
        style={({ pressed }) => [styles.head, pressed && { opacity: 0.7 }]}
      >
        <View style={styles.info}>
          <View style={styles.nameRow}>
            <Text
              numberOfLines={1}
              style={[styles.name, { color: cancelled ? colors.muted : colors.ink }, cancelled && !holidayCancelled && styles.struck]}
            >
              {name}
            </Text>
            {isNext ? <Chip textColor={dark ? colors.ink : colors.accent}>Up next</Chip> : null}
          </View>
          {meta ? <Text numberOfLines={1} style={[styles.meta, { color: colors.muted }]}>{meta}</Text> : null}
        </View>
        {current ? (
          <View style={styles.score}>
            <Text style={[styles.scorePct, { color: cancelled ? colors.muted : aTone && urgent ? aTone.tx : colors.ink }]}>
              {current}
            </Text>
            {proj.attended !== null && proj.total !== null ? (
              <Text style={[styles.meta, { color: colors.muted }]}>{`${proj.attended}/${proj.total}`}</Text>
            ) : null}
          </View>
        ) : null}
        {onOpen ? <ChevronRight size={15} color={colors.muted} /> : null}
      </Pressable>

      {hasChips ? (
        <View style={styles.chips}>
          {K ? <Chip icon={K.icon} color={kTone.solid} textColor={kTone.tx}>{K.label}</Chip> : null}
          {K && official ? <Chip icon={Lock}>CR</Chip> : null}
          {outside ? <Chip>Outside semester</Chip> : null}
          {notCounted ? <Chip color={colors.warnSolid} textColor={colors.warnFg}>Not counted</Chip> : null}
          {c.oneOff ? <Chip color={colors.warnSolid} textColor={colors.warnFg}>Extra class</Chip> : null}
        </View>
      ) : null}

      {cancelled && c.reason ? (
        <Text numberOfLines={2} style={[styles.meta, { color: colors.muted }]}>{c.reason}</Text>
      ) : null}

      {showMessage ? <AdviceLine advice={advice} colors={colors} /> : null}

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
});

const tabular = ['tabular-nums'];
const styles = StyleSheet.create({
  card: { borderRadius: 16, paddingVertical: 12, paddingLeft: 16, paddingRight: 14, gap: 8, overflow: 'hidden' },
  edge: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3.5, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  info: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontSize: 14.5, lineHeight: 19.5, fontWeight: '700', letterSpacing: -0.2 },
  struck: { textDecorationLine: 'line-through' },
  meta: { fontSize: 12, lineHeight: 16, fontVariant: tabular },
  score: { alignItems: 'flex-end' },
  scorePct: { fontSize: 16.5, lineHeight: 20, fontWeight: '700', letterSpacing: -0.3, fontVariant: tabular },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 20, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  chipText: { fontSize: 11, fontWeight: '600' },
  advicePill: { alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
  adviceDot: { width: 6, height: 6, borderRadius: 3, flexShrink: 0 },
  advice: { flexShrink: 1, fontSize: 11.5, lineHeight: 16, fontWeight: '600' },
  segment: { flexDirection: 'row', gap: 4, marginTop: 2, padding: 4, borderRadius: 12 },
  segBtn: { flex: 1, minWidth: 0, minHeight: 38, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 5, gap: 1 },
  markLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, maxWidth: '100%' },
  spinner: { width: 12, height: 12, transform: [{ scale: 0.7 }] },
  markText: { fontSize: 12, lineHeight: 15, fontWeight: '600' },
  markPct: { fontSize: 11, lineHeight: 13, fontWeight: '500', fontVariant: tabular },
});

export default AttendanceClassRow;