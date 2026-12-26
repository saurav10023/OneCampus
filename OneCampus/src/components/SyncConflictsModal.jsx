import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { Button, Modal } from '@/components/Ui';
import { subscribeConflictReview, useSyncConflicts } from '@/lib/offlineQueue';
import { useThemeTokens } from '@/styles/darkTheme';

export default function SyncConflictsModal() {
  const { colors } = useThemeTokens();
  const { conflicts, resolve, dismiss } = useSyncConflicts();
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    return subscribeConflictReview(() => {
      setErr('');
      setOpen(true);
    });
  }, []);

  if (!open || !conflicts.length) return null;

  const handle = async (id, mode) => {
    setBusyId(id);
    setErr('');
    const res = await resolve(id, mode);
    setBusyId(null);
    if (!res?.ok && res?.message) setErr(res.message);
  };

  return (
    <Modal open onClose={() => setOpen(false)} title="Sync conflicts">
      <View style={styles.wrap}>
        <Text style={[styles.sub, { color: colors.muted }]}>
          Your CR schedule updated while you were offline. CR changes take priority by default — keep them or override where allowed.
        </Text>
        {err ? <Text style={[styles.err, { color: colors.badFg }]}>{err}</Text> : null}

        {conflicts.map((c) => {
          const busy = busyId === c.id;
          return (
            <View
              key={c.id}
              style={[
                styles.card,
                { backgroundColor: colors.inset, borderColor: colors.line },
              ]}
            >
              <View style={styles.head}>
                <AlertTriangle size={14} color={colors.warnFg} />
                <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
                  {c.title}
                </Text>
                {c.date ? (
                  <Text style={[styles.meta, { color: colors.muted }]}>{c.date}</Text>
                ) : null}
              </View>
              <Text style={[styles.reason, { color: colors.body }]}>
                {c.attemptedStatus ? `Attempted "${c.attemptedStatus}" · ` : ''}
                {c.serverReason}
              </Text>
              <View style={styles.actions}>
                <Button
                  size="sm"
                  variant="glass"
                  disabled={busy}
                  onPress={() => handle(c.id, 'keep_cr')}
                >
                  Keep CR change
                </Button>
                {c.canOverride ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    loading={busy}
                    onPress={() => handle(c.id, 'override')}
                  >
                    Override & mark
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onPress={() => dismiss(c.id)}
                  >
                    Dismiss
                  </Button>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  sub: { fontSize: 13, lineHeight: 18 },
  err: { fontSize: 12.5, fontWeight: '600' },
  card: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, fontSize: 13.5, fontWeight: '700' },
  meta: { fontSize: 11.5, fontWeight: '600' },
  reason: { fontSize: 12.5, lineHeight: 17 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
