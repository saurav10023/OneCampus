import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlertTriangle, ChevronDown, ChevronUp, Lock, SlidersHorizontal } from 'lucide-react-native';
import { setupsApi, errMsg, pick, toDateInput } from '@/api/endpoints';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from '@/lib/router';
import { Alert, Button, Card, Field, Warnings } from '@/components/Ui';
import SetupForm from '@/components/SetupForm';
import { FadeIn, Skeleton } from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

const pretty = (k) =>
  k
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());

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
    if (body[k] === undefined) return;
    if (norm(k, body[k]) !== norm(k, setup[k])) out[k] = body[k];
  });
  return out;
};

const SectionTitle = ({ icon: Icon, title, text, tone = 'brand', colors }) => {
  const t = toneFor(colors, tone === 'bad' ? 'bad' : 'brand');
  return (
    <View style={styles.secTitleRow}>
      <View style={[styles.secIcon, { backgroundColor: t.bg }]}>
        <Icon size={18} color={t.tx} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.secTitle, { color: colors.ink }]}>{title}</Text>
        {text ? <Text style={[styles.secText, { color: colors.muted }]}>{text}</Text> : null}
      </View>
    </View>
  );
};

const SettingsTab = ({ setup, onUpdated, readOnly }) => {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const { colors } = useThemeTokens();
  const brandTone = toneFor(colors, 'brand');
  const okTone = toneFor(colors, 'ok');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);
  const [pendingLeave, setPendingLeave] = useState(null);

  const [impact, setImpact] = useState(null);
  const [impactError, setImpactError] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [alsoUnpublish, setAlsoUnpublish] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [dangerOpen, setDangerOpen] = useState(false);

  const published = Boolean(setup.publishedAs);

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
      if (!leaveOfficial && setup.officialScheduleId && /official|leave/i.test(message)) {
        setPendingLeave(changes);
      }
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
    const touchesScope = SCOPE.some((k) => k in changes);
    if (setup.officialScheduleId && touchesScope) {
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
      await setupsApi.remove(setup._id, confirmName, published ? alsoUnpublish : undefined);
      await refreshUser();
      navigate('/setups', { replace: true });
    } catch (e) {
      setDeleteError(errMsg(e, 'Could not delete the setup'));
      setDeleting(false);
    }
  };

  const impactRows = impact
    ? Object.entries(impact).filter(([, v]) => ['number', 'boolean'].includes(typeof v))
    : [];

  return (
    <View style={{ gap: 16 }}>
      <Card style={styles.card}>
        <SectionTitle
          icon={SlidersHorizontal}
          title="Setup details"
          text="Changing the start or end date re-counts your classes. You will see exactly what changed."
          colors={colors}
        />

        <View style={{ gap: 12 }}>
          {setup.officialScheduleId && !readOnly ? (
            <View
              style={[
                styles.lockNote,
                { backgroundColor: brandTone.bg, borderColor: brandTone.bd },
              ]}
            >
              <Lock size={15} color={brandTone.tx} style={{ marginTop: 2 }} />
              <Text style={[styles.lockText, { color: brandTone.tx }]}>
                This setup follows your CR's official schedule, so branch, section, semester and year are locked. You can still rename it or change dates, timezone and your target. Changing the locked ones means leaving the schedule first.
              </Text>
            </View>
          ) : null}

          {error ? <Alert type="error">{error}</Alert> : null}
          {saved ? (
            <View
              style={[
                styles.savedBox,
                { backgroundColor: okTone.bg, borderColor: okTone.bd },
              ]}
            >
              <Text style={{ color: okTone.tx, fontSize: 13.5, fontWeight: '500' }}>
                Changes saved.
              </Text>
            </View>
          ) : null}
          <Warnings data={saved} />

          {pendingLeave ? (
            <Alert type="warning">
              <View style={{ gap: 10 }}>
                <Text style={{ color: colors.warnFg, fontSize: 13.5, lineHeight: 19 }}>
                  To change{' '}
                  {Object.keys(pendingLeave)
                    .filter((k) => SCOPE.includes(k))
                    .map(pretty)
                    .join(', ')
                    .toLowerCase()}
                  , you must leave the official schedule first. Your subjects and classes are kept, but updates from your CR will stop.
                </Text>
                <View style={styles.btnRow}>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={saving}
                    onPress={() => send(pendingLeave, true)}
                  >
                    Leave official schedule & save
                  </Button>
                  <Button
                    size="sm"
                    variant="glass"
                    disabled={saving}
                    onPress={() => setPendingLeave(null)}
                  >
                    Cancel
                  </Button>
                </View>
              </View>
            </Alert>
          ) : null}

          <SetupForm
            initial={setup}
            submitLabel="Save changes"
            loading={saving}
            disabled={readOnly}
            onSubmit={save}
          />
        </View>
      </Card>

      <Card style={[styles.dangerCard, { borderColor: colors.badLine }]}>
        <TouchableOpacity
          onPress={() => setDangerOpen((v) => !v)}
          activeOpacity={0.75}
          style={styles.dangerTrigger}
        >
          <View style={styles.dangerLeft}>
            <View style={[styles.secIcon, { backgroundColor: colors.badBg }]}>
              <AlertTriangle size={18} color={colors.badFg} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.secTitle, { color: colors.ink }]}>Danger zone</Text>
              <Text style={[styles.secText, { color: colors.muted }]}>
                Delete this setup permanently
              </Text>
            </View>
          </View>
          {dangerOpen ? (
            <ChevronUp size={18} color={colors.muted} />
          ) : (
            <ChevronDown size={18} color={colors.muted} />
          )}
        </TouchableOpacity>

        {dangerOpen ? (
          <FadeIn>
            <View style={[styles.dangerBody, { borderTopColor: colors.badLine }]}>
              <Text style={[styles.dangerWarn, { color: colors.muted }]}>
                This removes the setup and everything inside it. It cannot be undone. If you only want it out of the way, archive it from the Setups page instead.
              </Text>

              {impactError ? <Alert type="error">{impactError}</Alert> : null}
              {!impact && !impactError ? <Skeleton height={64} /> : null}

              {impactRows.length > 0 ? (
                <View style={styles.impactGrid}>
                  {impactRows.map(([k, v]) => (
                    <View key={k} style={[styles.impactCell, { backgroundColor: colors.inset }]}>
                      <Text style={[styles.impactVal, { color: colors.ink }]}>
                        {typeof v === 'boolean' ? (v ? 'Yes' : 'No') : v}
                      </Text>
                      <Text style={[styles.impactKey, { color: colors.muted }]}>{pretty(k)}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {published ? (
                <View
                  style={[
                    styles.pubBox,
                    { backgroundColor: colors.warnBg, borderColor: colors.warnLine },
                  ]}
                >
                  <Text style={[styles.pubTitle, { color: colors.ink }]}>
                    This setup is published for classmates. What should happen to the listing?
                  </Text>
                  <TouchableOpacity
                    onPress={() => setAlsoUnpublish(true)}
                    style={styles.radioRow}
                  >
                    <View
                      style={[
                        styles.radioOuter,
                        { borderColor: alsoUnpublish === true ? colors.accent : colors.lineStrong },
                      ]}
                    >
                      {alsoUnpublish === true ? (
                        <View style={[styles.radioInner, { backgroundColor: colors.accent }]} />
                      ) : null}
                    </View>
                    <Text style={[styles.radioLabel, { color: colors.ink }]}>
                      Take the listing down (copies people already made keep working)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setAlsoUnpublish(false)}
                    style={styles.radioRow}
                  >
                    <View
                      style={[
                        styles.radioOuter,
                        { borderColor: alsoUnpublish === false ? colors.accent : colors.lineStrong },
                      ]}
                    >
                      {alsoUnpublish === false ? (
                        <View style={[styles.radioInner, { backgroundColor: colors.accent }]} />
                      ) : null}
                    </View>
                    <Text style={[styles.radioLabel, { color: colors.ink }]}>
                      Keep it listed (it can no longer be refreshed)
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              <Field
                label="Type the setup name to confirm"
                value={confirmName}
                onChangeText={setConfirmName}
                placeholder={setup.name}
              />
              {deleteError ? <Alert type="error">{deleteError}</Alert> : null}
              <Button
                variant="danger"
                loading={deleting}
                disabled={confirmName !== setup.name || (published && alsoUnpublish === null)}
                onPress={remove}
              >
                Delete setup permanently
              </Button>
            </View>
          </FadeIn>
        ) : null}
      </Card>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 16,
  },
  secTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 16,
  },
  secIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  secText: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  lockNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  lockText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  savedBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dangerCard: {
    padding: 0,
    overflow: 'hidden',
  },
  dangerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 16,
  },
  dangerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dangerBody: {
    borderTopWidth: 1,
    padding: 16,
    gap: 12,
  },
  dangerWarn: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  impactGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  impactCell: {
    minWidth: '46%',
    flex: 1,
    borderRadius: 11,
    padding: 10,
  },
  impactVal: {
    fontSize: 17,
    fontWeight: '700',
  },
  impactKey: {
    fontSize: 11.5,
    marginTop: 2,
  },
  pubBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  pubTitle: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  radioLabel: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
});

export default SettingsTab;
