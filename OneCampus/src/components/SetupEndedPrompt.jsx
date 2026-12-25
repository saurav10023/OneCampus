import React, { useContext, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Archive, CalendarClock, CalendarPlus, Trash2, X } from 'lucide-react-native';
import { errMsg, setupsApi, toDateInput } from '@/api/endpoints';
import { isScheduleEnded } from '@/lib/dates';
import { AuthContext } from '@/context/AuthContext';
import { useNavigate } from '@/lib/router';
import { Alert, Button, fmtDate } from '@/components/Ui';
import { ConfirmDialog } from '@/components/Ux';
import DeleteSetupModal from '@/components/DeleteSetupModal';
import { useThemeTokens } from '@/styles/darkTheme';

const WIDE_BREAKPOINT = 720;
const DANGER = '#E5484D';

const sessionDismissed = new Set();

const dismissKey = (setup) =>
  setup?._id ? `ended:${setup._id}:${toDateInput(setup.endDate)}` : '';

/**
 * Shown on student screens when an active setup's end date has passed.
 * Lets the user archive (keep history read-only), permanently delete, or extend dates.
 * Stacked on phones, single row on tablets and landscape.
 */
export default function SetupEndedPrompt({
  setup,
  extraEndedCount = 0,
  onArchived,
  onDeleted,
  onExtend,
  style,
}) {
  const navigate = useNavigate();
  const auth = useContext(AuthContext);
  const user = auth?.user;
  const refreshUser = auth?.refreshUser;
  const { colors } = useThemeTokens();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;

  const [dismissedKey, setDismissedKey] = useState('');
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveErr, setArchiveErr] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  const key = dismissKey(setup);
  const dismissed = Boolean(key) && (dismissedKey === key || sessionDismissed.has(key));

  const ended = isScheduleEnded({
    endDate: setup?.endDate,
    timezone: setup?.timezone,
    status: setup?.status,
  });

  if (!setup?._id || !ended || dismissed) return null;

  const isCurrent = user?.activeSetupId === setup._id;

  const dismiss = () => {
    if (key) sessionDismissed.add(key);
    setDismissedKey(key);
  };

  const openArchive = () => {
    setArchiveErr('');
    setArchiveOpen(true);
  };

  const extend = () => {
    if (onExtend) onExtend();
    else navigate(`/setups/${setup._id}?tab=settings`);
  };

  const confirmArchive = async () => {
    setArchiveBusy(true);
    setArchiveErr('');
    try {
      await setupsApi.archive(setup._id);
      await refreshUser();
      setArchiveOpen(false);
      if (onArchived) {
        await onArchived(setup);
      } else {
        navigate('/setups', { replace: true });
      }
    } catch (e) {
      setArchiveErr(errMsg(e, 'Could not archive setup'));
    } finally {
      setArchiveBusy(false);
    }
  };

  const handleDeleted = async () => {
    setDeleteOpen(false);
    if (onDeleted) {
      await onDeleted(setup);
    } else {
      navigate('/setups', { replace: true });
    }
  };

  return (
    <>
      <View
        accessibilityRole="summary"
        accessibilityLabel="Semester ended"
        style={[
          s.card,
          wide && s.cardWide,
          { backgroundColor: colors.warnBg, borderColor: colors.warnLine },
          style,
        ]}
      >
        <View style={[s.header, wide && s.headerWide]}>
          <View style={[s.iconTile, { backgroundColor: colors.surface }]}>
            <CalendarClock size={18} color={colors.warnIcon} />
          </View>

          <View style={s.body}>
            <Text style={[s.title, { color: colors.ink }]} numberOfLines={2}>
              {setup.name}
            </Text>
            <Text style={[s.meta, { color: colors.muted }]}>
              Ended {fmtDate(setup.endDate)}
              {extraEndedCount > 0 ? ` · +${extraEndedCount} more` : ''}
            </Text>
          </View>

          {!wide && <CloseButton onPress={dismiss} colors={colors} />}
        </View>

        <View style={[s.actions, wide && s.actionsWide]}>
          <View style={!wide && s.grow}>
            <Button size="sm" onPress={openArchive}>
              <Archive size={14} color="#FFFFFF" />
              Archive
            </Button>
          </View>
          <View style={!wide && s.grow}>
            <Button size="sm" variant="glass" onPress={extend}>
              <CalendarPlus size={14} color={colors.ink} />
              Extend
            </Button>
          </View>
          <Pressable
            onPress={() => setDeleteOpen(true)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Delete setup"
            style={({ pressed }) => [
              s.deleteBtn,
              { backgroundColor: colors.surface, borderColor: colors.warnLine },
              pressed && s.pressed,
            ]}
          >
            <Trash2 size={16} color={DANGER} />
          </Pressable>
        </View>

        {wide && <CloseButton onPress={dismiss} colors={colors} />}
      </View>

      <ConfirmDialog
        open={archiveOpen}
        title="Archive this setup?"
        confirmLabel="Archive setup"
        tone="primary"
        busy={archiveBusy}
        onConfirm={confirmArchive}
        onClose={() => setArchiveOpen(false)}
      >
        <View style={{ gap: 10 }}>
          <Text style={[s.dialogText, { color: colors.body }]}>
            <Text style={{ fontWeight: '700', color: colors.ink }}>{setup.name}</Text> becomes read-only: your classes
            and attendance records stay saved for reference, and you can start a new setup for your next semester.
          </Text>
          {isCurrent ? (
            <Text style={[s.dialogText, { color: colors.body }]}>
              Since it is your current setup, you&apos;ll be taken to Setups to pick or create your next active semester.
            </Text>
          ) : null}
          {archiveErr ? <Alert type="error">{archiveErr}</Alert> : null}
        </View>
      </ConfirmDialog>

      <DeleteSetupModal
        setup={setup}
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onDeleted={handleDeleted}
      />
    </>
  );
}

function CloseButton({ onPress, colors }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Remind me later"
      style={({ pressed }) => [s.closeBtn, pressed && { backgroundColor: colors.surface }]}
    >
      <X size={16} color={colors.muted} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  cardWide: { flexDirection: 'row', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerWide: { flex: 1, minWidth: 0 },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, minWidth: 0 },
  title: { fontSize: 14.5, fontWeight: '700', lineHeight: 19 },
  meta: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 8 },
  actionsWide: { flexWrap: 'nowrap' },
  grow: { flexGrow: 1, flexBasis: 0, minWidth: 96 },
  deleteBtn: {
    width: 40,
    minHeight: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  dialogText: { fontSize: 13.5, lineHeight: 20 },
});