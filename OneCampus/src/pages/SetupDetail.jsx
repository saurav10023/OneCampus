import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  ImagePlus,
  Link2,
  Settings,
  Target,
  Timer,
  UserPen,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, useNavigate, useParams, useSearchParams } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { setupsApi, errMsg } from '@/api/endpoints';
import { Alert, Button, Card, PageSpinner, fmtDate } from '@/components/Ui';
import SubjectsTab from './setup/SubjectsTab';
import ClassesTab from './setup/ClassesTab';
import CalendarTab from './setup/CalendarTab';
import SettingsTab from './setup/SettingsTab';
import OfficialJoin from '@/components/OfficialJoin';
import ImportToSetup from '@/components/ImportToSetup';
import { BetaBadge } from '@/components/ImportBetaWarning';
import { FadeIn, Flash, SemesterBar, Skeleton, useFlash } from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

const TABS = [
  { key: 'subjects', label: 'Subjects', icon: BookOpen },
  { key: 'classes', label: 'Classes', icon: CalendarClock },
  { key: 'calendar', label: 'Calendar', icon: CalendarRange },
  { key: 'official', label: 'Official', icon: Link2 },
  { key: 'settings', label: 'Settings', icon: Settings },
];

const daysUntil = (d) => {
  if (!d) return null;
  const end = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(end.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((end - today) / 86400000);
};

const semesterNote = (setup) => {
  const toEnd = daysUntil(setup.endDate);
  const toStart = daysUntil(setup.startDate);
  if (toStart != null && toStart > 0) return `Starts in ${toStart} day${toStart === 1 ? '' : 's'}`;
  if (toEnd == null) return null;
  if (toEnd < 0) return 'Semester ended';
  if (toEnd === 0) return 'Last day today';
  return `${toEnd} day${toEnd === 1 ? '' : 's'} left`;
};

const scopeOf = (s) =>
  [s.branch, s.section && `Section ${s.section}`, s.semesterLabel, s.academicYear].filter(Boolean).join(' · ');

/* ───────── Small building blocks ───────── */
const BackLink = ({ color, label }) => (
  <Link to="/setups" style={styles.backRow}>
    <ArrowLeft size={15} color={color} />
    <Text style={[styles.backText, { color }]}>{label}</Text>
  </Link>
);

const Chip = ({ icon: Icon, label, tone, colors }) => {
  const t = toneFor(colors, tone);
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }]}>
      {Icon ? <Icon size={12} color={t.tx} /> : null}
      <Text style={[styles.chipText, { color: t.tx }]}>{label}</Text>
    </View>
  );
};

const Stat = ({ icon: Icon, label, value, onPress, colors }) => {
  const Box = onPress ? TouchableOpacity : View;
  return (
    <Box
      {...(onPress ? { onPress, activeOpacity: 0.7, accessibilityRole: 'button', accessibilityLabel: `${label}: ${value}` } : null)}
      style={[styles.stat, { backgroundColor: colors.inset, borderColor: colors.lineSoft }]}
    >
      <View style={styles.statHead}>
        <Icon size={12} color={colors.muted} />
        <Text numberOfLines={1} style={[styles.statLabel, { color: colors.muted }]}>{label}</Text>
      </View>
      <Text numberOfLines={2} style={[styles.statValue, { color: colors.ink }]}>{value}</Text>
    </Box>
  );
};

const ActionButton = ({ icon: Icon, label, badge, primary, trailing, loading, onPress, colors }) => {
  const color = primary ? '#FFFFFF' : colors.ink;
  return (
    <Button size="sm" variant={primary ? undefined : 'glass'} loading={loading} onPress={onPress} style={styles.grow}>
      {!trailing ? <Icon size={14} color={color} /> : null}
      <Text numberOfLines={1} style={[styles.btnText, { color, flexShrink: 1 }]}>{label}</Text>
      {badge}
      {trailing ? <Icon size={14} color={color} /> : null}
    </Button>
  );
};

