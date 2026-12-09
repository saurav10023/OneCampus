import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowLeft, Check } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, useNavigate } from '@/lib/router';
import { setupsApi, errMsg, pick } from '@/api/endpoints';
import { Alert, Button, Card, PageHeader } from '@/components/Ui';
import SetupForm from '@/components/SetupForm';
import OfficialJoin from '@/components/OfficialJoin';
import { useThemeTokens } from '@/styles/darkTheme';
import { useScroll } from '@/ScrollToTop';

const STEPS = [
  { title: 'Create your setup', short: 'Create setup' },
  { title: 'Join your class schedule', short: 'Join schedule' },
];

const Progress = ({ step, colors }) => (
  <View style={styles.progressWrap}>
    <View style={styles.progressHeader}>
      <Text style={[styles.progressTitle, { color: colors.ink }]}>{STEPS[step].title}</Text>
      <Text style={[styles.progressCount, { color: colors.muted }]}>
        Step {step + 1} of {STEPS.length}
      </Text>
    </View>
    <View style={styles.progressBars}>
      {STEPS.map((s, i) => (
        <View
          key={s.title}
          style={[
            styles.progressBar,
            {
              backgroundColor:
                i < step ? colors.okSolid : i === step ? colors.accent : colors.track,
            },
          ]}
        />
      ))}
    </View>
    <View style={styles.progressPills}>
      {STEPS.map((s, i) => (
        <View key={s.title} style={styles.stepPill}>
          <View
            style={[
              styles.stepDot,
              i < step
                ? { backgroundColor: colors.okSolid }
                : i === step
                ? { backgroundColor: colors.accent }
                : { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
            ]}
          >
            {i < step ? (
              <Check size={12} color="#FFFFFF" />
            ) : (
              <Text style={[styles.stepNum, { color: i === step ? '#FFFFFF' : colors.muted }]}>
                {i + 1}
              </Text>
            )}
          </View>
          <Text style={[styles.stepText, { color: i === step ? colors.ink : colors.muted }]}>
            {s.short}
          </Text>
        </View>
      ))}
    </View>
  </View>
);

const Onboarding = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const { scrollToTop } = useScroll();

  const [returning] = useState(() => Boolean(user?.activeSetupId));
  const [hasSetups, setHasSetups] = useState(false);
  const [step, setStep] = useState(0);
  const [setupId, setSetupId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setupsApi
      .list()
      .then((list) => {
        if (alive && list.length > 0) setHasSetups(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    scrollToTop(false);
  }, [step, scrollToTop]);

  const create = async (body) => {
    setSaving(true);
    setError('');
    try {
      const data = await setupsApi.create(body);
      const created = pick(data, 'setup');
      await setupsApi.activate(created._id).catch(() => {});
      await refreshUser();
      setSetupId(created._id);
      setStep(1);
    } catch (e) {
      setError(
        e?.response?.status === 409
          ? `${errMsg(e).replace(/[.\s]+$/, '')}. To replace it, tick "Archive my previous active setup" and try again.`
          : errMsg(e, "We couldn't create your setup. Please check the details and try again.")
      );
    } finally {
      setSaving(false);
    }
  };

  const finish = () => navigate('/dashboard', { replace: true });

  return (
    <View style={styles.page}>
      {(returning || hasSetups) && step === 0 ? (
        <Link to="/setups" style={styles.backLink}>
          <ArrowLeft size={16} color={colors.muted} />
          <Text style={[styles.backText, { color: colors.muted }]}>Back to setups</Text>
        </Link>
      ) : null}

      <PageHeader
        title={returning ? 'New semester' : 'Set up your semester'}
        subtitle={
          returning
            ? 'Create a setup for the new semester, then join your class schedule.'
            : 'This takes about a minute, and you can change everything later.'
        }
      />

      <Progress step={step} colors={colors} />

      {step === 0 ? (
        <Card style={styles.card}>
          {error ? <Alert type="error" style={{ marginBottom: 12 }}>{error}</Alert> : null}
          <SetupForm
            initial={{ branch: user?.branch, section: user?.section }}
            submitLabel="Create setup and continue"
            loading={saving}
            allowArchivePrevious
            onSubmit={create}
          />
        </Card>
      ) : null}

      {step === 1 ? (
        <View style={styles.stepTwo}>
          <Alert type="success">Your setup is ready. Next, add your classes.</Alert>
          <OfficialJoin setupId={setupId} onJoined={finish} autoContinue />
          <View style={[styles.skipRow, { borderTopColor: colors.line }]}>
            <Text style={[styles.skipText, { color: colors.muted }]}>
              No schedule for your class? You can add subjects and classes yourself.
            </Text>
            <Button variant="glass" onPress={finish}>
              Skip for now
            </Button>
          </View>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 20,
  },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    paddingVertical: 4,
  },
  backText: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  progressWrap: {
    marginBottom: 18,
    gap: 8,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  progressCount: {
    fontSize: 12.5,
  },
  progressBars: {
    flexDirection: 'row',
    gap: 6,
  },
  progressBar: {
    flex: 1,
    height: 6,
    borderRadius: 999,
  },
  progressPills: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 2,
  },
  stepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNum: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  stepText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  card: {
    padding: 18,
  },
  stepTwo: {
    gap: 12,
  },
  skipRow: {
    borderTopWidth: 1,
    paddingTop: 16,
    gap: 10,
  },
  skipText: {
    fontSize: 13,
    lineHeight: 19,
  },
});

export default Onboarding;
