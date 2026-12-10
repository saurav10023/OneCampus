import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { History, Redo2, RotateCcw, Undo2 } from 'lucide-react-native';
import { officialSchedulesApi, errMsg } from '@/api/endpoints';
import { Alert, Badge, Card, EmptyState, PageSpinner } from '@/components/Ui';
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

const opTone = { undo: 'amber', redo: 'brand', revert: 'red' };

const Chip = ({ icon: Icon, label, color, onPress, colors }) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.75}
    style={[styles.chip, { borderColor: colors.line, backgroundColor: colors.surface }]}
  >
    <Icon size={13} color={color} />
    <Text style={[styles.chipText, { color }]}>{label}</Text>
  </TouchableOpacity>
);

const HistoryPanel = ({ scheduleId, isAdmin, readOnly, version, onChanged }) => {
  const { colors } = useThemeTokens();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ask, noteDialog] = useNoteDialog();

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

  const dotColor = (a) => {
    if (a.undoneBy) return colors.faint;
    if (a.op === 'undo') return colors.warnSolid;
    if (a.op === 'revert') return colors.badFg || '#DC2626';
    if (a.op === 'redo') return colors.accent;
    return colors.okSolid;
  };

  return (
    <View style={{ gap: 12 }}>
      {error ? <Alert type="error">{error}</Alert> : null}

      {list.length === 0 ? (
        <EmptyState
          icon={History}
          title="No changes yet"
          text="Every edit you make is recorded here so you can undo mistakes."
        />
      ) : (
        <>
          <Text style={[styles.count, { color: colors.muted }]}>
            {list.length} change{list.length === 1 ? '' : 's'}
          </Text>

          {days.map((day) => (
            <View key={day.key} style={{ gap: 6 }}>
              <Text style={[styles.dayLabel, { color: colors.muted }]}>{day.label}</Text>
              <Card style={styles.card}>
                {day.rows.map((a, i) => {
                  const aid = idOf(a);
                  const dt = toDate(a.createdAt);
                  const canUndo = !a.undoneBy && a.op !== 'undo';
                  const canRedo = a.op === 'undo' && !a.undoneBy;
                  const reached = Number(a.affectedStudents);
                  const hasActions = !readOnly && (canUndo || canRedo || isAdmin);
                  const isLast = i === day.rows.length - 1;
                  const meta = [
                    dt && timeOf(dt),
                    Number.isFinite(reached) &&
                      a.affectedStudents != null &&
                      `reached ${reached} student${reached === 1 ? '' : 's'}`,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <View key={aid} style={styles.entry}>
                      <View style={styles.rail}>
                        <View style={[styles.dot, { backgroundColor: dotColor(a) }]} />
                        {!isLast ? (
                          <View style={[styles.line, { backgroundColor: colors.lineSoft || colors.line }]} />
                        ) : null}
                      </View>

                      <View style={[styles.body, !isLast && { paddingBottom: 16 }, a.undoneBy ? { opacity: 0.65 } : null]}>
                        <Text style={[styles.summary, { color: colors.ink }]}>
                          {a.summary || 'Change'}
                        </Text>

                        <View style={styles.tagsRow}>
                          {a.op ? <Badge tone={opTone[a.op] || 'neutral'}>{a.op}</Badge> : null}
                          {a.undoneBy ? <Badge tone="amber">Undone</Badge> : null}
                          {a.actorRole ? <Badge>{a.actorRole}</Badge> : null}
                          {meta ? (
                            <Text style={[styles.meta, { color: colors.muted }]}>{meta}</Text>
                          ) : null}
                        </View>

                        {a.note ? (
                          <Text style={[styles.note, { color: colors.body }]}>“{a.note}”</Text>
                        ) : null}

                        {hasActions ? (
                          <View style={styles.actions}>
                            {canUndo ? (
                              <Chip
                                icon={Undo2}
                                label="Undo"
                                color={colors.ink}
                                colors={colors}
                                onPress={() =>
                                  act(api.undo, a, {
                                    title: 'Undo change',
                                    message: 'This change will be reversed for joined students.',
                                    confirmLabel: 'Undo',
                                    tone: 'primary',
                                  })
                                }
                              />
                            ) : null}
                            {canRedo ? (
                              <Chip
                                icon={Redo2}
                                label="Redo"
                                color={colors.ink}
                                colors={colors}
                                onPress={() =>
                                  act(api.redo, a, {
                                    title: 'Redo change',
                                    message: 'The undone change will be applied again.',
                                    confirmLabel: 'Redo',
                                    tone: 'primary',
                                  })
                                }
                              />
                            ) : null}
                            {isAdmin ? (
                              <Chip
                                icon={RotateCcw}
                                label="Revert"
                                color={colors.badFg || '#DC2626'}
                                colors={colors}
                                onPress={() =>
                                  act(api.revert, a, {
                                    title: 'Revert change (admin)',
                                    message:
                                      'This forces the schedule back to how it was before this change.',
                                    confirmLabel: 'Revert',
                                    tone: 'danger',
                                  })
                                }
                              />
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </Card>
            </View>
          ))}
        </>
      )}
      {noteDialog}
    </View>
  );
};

const styles = StyleSheet.create({
  count: { fontSize: 13 },
  dayLabel: { fontSize: 12.5, fontWeight: '600', paddingHorizontal: 4 },
  card: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 14 },
  entry: { flexDirection: 'row', gap: 12 },
  rail: { width: 10, alignItems: 'center' },
  dot: { width: 9, height: 9, borderRadius: 999, marginTop: 5 },
  line: { width: 2, flex: 1, marginTop: 4, borderRadius: 2 },
  body: { flex: 1, minWidth: 0 },
  summary: { fontSize: 14.5, fontWeight: '600', lineHeight: 20 },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 5,
  },
  meta: { fontSize: 12.5 },
  note: { fontSize: 13, fontStyle: 'italic', marginTop: 6, lineHeight: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: { fontSize: 12.5, fontWeight: '600' },
});

export default HistoryPanel;