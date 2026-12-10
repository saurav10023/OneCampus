import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  Archive,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Layers,
  Link2,
  Plus,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { setupsApi, errMsg } from '@/api/endpoints';
import { Alert, Badge, Button, Card, PageHeader, PageSpinner, fmtDate } from '@/components/Ui';
import { ConfirmDialog, FadeIn, Flash, SemesterBar, SkeletonCards, Tabs, useFlash } from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

const NEW_SETUP_PATH = '/onboarding/setup';

const scopeOf = (s) =>
  [s.branch, s.section && `Section ${s.section}`, s.semesterLabel, s.academicYear].filter(Boolean).join(' · ');

const STEPS = [
  { icon: Layers, title: 'Create a setup', text: 'Name your semester and set its start and end dates.' },
  { icon: Link2, title: 'Join your class schedule', text: "Follow your CR's official timetable, or add subjects yourself." },
  { icon: ClipboardCheck, title: 'Mark attendance', text: 'Tap present or absent each day and watch your percentage.' },
];

/* ───────── Small building blocks ───────── */
const ButtonText = ({ color = '#FFFFFF', children }) => <Text style={[styles.btnText, { color }]}>{children}</Text>;

const NewSetupButton = ({ label, onPress }) => (
  <Button size="sm" onPress={onPress}>
    <Plus size={14} color="#FFFFFF" />
    <ButtonText>{label}</ButtonText>
  </Button>
);

const ArchiveIconButton = ({ name, disabled, onPress, colors }) => (
  <TouchableOpacity
    onPress={onPress}
    disabled={disabled}
    hitSlop={8}
    accessibilityRole="button"
    accessibilityLabel={`Archive ${name}`}
    style={[styles.iconBtn, { borderColor: colors.line, backgroundColor: colors.inset, opacity: disabled ? 0.4 : 1 }]}
  >
    <Archive size={15} color={colors.body} />
  </TouchableOpacity>
);

const Progress = ({ setup, showBar = true, colors }) => (
  <View style={styles.progress}>
    {showBar ? <SemesterBar start={setup.startDate} end={setup.endDate} /> : null}
    <Text style={[styles.dateSpan, { color: colors.muted }]}>
      {fmtDate(setup.startDate)} → {fmtDate(setup.endDate)}
    </Text>
  </View>
);

const Heading = ({ setup, large, colors }) => (
  <View style={styles.heading}>
    <Text numberOfLines={1} style={[large ? styles.heroName : styles.itemName, { color: colors.ink }]}>
      {setup.name}
    </Text>
    {scopeOf(setup) ? (
      <Text numberOfLines={2} style={[styles.scope, { color: colors.muted }]}>
        {scopeOf(setup)}
      </Text>
    ) : null}
  </View>
);

/* ───────── Current semester ───────── */
const CurrentSetup = ({ setup, busy, onToday, onManage, onArchive, colors }) => {
  const brand = toneFor(colors, 'brand');
  return (
    <Card style={[styles.card, { borderColor: colors.accent }]}>
      <View style={styles.row}>
        <View style={[styles.chip, { backgroundColor: brand.bg }]}>
          <CheckCircle2 size={12} color={brand.tx} />
          <Text style={[styles.chipText, { color: brand.tx }]}>Current</Text>
        </View>
        {setup.officialScheduleId ? <Badge tone="green">Official</Badge> : null}
        <View style={styles.spacer} />
        <ArchiveIconButton name={setup.name} disabled={busy} onPress={onArchive} colors={colors} />
      </View>

      <Heading setup={setup} large colors={colors} />
      <Progress setup={setup} colors={colors} />

      <View style={styles.actions}>
        <Button size="sm" style={styles.grow} onPress={onToday}>
          <ButtonText>Today's classes</ButtonText>
          <ArrowRight size={14} color="#FFFFFF" />
        </Button>
        <Button size="sm" variant="glass" style={styles.grow} onPress={onManage}>
          <ButtonText color={colors.ink}>Manage</ButtonText>
        </Button>
      </View>
    </Card>
  );
};

