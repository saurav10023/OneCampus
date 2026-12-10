import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  ImagePlus,
  Link2,
  PencilLine,
  TrendingUp,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, useNavigate } from '@/lib/router';
import { setupsApi, errMsg, pick } from '@/api/endpoints';
import { Alert, Button, Card } from '@/components/Ui';
import { FadeIn } from '@/components/Ux';
import SetupForm from '@/components/SetupForm';
import OfficialJoin from '@/components/OfficialJoin';
import ImportToSetup from '@/components/ImportToSetup';
import { BetaBadge } from '@/components/ImportBetaWarning';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';
import { useScroll } from '@/ScrollToTop';

const STEPS = ['Semester details', 'Add classes'];

const CHIPS = [
  { icon: Clock, label: 'Timetable' },
  { icon: TrendingUp, label: 'Attendance' },
  { icon: Bell, label: 'CR updates' },
];

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/* ───────── Tinted welcome card with rings ───────── */
const Hero = ({ eyebrow, title, text, chips, colors }) => {
  const brand = toneFor(colors, 'brand');
  return (
    <View style={[styles.hero, { backgroundColor: brand.bg, borderColor: brand.bd }]}>
      <View style={[styles.ring, styles.ringOuter, { borderColor: brand.bd }]} />
      <View style={[styles.ring, styles.ringInner, { borderColor: brand.bd }]} />
      <Text style={[styles.eyebrow, { color: colors.accent }]}>{eyebrow}</Text>
      <Text numberOfLines={2} style={[styles.heroTitle, { color: colors.ink }]}>{title}</Text>
      <Text style={[styles.heroText, { color: colors.body }]}>{text}</Text>
      {chips ? (
        <View style={styles.chips}>
          {CHIPS.map(({ icon: Icon, label }) => (
            <View key={label} style={[styles.chip, { backgroundColor: colors.surface, borderColor: brand.bd }]}>
              <Icon size={12} color={colors.accent} />
              <Text style={[styles.chipText, { color: colors.body }]}>{label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
};

/* ───────── Segmented step indicator ───────── */
const Stepper = ({ step, colors }) => (
  <View
    style={[styles.segment, { backgroundColor: colors.inset, borderColor: colors.line }]}
    accessibilityRole="progressbar"
    accessibilityLabel={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}
  >
    {STEPS.map((label, i) => {
      const on = i === step;
      return (
        <View key={label} style={[styles.segItem, on && { backgroundColor: colors.surface, borderColor: colors.line }]}>
          {i < step ? (
            <Check size={14} color={colors.accent} />
          ) : (
            <Text style={[styles.segNum, { color: on ? colors.accent : colors.muted }]}>{i + 1}</Text>
          )}
          <Text style={[styles.segText, { color: on ? colors.ink : colors.muted }]}>{label}</Text>
        </View>
      );
    })}
  </View>
);

const CardLabel = ({ icon: Icon, label, hint, colors }) => (
  <View style={styles.cardLabel}>
    <Icon size={13} color={colors.accent} />
    <Text style={[styles.cardLabelText, { color: colors.muted }]}>{label}</Text>
    <Text style={[styles.cardHint, { color: colors.muted }]}>{hint}</Text>
  </View>
);

const OptionRow = ({ icon: Icon, title, badge, text, onPress, colors }) => {
  const brand = toneFor(colors, 'brand');
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={[styles.option, { backgroundColor: colors.inset, borderColor: colors.line }]}
    >
      <View style={[styles.avatar, { backgroundColor: brand.bg, borderColor: brand.bd }]}>
        <Icon size={16} color={colors.accent} />
      </View>
      <View style={styles.grow}>
        <View style={styles.optionTitleRow}>
          <Text style={[styles.optionTitle, { color: colors.ink }]}>{title}</Text>
          {badge}
        </View>
        <Text numberOfLines={1} style={[styles.optionText, { color: colors.muted }]}>{text}</Text>
      </View>
      <ChevronRight size={16} color={colors.muted} />
    </TouchableOpacity>
  );
};

const OrDivider = ({ label, colors }) => (
  <View style={styles.divider}>
    <View style={[styles.dividerLine, { backgroundColor: colors.line }]} />
    <Text style={[styles.dividerText, { color: colors.muted }]}>{label}</Text>
    <View style={[styles.dividerLine, { backgroundColor: colors.line }]} />
  </View>
);

/* ───────── Step 1: semester details ───────── */
const DetailsStep = ({ user, saving, error, onSubmit, colors }) => (
  <FadeIn style={styles.stack}>
    {error ? <Alert type="error">{error}</Alert> : null}
    <Card style={styles.card}>
      <CardLabel icon={PencilLine} label="YOUR SEMESTER" hint="Editable later" colors={colors} />
      <SetupForm
        initial={{ branch: user?.branch, section: user?.section }}
        submitLabel="Create setup and continue"
        loading={saving}
        allowArchivePrevious
        onSubmit={onSubmit}
      />
    </Card>
  </FadeIn>
);

/* ───────── Step 2: add classes ───────── */
const ClassesStep = ({ setupId, imported, onImport, onManual, onFinish, colors }) => (
  <FadeIn style={styles.stack}>
    {imported ? (
      <>
        <Alert type="success">Import finished. You're ready to go.</Alert>
        <Button onPress={onFinish}>
          <Text style={styles.primaryText}>Go to today's classes</Text>
          <ArrowRight size={15} color="#FFFFFF" />
        </Button>
      </>
    ) : null}

    <Card style={styles.card}>
      <CardLabel icon={Link2} label="JOIN SCHEDULE" hint="Quickest way" colors={colors} />
      <OfficialJoin setupId={setupId} onJoined={onFinish} autoContinue />
      <OrDivider label="or add them another way" colors={colors} />
      <View style={styles.options}>
        <OptionRow icon={ImagePlus} title="Import from images" badge={<BetaBadge />} text="Photo or screenshot of your timetable" onPress={onImport} colors={colors} />
        <OptionRow icon={BookOpen} title="Add them myself" text="Subjects first, then weekly classes" onPress={onManual} colors={colors} />
      </View>
    </Card>

    {!imported ? (
      <TouchableOpacity onPress={onFinish} accessibilityRole="button" style={styles.skip}>
        <Text style={[styles.skipText, { color: colors.muted }]}>Skip for now</Text>
      </TouchableOpacity>
    ) : null}
  </FadeIn>
);

/* ───────── Page ───────── */
const Onboarding = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const { scrollToTop } = useScroll();

  const [returning] = useState(() => Boolean(user?.activeSetupId));
  const [hasSetups, setHasSetups] = useState(false);
  const [created, setCreated] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notCurrent, setNotCurrent] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [imported, setImported] = useState(false);

  const step = created ? 1 : 0;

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

  // The submit button is at the bottom of the form, so bring errors and new steps into view.
  useEffect(() => {
    scrollToTop(false);
  }, [step, error, imported, scrollToTop]);

  const create = async (body) => {
    setSaving(true);
    setError('');
    try {
      const data = await setupsApi.create(body);
      const setup = pick(data, 'setup');
      // The setup exists from here on, so a failure below must not look like a failed create.
      await setupsApi.activate(setup._id).catch(() => setNotCurrent(true));
      await refreshUser?.()?.catch(() => {});
      setCreated(setup);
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
          <ArrowLeft size={15} color={colors.muted} />
          <Text style={[styles.backText, { color: colors.muted }]}>Back to setups</Text>
        </Link>
      ) : null}

      <View style={styles.top}>
        {step === 0 ? (
          <Hero
            eyebrow={greeting().toUpperCase()}
            title={returning ? 'New semester' : 'Set up your semester'}
            text="Takes about a minute. Change anything later."
            chips
            colors={colors}
          />
        ) : (
          <Hero
            eyebrow="SETUP CREATED"
            title={created.name ? `${created.name} is ready` : 'Your setup is ready'}
            text="One last step: add your classes."
            colors={colors}
          />
        )}
        <Stepper step={step} colors={colors} />
      </View>

      {step === 0 ? (
        <DetailsStep user={user} saving={saving} error={error} onSubmit={create} colors={colors} />
      ) : (
        <>
          {notCurrent ? (
            <View style={styles.notice}>
              <Alert type="warning">We couldn't make this your current setup. Open All setups and tap "Make current".</Alert>
            </View>
          ) : null}
          <ClassesStep
            setupId={created._id}
            imported={imported}
            onImport={() => setImportOpen(true)}
            onManual={() => navigate(`/setups/${created._id}?tab=subjects`, { replace: true })}
            onFinish={finish}
            colors={colors}
          />
          <ImportToSetup open={importOpen} onClose={() => setImportOpen(false)} setup={created} onDone={() => setImported(true)} />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 12 },
  stack: { gap: 10 },
  top: { gap: 10, marginBottom: 10 },
  grow: { flex: 1, minWidth: 0 },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, paddingVertical: 4 },
  backText: { fontSize: 13, fontWeight: '600' },
  hero: { overflow: 'hidden', borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12 },
  ring: { position: 'absolute', borderWidth: 1.5, borderRadius: 999 },
  ringOuter: { width: 130, height: 130, top: -62, right: -36 },
  ringInner: { width: 80, height: 80, top: -37, right: -11 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  heroTitle: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  heroText: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  chipText: { fontSize: 11.5, fontWeight: '600' },
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, padding: 3 },
  segItem: { flex: 1, height: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 11, borderWidth: 1, borderColor: 'transparent' },
  segNum: { fontSize: 12, fontWeight: '800' },
  segText: { fontSize: 13, fontWeight: '700' },
  card: { padding: 14, borderRadius: 20 },
  cardLabel: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  cardLabelText: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8 },
  cardHint: { marginLeft: 'auto', fontSize: 12 },
  notice: { marginBottom: 10 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 10 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12 },
  options: { gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 9 },
  avatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  optionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  optionTitle: { fontSize: 14, fontWeight: '700' },
  optionText: { fontSize: 12, marginTop: 1 },
  primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  skip: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 16 },
  skipText: { fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
});

export default Onboarding;