import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronRight, History, Pencil, Redo2, RotateCcw, Undo2 } from 'lucide-react-native';
import { officialSchedulesApi, errMsg } from '@/api/endpoints';
import { Alert, PageSpinner } from '@/components/Ui';
import { useNoteDialog } from '@/components/FormKit';
import { useThemeTokens } from '@/styles/darkTheme';

const api = officialSchedulesApi.actions;
const idOf = (x) => x?._id || x?.id;

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const toDate = (d) => {
  if (!d) return null;
  const dt = new Date(d);
  return Number.isNaN(dt.getTime()) ? null : dt;
};
const timeOf = (dt) =>
  `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
const dayKey = (dt) => (dt ? `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}` : 'unknown');
const dayLabel = (dt) => {
  if (!dt) return 'Earlier';
  const now = new Date();
  const yest = new Date();
  yest.setDate(now.getDate() - 1);
  if (dayKey(dt) === dayKey(now)) return 'Today';
  if (dayKey(dt) === dayKey(yest)) return 'Yesterday';
  return `${dt.getDate()} ${MONTHS_SHORT[dt.getMonth()]}${
    dt.getFullYear() !== now.getFullYear() ? ` ${dt.getFullYear()}` : ''
  }`;
};
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

/* ---------- glass helpers (same look as the Setups screen) ---------- */

const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.10)';

const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: dark ? (pressed ? colors?.hover || '#141A28' : colors?.cardSurface || '#0D1017') : pressed ? colors.inset : colors.surface,
  borderColor: dark ? LINE : colors.line,
  borderTopColor: dark ? 'rgba(255,255,255,0.18)' : colors.line,
});

const alpha = (c, a, fallback) => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fallback;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

/** Icon and colour for each kind of change. */
const kindOf = (a, colors) => {
  if (a.op === 'undo') return { icon: Undo2, color: colors.warnSolid };
  if (a.op === 'redo') return { icon: Redo2, color: colors.accent };
  if (a.op === 'revert') return { icon: RotateCcw, color: colors.badSolid };
  return { icon: Pencil, color: colors.okSolid };
};

const ActionBtn = ({ icon: Icon, label, danger, onPress }) => {
  const { colors, dark } = useThemeTokens();
  const fg = danger ? colors.badIcon : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.btn, surface(colors, dark, pressed)]}
    >
      <Icon size={13} color={fg} />
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

/** One compact row. Tap it to see details and actions. */
const Entry = ({ a, open, onToggle, isAdmin, readOnly, onUndo, onRedo, onRevert }) => {
  const { colors, dark } = useThemeTokens();
  const { icon: Icon, color } = kindOf(a, colors);
  const undone = Boolean(a.undoneBy);
  const dt = toDate(a.createdAt);
  const canUndo = !undone && a.op !== 'undo';
  const canRedo = !undone && a.op === 'undo';
  const hasActions = !readOnly && (canUndo || canRedo || isAdmin);
  const reached = Number(a.affectedStudents);
  const showReached = a.affectedStudents != null && Number.isFinite(reached);
  const meta = [
    a.op && cap(a.op),
    a.actorRole && cap(a.actorRole),
    showReached && `Reached ${reached} student${reached === 1 ? '' : 's'}`,
  ]
    .filter(Boolean)
    .join(' · ');
  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <View style={[styles.entry, { borderTopColor: dark ? LINE : colors.line }]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.entryRow, pressed && { opacity: 0.6 }]}
      >
        <Icon size={13} color={undone ? colors.muted : color} />
        <Text numberOfLines={open ? undefined : 1} style={[styles.summary, { color: undone ? colors.muted : colors.ink }]}>
          {a.summary || 'Change'}
        </Text>
        {undone ? <Text style={[styles.meta, { color: colors.warnFg }]}>Undone</Text> : null}
        {dt ? <Text style={[styles.meta, { color: colors.muted }]}>{timeOf(dt)}</Text> : null}
        <Chevron size={14} color={colors.muted} />
      </Pressable>

      {open ? (
        <View style={styles.details}>
          {meta ? <Text style={[styles.meta, { color: colors.muted }]}>{meta}</Text> : null}
          {a.note ? <Text style={[styles.noteText, { color: colors.body }]}>“{a.note}”</Text> : null}
          {hasActions ? (
            <View style={styles.actions}>
              {canUndo ? <ActionBtn icon={Undo2} label="Undo" onPress={onUndo} /> : null}
              {canRedo ? <ActionBtn icon={Redo2} label="Redo" onPress={onRedo} /> : null}
              {isAdmin ? <ActionBtn icon={RotateCcw} label="Revert" danger onPress={onRevert} /> : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const HistoryPanel = ({ scheduleId, isAdmin, readOnly, version, onChanged }) => {
  const { colors, dark } = useThemeTokens();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ask, noteDialog] = useNoteDialog();
  const [openDays, setOpenDays] = useState({});
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    try {
      const rows = await api.list(scheduleId);
      setList([...rows].sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0)));
      setError('');
    } catch (e) {
      setError(errMsg(e, 'Could not load the history'));
    } finally {
      setLoading(false);
    }
  }, [scheduleId]);

  useEffect(() => {
    load();
  }, [load, version]);

  const act = (fn, a, cfg) =>
    ask({
      ...cfg,
      message: `${cfg.message}${a.summary ? ` (“${a.summary}”)` : ''}`,
      run: async (note) => {
        await fn(scheduleId, idOf(a), note);
        await load();
        onChanged?.();
      },
    });

  const days = useMemo(() => {
    const out = [];
    list.forEach((a) => {
      const dt = toDate(a.createdAt);
      const k = dayKey(dt);
      const last = out[out.length - 1];
      if (last && last.key === k) last.rows.push(a);
      else out.push({ key: k, label: dayLabel(dt), rows: [a] });
    });
    return out;
  }, [list]);

  if (loading) return <PageSpinner />;

  return (
    <View style={styles.page}>
      {error ? <Alert type="error">{error}</Alert> : null}

      {list.length === 0 ? (
        // A failed load shows only the error, not "No changes yet".
        error ? null : (
          <View style={[styles.empty, surface(colors, dark)]}>
            <History size={20} color={colors.muted} />
            <Text style={[styles.dayText, styles.emptyTitle, { color: colors.ink }]}>No changes yet</Text>
            <Text style={[styles.meta, styles.center, { color: colors.muted }]}>
              Every edit you make is recorded here so you can undo mistakes.
            </Text>
          </View>
        )
      ) : (
        days.map((day, d) => {
          // The newest day starts open; the rest start closed.
          const dayOpen = openDays[day.key] ?? d === 0;
          const Chevron = dayOpen ? ChevronDown : ChevronRight;
          return (
          <View key={`${day.key}-${d}`} style={[styles.card, surface(colors, dark)]}>
            <Pressable
              onPress={() => setOpenDays((o) => ({ ...o, [day.key]: !dayOpen }))}
              accessibilityRole="button"
              accessibilityState={{ expanded: dayOpen }}
              style={({ pressed }) => [styles.dayRow, pressed && { opacity: 0.6 }]}
            >
              <Chevron size={15} color={colors.muted} />
              <Text style={[styles.dayText, { color: colors.ink }]}>{day.label}</Text>
              <Text style={[styles.meta, { color: colors.muted }]}>
                {day.rows.length} change{day.rows.length === 1 ? '' : 's'}
              </Text>
            </Pressable>

            {dayOpen && day.rows.map((a) => (
              <Entry
                key={idOf(a)}
                a={a}
                open={openId === idOf(a)}
                onToggle={() => setOpenId((id) => (id === idOf(a) ? null : idOf(a)))}
                isAdmin={isAdmin}
                readOnly={readOnly}
                onUndo={() =>
                  act(api.undo, a, {
                    title: 'Undo change',
                    message: 'This change will be reversed for joined students.',
                    confirmLabel: 'Undo',
                    tone: 'primary',
                  })
                }
                onRedo={() =>
                  act(api.redo, a, {
                    title: 'Redo change',
                    message: 'The undone change will be applied again.',
                    confirmLabel: 'Redo',
                    tone: 'primary',
                  })
                }
                onRevert={() =>
                  act(api.revert, a, {
                    title: 'Revert change (admin)',
                    message: 'This forces the schedule back to how it was before this change.',
                    confirmLabel: 'Revert',
                    tone: 'danger',
                  })
                }
              />
            ))}
          </View>
          );
        })
      )}
      {noteDialog}
    </View>
  );
};

const styles = StyleSheet.create({
  page: { gap: 6 },
  center: { textAlign: 'center' },
  card: { borderRadius: 20, paddingHorizontal: 12 },
  empty: { borderRadius: 22, padding: 18, alignItems: 'center', gap: 6 },
  dayRow: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8 },
  emptyTitle: { flex: 0 },
  dayText: { flex: 1, fontSize: 13, fontWeight: '700', textAlign: 'left' },

  entry: { borderTopWidth: HAIR },
  entryRow: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  summary: { flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 17, fontWeight: '600' },
  meta: { fontSize: 11, lineHeight: 15 },
  details: { paddingLeft: 21, paddingBottom: 8, gap: 4 },
  noteText: { fontSize: 12, lineHeight: 17 },

  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 },
  btn: { minHeight: 30, borderRadius: 12, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5 },
  btnText: { fontSize: 12, fontWeight: '700' },
});

export default HistoryPanel;