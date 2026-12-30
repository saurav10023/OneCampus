import React, { useContext, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { errMsg, setupsApi } from '@/api/endpoints';
import { AuthContext } from '@/context/AuthContext';
import ConfirmDeleteCountdown, { DELETE_DELAY_SECONDS } from '@/components/ConfirmDeleteCountdown';
import { Alert, Button, Modal } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const LISTING_OPTIONS = [
  { value: true, title: 'Take the listing down', hint: 'Copies people already made keep working' },
  { value: false, title: 'Keep it listed', hint: 'It can no longer be refreshed' },
];

const DeleteSetupModalInner = ({ setup, onClose, onDeleted, impact: givenImpact = null }) => {
  const refreshUser = useContext(AuthContext)?.refreshUser;
  const { colors, dark } = useThemeTokens();
  const { width, fontScale } = useWindowDimensions();
  const stackButtons = width < 340 || fontScale > 1.3;

  const [step, setStep] = useState('confirm'); // 'confirm' | 'counting' | 'deleting'
  const [alsoUnpublish, setAlsoUnpublish] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [fetchedImpact, setFetchedImpact] = useState(null);

  const published = Boolean(setup?.publishedAs);
  const impact = givenImpact ?? fetchedImpact;
  const needsChoice = published && alsoUnpublish === null;

  useEffect(() => {
    if (givenImpact || !setup?._id) return undefined;
    let alive = true;
    setupsApi
      .deleteImpact(setup._id)
      .then((d) => alive && setFetchedImpact(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [setup?._id, givenImpact]);

  const remove = async () => {
    if (!setup?._id) return;
    setStep('deleting');
    try {
      await setupsApi.remove(setup._id, setup.name, published ? alsoUnpublish : undefined);
    } catch (e) {
      setDeleteError(errMsg(e, 'Could not delete the setup'));
      setStep('confirm');
      return;
    }
    // The setup is already gone, so a failed refresh must not report a failed delete.
    try {
      await refreshUser?.();
    } catch {}
    onDeleted?.(setup);
  };

  const handleClose = () => {
    if (step !== 'deleting') onClose?.();
  };

  const startCountdown = () => {
    setDeleteError('');
    setStep('counting');
  };

  return (
    <Modal open onClose={handleClose} title={step === 'confirm' ? 'Delete this setup?' : 'Deleting setup'}>
      <View style={s.container}>
        {step === 'confirm' ? (
          <>
            <Text style={[s.body, { color: colors.body }]}>
              <Text style={[s.name, { color: colors.ink }]}>{setup?.name}</Text> and everything in it will be
              permanently deleted.
            </Text>

            {impact?.counts ? (
              <View style={[s.stats, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]}>
                {[
                  ['Subjects', impact.counts.subjects],
                  ['Classes', impact.counts.occurrences],
                  ['Marks', impact.counts.attendanceRecords],
                ].map(([label, value], i) => (
                  <View
                    key={label}
                    style={[s.stat, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: colors.line }]}
                  >
                    <Text style={[s.statVal, { color: colors.ink }]}>{value ?? 0}</Text>
                    <Text style={[s.statLbl, { color: colors.muted }]}>{label}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {published ? (
              <View style={s.options} accessibilityRole="radiogroup">
                <Text style={[s.legend, { color: colors.ink }]}>This setup is published. Choose one:</Text>
                {LISTING_OPTIONS.map(({ value, title, hint }) => {
                  const selected = alsoUnpublish === value;
                  return (
                    <Pressable
                      key={title}
                      onPress={() => setAlsoUnpublish(value)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      style={({ pressed }) => [
                        s.option,
                        {
                          backgroundColor: selected
                            ? dark
                              ? 'rgba(37,99,235,0.16)'
                              : colors.brandBg
                            : pressed
                              ? colors.hover
                              : colors.inset,
                          borderColor: selected ? colors.accent : colors.lineSoft,
                        },
                      ]}
                    >
                      <View style={[s.radio, { borderColor: selected ? colors.accent : colors.lineStrong }]}>
                        {selected ? <View style={[s.radioDot, { backgroundColor: colors.accent }]} /> : null}
                      </View>
                      <View style={s.optionText}>
                        <Text style={[s.optionTitle, { color: colors.ink }]}>{title}</Text>
                        <Text style={[s.optionHint, { color: colors.muted }]}>{hint}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {deleteError ? <Alert type="error">{deleteError}</Alert> : null}

            <View style={[s.buttons, stackButtons && s.buttonsStacked]}>
              <Button variant="glass" onPress={handleClose} style={!stackButtons && s.flex}>
                Cancel
              </Button>
              <Button variant="danger" disabled={needsChoice} onPress={startCountdown} style={!stackButtons && s.flex}>
                Delete setup
              </Button>
            </View>
          </>
        ) : (
          <ConfirmDeleteCountdown
            seconds={DELETE_DELAY_SECONDS}
            busy={step === 'deleting'}
            itemLabel="my setup"
            onStop={handleClose}
            onComplete={remove}
          />
        )}
      </View>
    </Modal>
  );
};

const DeleteSetupModal = ({ open, setup, ...rest }) =>
  open && setup ? <DeleteSetupModalInner key={setup._id} setup={setup} {...rest} /> : null;

export default DeleteSetupModal;

const s = StyleSheet.create({
  container: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 12, paddingBottom: 4 },
  body: { fontSize: 13.5, lineHeight: 19 },
  name: { fontWeight: '700' },
  stats: { flexDirection: 'row', borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  statVal: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statLbl: { fontSize: 11 },
  options: { gap: 6 },
  legend: { fontSize: 12.5, fontWeight: '700' },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  optionText: { flex: 1 },
  optionTitle: { fontSize: 13, fontWeight: '600' },
  optionHint: { fontSize: 11.5, lineHeight: 15 },
  buttons: { flexDirection: 'row', gap: 8 },
  buttonsStacked: { flexDirection: 'column-reverse' },
  flex: { flex: 1 },
});