/* ───────── Header card ───────── */
const SetupHeader = ({ setup, isCurrent, activating, onImport, onToday, onActivate, onSettings, colors }) => {
  const readOnly = setup.status === 'archived';
  const official = Boolean(setup.officialScheduleId);
  const scope = scopeOf(setup);
  return (
    <Card style={[styles.header, isCurrent ? { borderColor: colors.accent } : null]}>
      {isCurrent || readOnly || official ? (
        <View style={styles.chipsRow}>
          {isCurrent ? <Chip icon={CheckCircle2} label="Current" tone="brand" colors={colors} /> : null}
          {readOnly ? <Chip label="Archived" tone="warn" colors={colors} /> : null}
          {official ? <Chip icon={Link2} label="Official schedule" tone="brand" colors={colors} /> : null}
        </View>
      ) : null}

      <Text numberOfLines={2} style={[styles.title, { color: colors.ink }]}>{setup.name}</Text>
      {scope ? <Text style={[styles.scope, { color: colors.muted }]}>{scope}</Text> : null}

      <View style={styles.progress}>
        {!readOnly ? <SemesterBar start={setup.startDate} end={setup.endDate} /> : null}
        <Text style={[styles.dates, { color: colors.muted }]}>
          {fmtDate(setup.startDate)} → {fmtDate(setup.endDate)}
        </Text>
      </View>

      <View style={styles.stats}>
        <Stat icon={Timer} label="Semester" value={semesterNote(setup) || '—'} colors={colors} />
        <Stat
          icon={Target}
          label="Target"
          value={setup.targetPercentage != null ? `${setup.targetPercentage}%` : 'Not set'}
          onPress={onSettings}
          colors={colors}
        />
        <Stat icon={official ? Link2 : UserPen} label="Source" value={official ? "CR's schedule" : 'Added by you'} colors={colors} />
      </View>

      {!readOnly ? (
        <View style={styles.actions}>
          <ActionButton icon={ImagePlus} label="Import images" badge={<BetaBadge />} onPress={onImport} colors={colors} />
          {isCurrent ? (
            <ActionButton icon={ArrowRight} trailing primary label="Today's classes" onPress={onToday} colors={colors} />
          ) : (
            <ActionButton icon={CheckCircle2} primary label="Make current" loading={activating} onPress={onActivate} colors={colors} />
          )}
        </View>
      ) : null}
    </Card>
  );
};