/* ───────── Any other semester: tap the title to open it ───────── */
const SetupCard = ({ setup, busy, onOpen, onActivate, onArchive, colors }) => {
  const archived = setup.status === 'archived';
  return (
    <Card style={styles.card}>
      <TouchableOpacity
        onPress={onOpen}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Open ${setup.name}`}
        style={styles.row}
      >
        <View style={[styles.stripe, { backgroundColor: archived ? colors.lineStrong : colors.accent }]} />
        <Heading setup={setup} colors={colors} />
        {archived ? <Badge tone="amber">Archived</Badge> : setup.officialScheduleId ? <Badge tone="green">Official</Badge> : null}
        <ChevronRight size={18} color={colors.muted} />
      </TouchableOpacity>

      <Progress setup={setup} showBar={!archived} colors={colors} />

      {!archived ? (
        <View style={styles.actions}>
          <Button size="sm" variant="glass" loading={busy} onPress={onActivate}>
            <CheckCircle2 size={14} color={colors.ink} />
            <ButtonText color={colors.ink}>Make current</ButtonText>
          </Button>
          <View style={styles.spacer} />
          <ArchiveIconButton name={setup.name} disabled={busy} onPress={onArchive} colors={colors} />
        </View>
      ) : null}
    </Card>
  );
};

/* ───────── First-time and empty states ───────── */
const Onboarding = ({ onCreate, colors }) => {
  const brand = toneFor(colors, 'brand');
  return (
    <FadeIn>
      <Card style={styles.card}>
        <Text style={[styles.heroName, { color: colors.ink }]}>Let's get your semester started</Text>
        <Text style={[styles.scope, { color: colors.muted }]}>Three quick steps and your timetable is ready.</Text>
        <View style={styles.steps}>
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <View key={title} style={[styles.step, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]}>
              <View style={[styles.stepIcon, { backgroundColor: brand.bg }]}>
                <Icon size={17} color={brand.tx} />
              </View>
              <View style={styles.grow}>
                <Text style={[styles.stepTitle, { color: colors.ink }]}>
                  {i + 1}. {title}
                </Text>
                <Text style={[styles.scope, { color: colors.muted }]}>{text}</Text>
              </View>
            </View>
          ))}
        </View>
        <NewSetupButton label="Create my first setup" onPress={onCreate} />
      </Card>
    </FadeIn>
  );
};

const Notice = ({ title, text, action, colors }) => {
  const brand = toneFor(colors, 'brand');
  return (
    <FadeIn>
      <Card style={styles.card}>
        <View style={styles.row}>
          <View style={[styles.stepIcon, { backgroundColor: brand.bg }]}>
            <CalendarDays size={17} color={brand.tx} />
          </View>
          <View style={styles.grow}>
            <Text style={[styles.stepTitle, { color: colors.ink }]}>{title}</Text>
            <Text style={[styles.scope, { color: colors.muted }]}>{text}</Text>
          </View>
        </View>
        {action ? <View style={styles.noticeAction}>{action}</View> : null}
      </Card>
    </FadeIn>
  );
};

const ArchiveDialog = ({ setup, isCurrent, busy, onConfirm, onClose, colors }) => (
  <ConfirmDialog
    open={Boolean(setup)}
    title="Archive this setup?"
    confirmLabel="Archive setup"
    busy={busy}
    onConfirm={onConfirm}
    onClose={onClose}
  >
    <Text style={[styles.dialogText, { color: colors.body }]}>
      <Text style={{ fontWeight: '700', color: colors.ink }}>{setup?.name}</Text> becomes read-only: you can still look at it, but you can no longer change its classes or attendance.
    </Text>
    {isCurrent ? (
      <View style={[styles.warning, { backgroundColor: colors.warnBg, borderColor: colors.warnLine }]}>
        <Text style={[styles.dialogText, { color: colors.warnFg }]}>
          It is your current setup, so you will need to make another one current afterwards.
        </Text>
      </View>
    ) : null}
  </ConfirmDialog>
);

/* ───────── Page ───────── */
const Setups = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();

  const [all, setAll] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [flashMsg, flash] = useFlash();
  const [toArchive, setToArchive] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      setAll(await setupsApi.list());
    } catch (e) {
      setError(errMsg(e, 'Could not load setups'));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  usePullToRefresh(() => Promise.all([load(), refreshUser?.()]));

  const current = useMemo(
    () => all.find((s) => s._id === user?.activeSetupId && s.status !== 'archived'),
    [all, user]
  );
  const counts = useMemo(() => {
    const archived = all.filter((s) => s.status === 'archived').length;
    return { all: all.length, active: all.length - archived, archived };
  }, [all]);

  const showHero = Boolean(current) && filter !== 'archived';
  const visible = all
    .filter((s) => filter === 'all' || (filter === 'archived') === (s.status === 'archived'))
    .filter((s) => !(showHero && s._id === current._id));

  const act = async (id, fn, failText, okText) => {
    setBusyId(id);
    setError('');
    try {
      await fn(id);
      await Promise.all([load(), refreshUser?.()]);
      if (okText) flash(okText);
    } catch (e) {
      setError(errMsg(e, failText));
    } finally {
      setBusyId(null);
    }
  };

  const activate = (s) => act(s._id, setupsApi.activate, 'Could not activate', `"${s.name}" is now your current setup`);

  const confirmArchive = async () => {
    const s = toArchive;
    await act(s._id, setupsApi.archive, 'Could not archive', `"${s.name}" archived`);
    setToArchive(null);
  };

  const create = () => navigate(NEW_SETUP_PATH);

  return (
    <View style={styles.page}>
      <PageHeader
        title="Your setups"
        subtitle="One setup is one semester."
        action={<NewSetupButton label="New setup" onPress={create} />}
      />

      <View style={styles.stack}>
        {error ? <Alert type="error">{error}</Alert> : null}
        <Flash message={flashMsg} />

        {loading ? (
          <PageSpinner compact label="Loading your setups" sub="Gathering your semesters…">
            <SkeletonCards count={3} height={96} />
          </PageSpinner>
        ) : all.length === 0 ? (
          <Onboarding onCreate={create} colors={colors} />
        ) : (
          <>
            {showHero ? (
              <FadeIn>
                <CurrentSetup
                  setup={current}
                  busy={busyId === current._id}
                  onToday={() => navigate('/dashboard')}
                  onManage={() => navigate(`/setups/${current._id}`)}
                  onArchive={() => setToArchive(current)}
                  colors={colors}
                />
              </FadeIn>
            ) : null}

            {!current ? (
              <Notice
                title="No current setup"
                text="Make one of your setups current to open Today, Timetable, Attendance and Calendar."
                action={<NewSetupButton label="Create new setup" onPress={create} />}
                colors={colors}
              />
            ) : null}

            <Tabs
              size="sm"
              value={filter}
              onChange={setFilter}
              items={[
                { key: 'all', label: 'All', count: counts.all },
                { key: 'active', label: 'Active', count: counts.active },
                { key: 'archived', label: 'Archived', count: counts.archived },
              ]}
            />

            {visible.length === 0 ? (
              <Notice
                title={filter === 'archived' ? 'No archived setups' : showHero ? "That's your only active setup" : 'Nothing here'}
                text={filter === 'archived' ? 'Old semesters will appear here when you archive them.' : 'Create another one whenever a new semester begins.'}
                colors={colors}
              />
            ) : (
              visible.map((s, i) => (
                <FadeIn key={s._id} delay={Math.min(i, 6) * 45}>
                  <SetupCard
                    setup={s}
                    busy={busyId === s._id}
                    onOpen={() => navigate(`/setups/${s._id}`)}
                    onActivate={() => activate(s)}
                    onArchive={() => setToArchive(s)}
                    colors={colors}
                  />
                </FadeIn>
              ))
            )}
          </>
        )}
      </View>

      <ArchiveDialog
        setup={toArchive}
        isCurrent={Boolean(toArchive) && toArchive._id === user?.activeSetupId}
        busy={Boolean(toArchive) && busyId === toArchive._id}
        onConfirm={confirmArchive}
        onClose={() => setToArchive(null)}
        colors={colors}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 14 },
  stack: { gap: 10 },
  card: { padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  spacer: { flex: 1 },
  heading: { flex: 1, minWidth: 0 },
  heroName: { fontSize: 18, fontWeight: '700', marginTop: 6 },
  itemName: { fontSize: 15.5, fontWeight: '700' },
  scope: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  stripe: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  chipText: { fontSize: 11.5, fontWeight: '700' },
  progress: { marginTop: 8, gap: 3 },
  dateSpan: { fontSize: 11.5 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  btnText: { fontSize: 13, fontWeight: '600' },
  iconBtn: { width: 32, height: 32, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  steps: { gap: 6, marginVertical: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 10 },
  stepIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  stepTitle: { fontSize: 14, fontWeight: '700' },
  noticeAction: { marginTop: 10, alignItems: 'flex-start' },
  dialogText: { fontSize: 14, lineHeight: 20 },
  warning: { marginTop: 10, borderWidth: 1, borderRadius: 10, padding: 10 },
});

export default Setups;