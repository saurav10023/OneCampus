import React, { useContext, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { errMsg, setupsApi } from '@/api/endpoints';
import { AuthContext } from '@/context/AuthContext';
import { Alert, Button, Modal } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const DELETE_DELAY = 5;

const DeleteSetupModalInner = ({ setup, onClose, onDeleted, impact: givenImpact = null }) => {
  const refreshUser = useContext(AuthContext)?.refreshUser;
  const { colors, dark } = useThemeTokens();

  const [step, setStep] = useState('confirm'); // 'confirm' | 'counting' | 'deleting'
  const [countdown, setCountdown] = useState(DELETE_DELAY);
  const [alsoUnpublish, setAlsoUnpublish] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [fetchedImpact, setFetchedImpact] = useState(null);

  const published = Boolean(setup?.publishedAs);
  const impact = givenImpact ?? fetchedImpact;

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
      await refreshUser();
      onDeleted?.(setup);
    } catch (e) {
      setDeleteError(errMsg(e, 'Could not delete the setup'));
      setStep('confirm');
    }
  };

  useEffect(() => {
    if (step !== 'counting') return undefined;
    const t = setTimeout(() => {
      if (countdown <= 1) remove();
      else setCountdown((c) => c - 1);
    }, 1000);
    if (typeof t.unref === 'function') t.unref();
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, countdown]);

  const handleClose = () => {
    if (step === 'deleting') return;
    onClose?.();
  };

  const counts = impact?.counts || {};

  return (
    <Modal open onClose={handleClose} title={step === 'confirm' ? 'Delete this setup?' : 'Deleting setup'}>
      {step === 'confirm' ? (
        <View style={s.stack}>
          <Text style={[s.body, { color: colors.body }]}>
            <Text style={{ fontWeight: '700', color: colors.ink }}>{setup?.name}</Text> and everything inside it will be
            permanently deleted. This cannot be undone.
          </Text>

          {impact?.counts ? (
            <View style={s.statsRow}>
              {[
                ['Subjects', counts.subjects ?? 0],
                ['Classes', counts.occurrences ?? 0],
                ['Marks', counts.attendanceRecords ?? 0],
              ].map(([label, value]) => (
                <View key={label} style={[s.statTile, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]}>
                  <Text style={[s.statVal, { color: colors.ink }]}>{value}</Text>
                  <Text style={[s.statLbl, { color: colors.muted }]}>{label}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {published ? (
            <View
              style={[
                s.fieldset,
                {
                  backgroundColor: colors.inset,
                  borderColor: colors.line,
                },
              ]}
            >
              <Text style={[s.legend, { color: colors.ink }]}>
                This setup is published. What should happen to the listing?
              </Text>
              {[
                [true, 'Take the listing down (copies people already made keep working)'],
                [false, 'Keep it listed (it can no longer be refreshed)'],
              ].map(([value, label]) => {
                const selected = alsoUnpublish === value;
                return (
                  <Pressable
                    key={String(value)}
                    onPress={() => setAlsoUnpublish(value)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    style={({ pressed }) => [
                      s.radioRow,
                      {
                        backgroundColor: selected
                          ? dark
                            ? 'rgba(37,99,235,0.16)'
                            : colors.brandBg
                          : pressed
                            ? colors.hover
                            : 'transparent',
                        borderColor: selected ? colors.accent : 'transparent',
                      },
                    ]}
                  >
                    <View
                      style={[
                        s.radioOuter,
                        {
                          borderColor: selected ? colors.accent : colors.lineStrong,
                          backgroundColor: selected ? colors.accent : colors.surface,
                        },
                      ]}
                    >
                      {selected ? <View style={s.radioInner} /> : null}
                    </View>
                    <Text style={[s.radioText, { color: colors.ink }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {deleteError ? <Alert type="error">{deleteError}</Alert> : null}

          <View style={s.btnRow}>
            <Button variant="glass" onPress={handleClose} style={s.flexBtn}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={published && alsoUnpublish === null}
              onPress={() => {
                setDeleteError('');
                setCountdown(DELETE_DELAY);
                setStep('counting');
              }}
              style={s.flexBtn}
            >
              Yes, delete
            </Button>
          </View>
        </View>
      ) : (
        <View style={s.countingWrap}>
          <View
            accessibilityLabel={step === 'counting' ? `${countdown} seconds left` : 'Deleting'}
            style={[s.timerRing, { borderColor: colors.badSolid }]}
          >
            <Text style={[s.timerText, { color: colors.badFg }]}>
              {step === 'counting' ? countdown : '…'}
            </Text>
          </View>
          <Text style={[s.bodyCenter, { color: colors.body }]}>
            {step === 'counting'
              ? `Deletes in ${DELETE_DELAY} seconds unless you stop it.`
              : 'Deleting now. Please wait.'}
          </Text>
          {step === 'counting' ? (
            <Button variant="glass" onPress={handleClose} style={{ width: '100%' }}>
              Stop, keep my setup
            </Button>
          ) : null}
        </View>
      )}
    </Modal>
  );
};

const DeleteSetupModal = ({ open, setup, ...rest }) =>
  open && setup ? <DeleteSetupModalInner key={setup._id} setup={setup} {...rest} /> : null;

export default DeleteSetupModal;

const s = StyleSheet.create({
  stack: { gap: 14, paddingBottom: 6 },
  body: { fontSize: 13.5, lineHeight: 20 },
  bodyCenter: { fontSize: 13.5, lineHeight: 20, textAlign: 'center' },
  statsRow: { flexDirection: 'row', gap: 8 },
  statTile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  statVal: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statLbl: { fontSize: 11, marginTop: 2 },
  fieldset: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  legend: { fontSize: 12.5, fontWeight: '700' },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  radioInner: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#FFFFFF' },
  radioText: { flex: 1, fontSize: 13, lineHeight: 18 },
  btnRow: { flexDirection: 'row', gap: 10 },
  flexBtn: { flex: 1 },
  countingWrap: { alignItems: 'center', gap: 16, paddingVertical: 8 },
  timerRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerText: { fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
