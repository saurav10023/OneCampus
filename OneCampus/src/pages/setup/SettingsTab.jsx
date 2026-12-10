import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, ChevronDown, ChevronUp, Lock, Trash2, Undo2 } from 'lucide-react-native';
import { setupsApi, errMsg, pick, toDateInput } from '@/api/endpoints';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from '@/lib/router';
import { Alert, Button, Card, Warnings } from '@/components/Ui';
import SetupForm from '@/components/SetupForm';
import { FadeIn, Skeleton } from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';

const UNDO_SECONDS = 5;
const pretty = (k) => k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const SCOPE = ['academicYear', 'semesterLabel', 'branch', 'section'];
const FIELDS = ['name', ...SCOPE, 'startDate', 'endDate', 'timezone', 'targetPercentage'];

const norm = (k, v) => {
  if (k === 'startDate' || k === 'endDate') return toDateInput(v);
  if (k === 'targetPercentage') return Number(v);
  return String(v ?? '');
};

const diff = (setup, body) => {
  const out = {};
  FIELDS.forEach((k) => {
    if (body[k] !== undefined && norm(k, body[k]) !== norm(k, setup[k])) out[k] = body[k];
  });
  return out;
};

const Btn = ({ label, icon: Icon, onPress, bg, fg, disabled, style }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    style={({ pressed }) => [styles.btn, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }, style]}
  >
    {Icon ? <Icon size={15} color={fg} /> : null}
    <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
  </Pressable>
);

