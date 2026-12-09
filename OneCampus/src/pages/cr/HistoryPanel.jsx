import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { History, Redo2, RotateCcw, Undo2 } from 'lucide-react-native';
import { officialSchedulesApi, errMsg } from '@/api/endpoints';
import { Alert, Badge, Button, Card, EmptyState, PageSpinner } from '@/components/Ui';
import { useNoteDialog } from '@/components/FormKit';
import { useThemeTokens } from '@/styles/darkTheme';

const api = officialSchedulesApi.actions;
const idOf = (x) => x?._id || x?.id;

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const when = (d) => {
  if (!d) return '';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${dt.getDate()} ${MONTHS_SHORT[dt.getMonth()]}, ${hh}:${mm}`;
};

const opTone = { undo: 'amber', redo: 'brand', revert: 'red' };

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

  if (loading) return <PageSpinner />;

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
        list.map((a) => {
          const aid = idOf(a);
          const canUndo = !a.undoneBy && a.op !== 'undo';
          const canRedo = a.op === 'undo' && !a.undoneBy;
          const reached = Number(a.affectedStudents);
          const hasActions = !readOnly && (canUndo || canRedo || isAdmin);
          const meta = [
            when(a.createdAt),
            Number.isFinite(reached) &&
              a.affectedStudents != null &&
              `reached ${reached} student${reached === 1 ? '' : 's'}`,
            a.note && `“${a.note}”`,
          ]
            .filter(Boolean)
            .join(' · ');

          return (
            <Card key={aid} style={styles.card}>
              <View style={styles.topRow}>
                <Text style={[styles.summary, { color: colors.ink }]}>
                  {a.summary || 'Change'}
                </Text>
                {a.op ? <Badge tone={opTone[a.op] || 'neutral'}>{a.op}</Badge> : null}
                {a.undoneBy ? <Badge tone="amber">Undone</Badge> : null}
                {a.actorRole ? <Badge>{a.actorRole}</Badge> : null}
              </View>

              {meta ? <Text style={[styles.meta, { color: colors.muted }]}>{meta}</Text> : null}

              {hasActions ? (
                <View style={styles.actions}>
                  {canUndo ? (
                    <Button
                      size="sm"
                      variant="glass"
                      onPress={() =>
                        act(api.undo, a, {
                          title: 'Undo change',
                          message: 'This change will be reversed for joined students.',
                          confirmLabel: 'Undo',
                          tone: 'primary',
                        })
                      }
                    >
                      <Undo2 size={14} color={colors.ink} />
                      <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                        Undo
                      </Text>
                    </Button>
                  ) : null}

                  {canRedo ? (
                    <Button
                      size="sm"
                      variant="glass"
                      onPress={() =>
                        act(api.redo, a, {
                          title: 'Redo change',
                          message: 'The undone change will be applied again.',
                          confirmLabel: 'Redo',
                          tone: 'primary',
                        })
                      }
                    >
                      <Redo2 size={14} color={colors.ink} />
                      <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                        Redo
                      </Text>
                    </Button>
                  ) : null}

                  {isAdmin ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onPress={() =>
                        act(api.revert, a, {
                          title: 'Revert change (admin)',
                          message:
                            'This forces the schedule back to how it was before this change.',
                          confirmLabel: 'Revert',
                          tone: 'danger',
                        })
                      }
                    >
                      <RotateCcw size={14} color={colors.badFg} />
                      <Text style={{ color: colors.badFg, fontSize: 13, fontWeight: '600' }}>
                        Revert
                      </Text>
                    </Button>
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
        })
      )}
      {noteDialog}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  summary: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  meta: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
});

export default HistoryPanel;