/* ───────── All five sections visible at once, no sideways scrolling ───────── */
const SectionTabs = ({ value, onChange, colors }) => (
  <View style={[styles.tabs, { backgroundColor: colors.inset, borderColor: colors.line }]}>
    {TABS.map(({ key, label, icon: Icon }) => {
      const on = value === key;
      return (
        <TouchableOpacity
          key={key}
          onPress={() => onChange(key)}
          activeOpacity={0.75}
          accessibilityRole="tab"
          accessibilityState={{ selected: on }}
          style={[styles.tab, on ? { backgroundColor: colors.accent } : null]}
        >
          <Icon size={17} color={on ? '#FFFFFF' : colors.body} />
          <Text numberOfLines={1} style={[styles.tabText, { color: on ? '#FFFFFF' : colors.body }]}>{label}</Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const TabContent = ({ tab, setupId, setup, onUpdated, readOnly }) => {
  if (tab === 'classes') return <ClassesTab setupId={setupId} setup={setup} readOnly={readOnly} />;
  if (tab === 'calendar') return <CalendarTab setupId={setupId} readOnly={readOnly} />;
  if (tab === 'official') return <OfficialJoin setupId={setupId} readOnly={readOnly} />;
  if (tab === 'settings') return <SettingsTab setup={setup} onUpdated={onUpdated} readOnly={readOnly} />;
  return <SubjectsTab setupId={setupId} readOnly={readOnly} />;
};

const LoadingView = () => (
  <View style={styles.page}>
    <PageSpinner compact label="Loading setup" sub="Fetching subjects, classes, and calendar…">
      <View style={styles.stack}>
        <Skeleton height={170} />
        <Skeleton height={56} />
        <Skeleton height={150} />
      </View>
    </PageSpinner>
  </View>
);

const SetupDetail = () => {
  const { setupId } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const { colors } = useThemeTokens();
  const [params, setParams] = useSearchParams();

  const [setup, setSetup] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [activating, setActivating] = useState(false);
  const [flashMsg, flash] = useFlash();

  const [importOpen, setImportOpen] = useState(false);
  const [importKey, setImportKey] = useState(0);

  const wanted = params.get('tab');
  const tab = TABS.some((t) => t.key === wanted) ? wanted : 'subjects';
  const setTab = (key) => setParams({ tab: key }, { replace: true });

  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const loadSetup = useCallback(async () => {
    try {
      const s = await setupsApi.get(setupId);
      if (!aliveRef.current) return null;
      setSetup(s);
      setError('');
      return s;
    } catch (e) {
      if (aliveRef.current) setError(errMsg(e, 'Could not load this setup'));
      return null;
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, [setupId]);

  useEffect(() => {
    setLoading(true);
    loadSetup();
  }, [loadSetup]);

  usePullToRefresh(async () => {
    await Promise.all([loadSetup(), refreshUser?.()]);
    if (aliveRef.current) setImportKey((k) => k + 1);
  });

  const makeCurrent = async () => {
    setActivating(true);
    setError('');
    try {
      await setupsApi.activate(setupId);
      await refreshUser?.();
      flash('This is now your current setup');
    } catch (e) {
      setError(errMsg(e, 'Could not make this setup current'));
    } finally {
      setActivating(false);
    }
  };

  if (loading) return <LoadingView />;

  if (error && !setup) {
    return (
      <View style={styles.page}>
        <Alert type="error">{error}</Alert>
        <BackLink color={colors.accent} label="Back to setups" />
      </View>
    );
  }

  if (!setup) return null;

  const readOnly = setup.status === 'archived';
  const isCurrent = setup._id === user?.activeSetupId && !readOnly;

  return (
    <View style={styles.page}>
      <BackLink color={colors.muted} label="All setups" />

      <View style={styles.stack}>
        <FadeIn>
          <SetupHeader
            setup={setup}
            isCurrent={isCurrent}
            activating={activating}
            onImport={() => setImportOpen(true)}
            onToday={() => navigate('/dashboard')}
            onActivate={makeCurrent}
            onSettings={() => setTab('settings')}
            colors={colors}
          />
        </FadeIn>

        {error ? <Alert type="error">{error}</Alert> : null}
        <Flash message={flashMsg} />
        {readOnly ? (
          <Alert type="warning">
            This setup is archived and read-only. You can look around, but changes are turned off.
          </Alert>
        ) : null}

        <SectionTabs value={tab} onChange={setTab} colors={colors} />

        <FadeIn key={`${tab}-${importKey}`}>
          <TabContent tab={tab} setupId={setupId} setup={setup} onUpdated={setSetup} readOnly={readOnly} />
        </FadeIn>
      </View>

      <ImportToSetup
        open={importOpen}
        onClose={() => setImportOpen(false)}
        setup={setup}
        onDone={() => {
          setImportKey((k) => k + 1);
          flash('Import finished');
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 14 },
  stack: { gap: 10 },
  grow: { flex: 1, minWidth: 0 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, paddingVertical: 4 },
  backText: { fontSize: 13, fontWeight: '600' },
  header: { padding: 12 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  chipText: { fontSize: 11.5, fontWeight: '700' },
  title: { fontSize: 19, fontWeight: '700' },
  scope: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  progress: { marginTop: 8, gap: 3 },
  dates: { fontSize: 11.5 },
  stats: { flexDirection: 'row', gap: 6, marginTop: 10 },
  stat: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 11, paddingHorizontal: 8, paddingVertical: 7 },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statLabel: { flexShrink: 1, fontSize: 11 },
  statValue: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btnText: { fontSize: 13, fontWeight: '600' },
  tabs: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 14, borderWidth: 1 },
  tab: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 2, height: 48, borderRadius: 11 },
  tabText: { fontSize: 11, fontWeight: '600' },
});

export default SetupDetail;