const SettingsTab = ({ setup, onUpdated, readOnly }) => {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const { colors } = useThemeTokens();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);
  const [pendingLeave, setPendingLeave] = useState(null);

  const [impact, setImpact] = useState(null);
  const [impactError, setImpactError] = useState('');
  const [alsoUnpublish, setAlsoUnpublish] = useState(null);
  const [dangerOpen, setDangerOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [countdown, setCountdown] = useState(null); // seconds left before deleting
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const published = Boolean(setup.publishedAs);
  const needsChoice = published && alsoUnpublish === null;

  useEffect(() => {
    let alive = true;
    setupsApi
      .deleteImpact(setup._id)
      .then((d) => alive && setImpact(d))
      .catch((e) => alive && setImpactError(errMsg(e, 'Could not load delete preview')));
    return () => {
      alive = false;
    };
  }, [setup._id]);

  const send = async (changes, leaveOfficial) => {
    setSaving(true);
    setError('');
    setSaved(null);
    try {
      const payload = leaveOfficial ? { ...changes, leaveOfficial: true } : changes;
      const data = await setupsApi.update(setup._id, payload);
      onUpdated({ ...setup, ...pick(data, 'setup') });
      setSaved(data);
      setPendingLeave(null);
    } catch (e) {
      const message = errMsg(e, 'Could not save changes');
      if (!leaveOfficial && setup.officialScheduleId && /official|leave/i.test(message)) setPendingLeave(changes);
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const save = async (body) => {
    setSaved(null);
    setError('');
    const changes = diff(setup, body);
    if (Object.keys(changes).length === 0) {
      setError('Nothing was changed.');
      return;
    }
    if (setup.officialScheduleId && SCOPE.some((k) => k in changes)) {
      setPendingLeave(changes);
      return;
    }
    setPendingLeave(null);
    await send(changes, false);
  };

  const remove = async () => {
    setDeleting(true);
    setDeleteError('');
    try {
      await setupsApi.remove(setup._id, setup.name, published ? alsoUnpublish : undefined);
      await refreshUser();
      navigate('/setups', { replace: true });
    } catch (e) {
      setDeleteError(errMsg(e, 'Could not delete the setup'));
      setDeleting(false);
    }
  };

  const removeRef = useRef(remove);
  removeRef.current = remove;

  const cancelDelete = () => {
    setCountdown(null);
    setConfirming(false);
  };

  // Delete only after the countdown ends. Leaving this screen clears the timer.
  useEffect(() => {
    if (countdown === null) return undefined;
    const timer = setTimeout(() => {
      if (countdown > 1) setCountdown(countdown - 1);
      else {
        cancelDelete();
        removeRef.current();
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  // Sending the app to the background also cancels a pending delete.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state !== 'active' && cancelDelete());
    return () => sub.remove();
  }, []);

  const impactText = impact
    ? Object.entries(impact)
        .filter(([, v]) => ['number', 'boolean'].includes(typeof v))
        .map(([k, v]) => `${pretty(k)}: ${typeof v === 'boolean' ? (v ? 'yes' : 'no') : v}`)
        .join(', ')
    : '';

  return (
    <View style={{ gap: 12 }}>
      {setup.officialScheduleId && !readOnly ? (
        <View style={[styles.note, { backgroundColor: colors.brandBg }]}>
          <Lock size={14} color={colors.brandFg} />
          <Text style={[styles.sub, styles.flex, { color: colors.brandFg }]}>
            Following your CR's schedule. Changing branch, section, semester or year means leaving it.
          </Text>
        </View>
      ) : null}

      <SetupForm initial={setup} submitLabel="Save changes" loading={saving} disabled={readOnly} onSubmit={save} />

      <Text style={[styles.sub, { color: colors.muted }]}>Changing the start or end date re-counts your classes.</Text>

      {/* Results sit beside the Save button so they are seen */}
      {error ? <Alert type="error">{error}</Alert> : null}
      {saved ? (
        <View style={[styles.note, { backgroundColor: colors.okBg }]}>
          <Check size={14} color={colors.okIcon} />
          <Text style={[styles.title, { color: colors.ink }]}>Changes saved</Text>
        </View>
      ) : null}
      <Warnings data={saved} />

      {pendingLeave ? (
        <Alert type="warning">
          <View style={{ gap: 8 }}>
            <Text style={[styles.sub, { color: colors.warnFg }]}>
              To change {Object.keys(pendingLeave).filter((k) => SCOPE.includes(k)).map(pretty).join(', ').toLowerCase()}, you must leave
              the official schedule. Your subjects and classes are kept, but CR updates stop.
            </Text>
            <View style={styles.wrap}>
              <Button size="sm" variant="danger" loading={saving} onPress={() => send(pendingLeave, true)}>
                Leave and save
              </Button>
              <Button size="sm" variant="glass" disabled={saving} onPress={() => setPendingLeave(null)}>
                Cancel
              </Button>
            </View>
          </View>
        </Alert>
      ) : null}

      <Card style={[styles.danger, { borderColor: colors.badLine }]}>
        <Pressable
          onPress={() => {
            cancelDelete();
            setDangerOpen((v) => !v);
          }}
          disabled={deleting}
          accessibilityRole="button"
          accessibilityState={{ expanded: dangerOpen }}
          style={styles.dangerHead}
        >
          <Trash2 size={17} color={colors.badFg} />
          <Text style={[styles.title, styles.flex, { color: colors.ink }]}>Delete setup</Text>
          {dangerOpen ? <ChevronUp size={16} color={colors.faint} /> : <ChevronDown size={16} color={colors.faint} />}
        </Pressable>

        {dangerOpen ? (
          <FadeIn>
            <View style={styles.dangerBody}>
              <Text style={[styles.sub, { color: colors.muted }]}>
                Permanently removes this setup and everything in it. To only hide it, archive it from the Setups page.
              </Text>
              {impactError ? <Alert type="error">{impactError}</Alert> : null}
              {!impact && !impactError ? <Skeleton height={18} /> : null}
              {impactText ? <Text style={[styles.sub, { color: colors.body }]}>{impactText}</Text> : null}

              {published ? (
                <View style={{ gap: 6 }}>
                  <Text style={[styles.sub, { color: colors.ink, fontWeight: '700' }]}>Your published listing</Text>
                  <View style={styles.wrap}>
                    {[
                      [true, 'Take it down'],
                      [false, 'Keep it listed'],
                    ].map(([value, label]) => {
                      const on = alsoUnpublish === value;
                      return (
                        <Btn
                          key={label}
                          label={label}
                          bg={on ? colors.accent : colors.inset}
                          fg={on ? '#FFFFFF' : colors.body}
                          disabled={countdown !== null || deleting}
                          onPress={() => setAlsoUnpublish(value)}
                          style={styles.flex}
                        />
                      );
                    })}
                  </View>
                  {alsoUnpublish !== null ? (
                    <Text style={[styles.sub, { color: colors.muted }]}>
                      {alsoUnpublish ? 'Copies people already made keep working.' : 'The listing can no longer be refreshed.'}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {deleteError ? <Alert type="error">{deleteError}</Alert> : null}

              {countdown !== null ? (
                <View style={[styles.undoBar, { backgroundColor: colors.inset }]} accessibilityLiveRegion="polite">
                  <View style={styles.undoRow}>
                    <Text style={[styles.title, styles.flex, { color: colors.ink }]}>Deleting in {countdown}s</Text>
                    <Btn label="Undo" icon={Undo2} bg={colors.accent} fg="#FFFFFF" onPress={cancelDelete} />
                  </View>
                  <View style={[styles.progress, { backgroundColor: colors.badFg, width: `${(countdown / UNDO_SECONDS) * 100}%` }]} />
                </View>
              ) : confirming ? (
                <View style={styles.wrap}>
                  <Btn label="Dismiss" bg={colors.inset} fg={colors.ink} onPress={cancelDelete} style={styles.flex} />
                  <Btn label="Yes, delete" bg={colors.badFg} fg="#FFFFFF" disabled={needsChoice} onPress={() => setCountdown(UNDO_SECONDS)} style={styles.flex} />
                </View>
              ) : (
                <Button variant="danger" loading={deleting} disabled={needsChoice} onPress={() => setConfirming(true)}>
                  Delete setup
                </Button>
              )}
            </View>
          </FadeIn>
        ) : null}
      </Card>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, padding: 10 },
  title: { fontSize: 14, fontWeight: '700' },
  sub: { fontSize: 12.5, lineHeight: 18 },
  danger: { padding: 0, borderRadius: 16, overflow: 'hidden' },
  dangerHead: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  dangerBody: { paddingHorizontal: 14, paddingBottom: 14, gap: 10 },
  btn: { height: 40, paddingHorizontal: 14, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  btnText: { fontSize: 13, fontWeight: '700' },
  undoBar: { borderRadius: 14, overflow: 'hidden' },
  undoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, paddingLeft: 12 },
  progress: { height: 3 },
});

export default SettingsTab;