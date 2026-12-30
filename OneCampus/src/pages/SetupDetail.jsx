import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowLeft, ArrowRight, BookOpen, CalendarClock, CalendarRange, CheckCircle2,
  ImagePlus, Link2, Settings, Target, Timer, UserPen,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, useNavigate, useParams, useSearchParams } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { setupsApi, errMsg } from '@/api/endpoints';
import { getCached, hydratePersistedValue, isSameSnapshot, setCached } from '@/lib/appCache';
import { isNetworkOfflineError, useNetworkOffline, useOnReconnect } from '@/lib/offlineQueue';
import { getTonePalette } from '@/lib/attendance';
import { Alert, PageSpinner, fmtDate } from '@/components/Ui';
import OfflineEmptyCard from '@/components/OfflineEmptyCard';
import SyncStatusPill from '@/components/SyncStatusPill';
import SubjectsTab from './setup/SubjectsTab';
import ClassesTab from './setup/ClassesTab';
import CalendarTab from './setup/CalendarTab';
import SettingsTab from './setup/SettingsTab';
import OfficialJoin from '@/components/OfficialJoin';
import OfficialConnectPrompt from '@/components/OfficialConnectPrompt';
import SetupEndedPrompt from '@/components/SetupEndedPrompt';
import ImportToSetup from '@/components/ImportToSetup';
import { BetaBadge } from '@/components/ImportBetaWarning';
import { FadeIn, Flash, SemesterBar, Skeleton, useFlash } from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';

const TABS = [
  { key: 'subjects', label: 'Subjects', icon: BookOpen },
  { key: 'classes', label: 'Classes', icon: CalendarClock },
  { key: 'calendar', label: 'Calendar', icon: CalendarRange },
  { key: 'official', label: 'Official', icon: Link2 },
  { key: 'settings', label: 'Settings', icon: Settings },
];

/* ---------- Glass theme (same as Login) ---------- */

const HAIR = StyleSheet.hairlineWidth;

const DARK = {
  card: '#0D1017',
  fill: '#0C1018',
  press: '#141A28',
  line: 'rgba(255,255,255,0.10)',
  rim: 'rgba(255,255,255,0.18)',
};

const flat = ({ pressed } = {}) => ({
  backgroundColor: pressed ? DARK.press : DARK.fill,
  borderWidth: 1,
  borderColor: DARK.line,
  borderTopColor: 'rgba(255,255,255,0.15)',
});

const alpha = (c, a, fallback) => {
  const m = typeof c === 'string' && /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const tinted = (color, dark, pressed) =>
  dark
    ? {
        backgroundColor: alpha(color, pressed ? 0.22 : 0.14, DARK.press),
        borderWidth: 1,
        borderColor: alpha(color, 0.36, DARK.line),
        borderTopColor: alpha(color, 0.48, DARK.rim),
      }
    : {
        backgroundColor: alpha(color, pressed ? 0.14 : 0.08, '#F1F5F9'),
        borderWidth: HAIR,
        borderColor: alpha(color, 0.24, 'rgba(15,23,42,0.08)'),
      };

const well = (colors, dark, pressed) =>
  dark
    ? flat({ pressed })
    : { backgroundColor: pressed ? colors.line : colors.inset, borderWidth: HAIR, borderColor: colors.lineSoft };

const accentText = (colors, dark) => (dark ? colors.accentSoft || '#60A5FA' : colors.accent);

const solidOf = (colors, tone) =>
  ({ green: colors.okSolid, amber: colors.warnSolid, red: colors.badSolid, info: colors.infoSolid, brand: colors.accent }[
    tone
  ] || colors.muted);

const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View
      style={[
        {
          borderRadius: 22,
          backgroundColor: dark ? DARK.card : colors.surface,
          borderWidth: dark ? 1 : HAIR,
          borderColor: dark ? DARK.line : colors.line,
        },
        dark && { borderTopColor: DARK.rim },
        style,
      ]}
    >
      {children}
    </View>
  );
};

/* ---------- small building blocks ---------- */

const Pill = ({ tone = 'neutral', palette, icon: Icon, children }) => {
  const { colors, dark } = useThemeTokens();
  const b = palette.box[tone] || palette.box.neutral;
  const text = dark && tone === 'brand' ? accentText(colors, dark) : palette.text[tone] || colors.body;
  return (
    <View style={[styles.pill, dark ? tinted(solidOf(colors, tone), true) : { backgroundColor: b.backgroundColor }]}>
      {Icon ? <Icon size={11} color={text} /> : <View style={[styles.pillDot, { backgroundColor: text }]} />}
      <Text style={[styles.pillText, { color: text }]}>{children}</Text>
    </View>
  );
};

const Stat = ({ icon: Icon, label, value, onPress }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? `${label}: ${value}` : undefined}
      style={({ pressed }) => [styles.stat, well(colors, dark, pressed && Boolean(onPress))]}
    >
      <View style={styles.statHead}>
        <Icon size={12} color={colors.muted} />
        <Text numberOfLines={1} style={[styles.statLabel, { color: colors.muted }]}>{label}</Text>
      </View>
      <Text numberOfLines={2} style={[styles.statValue, { color: colors.ink }]}>{value}</Text>
    </Pressable>
  );
};

/* primary = the one solid action: white in dark, accent in light */
const ActionButton = ({ icon: Icon, label, badge, primary, trailing, loading, onPress }) => {
  const { colors, dark } = useThemeTokens();
  const text = primary ? (dark ? '#111113' : '#FFFFFF') : colors.body;
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityState={{ busy: Boolean(loading), disabled: Boolean(loading) }}
      style={({ pressed }) => [
        styles.btn,
        primary
          ? { backgroundColor: dark ? '#F4F4F5' : colors.accent, opacity: pressed ? 0.85 : 1 }
          : well(colors, dark, pressed),
        loading && { opacity: 0.55 },
      ]}
    >
      {!trailing ? <Icon size={15} color={text} /> : null}
      <Text numberOfLines={1} style={[styles.btnText, { color: text }]}>{loading ? 'Saving…' : label}</Text>
      {badge}
      {trailing ? <Icon size={15} color={text} /> : null}
    </Pressable>
  );
};

/* ---------- pure helpers ---------- */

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

const BackLink = ({ color, label }) => (
  <Link to="/setups" style={styles.backRow}>
    <ArrowLeft size={15} color={color} />
    <Text style={[styles.backText, { color }]}>{label}</Text>
  </Link>
);

/* ---------- header card ---------- */

const SetupHeader = ({ setup, isCurrent, activating, palette, onImport, onToday, onActivate, onSettings }) => {
  const { colors } = useThemeTokens();
  const readOnly = setup.status === 'archived';
  const official = Boolean(setup.officialScheduleId);
  const scope = scopeOf(setup);
  return (
    <Panel style={styles.header}>
      {isCurrent || readOnly || official ? (
        <View style={styles.chipsRow}>
          {isCurrent ? <Pill tone="brand" palette={palette} icon={CheckCircle2}>Current</Pill> : null}
          {readOnly ? <Pill tone="amber" palette={palette}>Archived</Pill> : null}
          {official ? <Pill tone="brand" palette={palette} icon={Link2}>Official schedule</Pill> : null}
        </View>
      ) : null}

      <View>
        <Text numberOfLines={2} style={[styles.title, { color: colors.ink }]}>{setup.name}</Text>
        {scope ? <Text style={[styles.scope, { color: colors.muted }]}>{scope}</Text> : null}
      </View>

      <View style={styles.progress}>
        {!readOnly ? <SemesterBar start={setup.startDate} end={setup.endDate} /> : null}
        <Text style={[styles.dates, { color: colors.muted }]}>
          {fmtDate(setup.startDate)} → {fmtDate(setup.endDate)}
        </Text>
      </View>

      <View style={styles.row}>
        <Stat icon={Timer} label="Semester" value={semesterNote(setup) || '—'} />
        <Stat
          icon={Target}
          label="Target"
          value={setup.targetPercentage != null ? `${setup.targetPercentage}%` : 'Not set'}
          onPress={onSettings}
        />
        <Stat icon={official ? Link2 : UserPen} label="Source" value={official ? "CR's schedule" : 'Added by you'} />
      </View>

      {!readOnly ? (
        <View style={styles.row}>
          <ActionButton icon={ImagePlus} label="Import images" badge={<BetaBadge />} onPress={onImport} />
          {isCurrent ? (
            <ActionButton icon={ArrowRight} trailing primary label="Today's classes" onPress={onToday} />
          ) : (
            <ActionButton icon={CheckCircle2} primary label="Make current" loading={activating} onPress={onActivate} />
          )}
        </View>
      ) : null}
    </Panel>
  );
};

const SectionTabs = ({ tabs = TABS, value, onChange }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[styles.tabs, well(colors, dark)]}>
      {tabs.map(({ key, label, icon: Icon }) => {
        const on = value === key;
        const fg = on ? (dark ? colors.ink : '#FFFFFF') : colors.muted;
        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.tab, on && (dark ? tinted(colors.accent, true) : { backgroundColor: colors.accent })]}
          >
            <Icon size={16} color={fg} />
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              style={[styles.tabText, { color: fg, fontWeight: on ? '700' : '600' }]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const TabContent = ({ tab, setupId, setup, onUpdated, readOnly, autoOpenChangeGroups, onAutoOpenHandled, onOfficialJoined }) => {
  if (tab === 'classes') return <ClassesTab setupId={setupId} setup={setup} readOnly={readOnly} />;
  if (tab === 'calendar') return <CalendarTab setupId={setupId} readOnly={readOnly} />;
  if (tab === 'official') {
    return (
      <OfficialJoin
        setupId={setupId}
        readOnly={readOnly}
        autoOpenChangeGroups={autoOpenChangeGroups}
        onAutoOpenHandled={onAutoOpenHandled}
        onJoined={onOfficialJoined}
      />
    );
  }
  if (tab === 'settings') return <SettingsTab setup={setup} onUpdated={onUpdated} readOnly={readOnly} />;
  return <SubjectsTab setupId={setupId} readOnly={readOnly} />;
};

const LoadingView = () => (
  <View style={styles.page}>
    <PageSpinner compact label="Loading setup" sub="Fetching subjects, classes, and calendar…">
      <View style={styles.stack}>
        <Skeleton height={170} />
        <Skeleton height={52} />
        <Skeleton height={150} />
      </View>
    </PageSpinner>
  </View>
);

/* ---------- screen ---------- */

const SetupDetail = () => {
  const { setupId } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const { colors, dark } = useThemeTokens();
  const palette = useMemo(() => getTonePalette(colors), [colors]);
  const [params, setParams] = useSearchParams();

  const detailKey = `setup:${setupId}:detail`;
  const initSetup = (setupId ? getCached(detailKey)?.value : null) || null;
  const [setup, setSetup] = useState(initSetup);
  const setupRef = useRef(setup);
  setupRef.current = setup;
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!initSetup);
  const [syncing, setSyncing] = useState(false);
  const netOffline = useNetworkOffline();
  const [offline, setOffline] = useState(false);
  const isOffline = offline || netOffline;
  const [activating, setActivating] = useState(false);
  const [flashMsg, flash] = useFlash();

  const [importOpen, setImportOpen] = useState(false);
  const [importKey, setImportKey] = useState(0);

  const visibleTabs = user?.campusMode === 'general' ? TABS.filter((t) => t.key !== 'official') : TABS;
  const wanted = params.get('tab');
  const tab = visibleTabs.some((t) => t.key === wanted) ? wanted : 'subjects';
  const setTab = (key) => setParams({ tab: key }, { replace: true });

  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const loadSetup = useCallback(async () => {
    const cached = getCached(detailKey)?.value || (await hydratePersistedValue(detailKey));
    if (cached && aliveRef.current) {
      setSetup((prev) => (isSameSnapshot(prev, cached) ? prev : cached));
      setLoading(false);
    }
    setSyncing(true);
    try {
      const s = await setupsApi.get(setupId);
      if (!aliveRef.current) return null;
      setOffline(false);
      setSetup((prev) => (isSameSnapshot(prev, s) ? prev : s));
      setError('');
      setCached(detailKey, s, { persist: s?.status !== 'archived' });
      return s;
    } catch (e) {
      if (isNetworkOfflineError(e) && aliveRef.current) setOffline(true);
      if (aliveRef.current && !cached && !setupRef.current) {
        setError(errMsg(e, 'Could not load this setup'));
      }
      return null;
    } finally {
      if (aliveRef.current) {
        setLoading(false);
        setSyncing(false);
      }
    }
  }, [setupId, detailKey]);

  useEffect(() => {
    setLoading(true);
    loadSetup();
  }, [loadSetup]);

  useOnReconnect(loadSetup);

  const readOnlySetup = setup?.status === 'archived';
  useEffect(() => {
    if (!setup || readOnlySetup || params.get('action') !== 'import') return;
    setImportOpen(true);
    const next = new URLSearchParams(params);
    next.delete('action');
    setParams(next, { replace: true });
  }, [setup, readOnlySetup, params, setParams]);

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
      <View style={[styles.page, styles.stack]}>
        {isOffline ? (
          <OfflineEmptyCard
            title="This setup isn't saved offline yet"
            text="Connect to the internet once to open it, then it stays available offline."
            onRetry={loadSetup}
          />
        ) : (
          <Alert type="error">{error}</Alert>
        )}
        <BackLink color={accentText(colors, dark)} label="Back to setups" />
      </View>
    );
  }

  if (!setup) {
    return (
      <View style={[styles.page, styles.stack]}>
        <Alert type="warning">This setup was deleted or is no longer available.</Alert>
        <BackLink color={accentText(colors, dark)} label="Back to all setups" />
      </View>
    );
  }

  const readOnly = setup.status === 'archived';
  const isCurrent = setup._id === user?.activeSetupId && !readOnly;

  return (
    <View style={styles.page}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <BackLink color={colors.muted} label="All setups" />
        <SyncStatusPill syncing={syncing} offline={isOffline} onRetry={loadSetup} />
      </View>

      <View style={styles.stack}>
        <FadeIn>
          <SetupHeader
            setup={setup}
            isCurrent={isCurrent}
            activating={activating}
            palette={palette}
            onImport={() => setImportOpen(true)}
            onToday={() => navigate('/dashboard')}
            onActivate={makeCurrent}
            onSettings={() => setTab('settings')}
          />
        </FadeIn>

        {error ? <Alert type="error">{error}</Alert> : null}
        <Flash message={flashMsg} />
        {readOnly ? (
          <Alert type="warning">
            This setup is archived and read-only. You can look around, but changes are turned off.
          </Alert>
        ) : null}

        {!readOnly ? (
          <OfficialConnectPrompt
            setup={setup}
            onConnected={async () => {
              await Promise.all([loadSetup(), refreshUser?.()]);
              setImportKey((k) => k + 1);
              flash('Connected to official schedule');
            }}
          />
        ) : null}

        <SetupEndedPrompt
          setup={setup}
          onExtend={() => setTab('settings')}
          onArchived={() => {
            loadSetup();
            flash('Setup archived');
          }}
          onDeleted={() => navigate('/setups', { replace: true })}
        />

        <SectionTabs tabs={visibleTabs} value={tab} onChange={setTab} />

        <FadeIn key={`${tab}-${importKey}`}>
          <TabContent
            tab={tab}
            setupId={setupId}
            setup={setup}
            onUpdated={setSetup}
            readOnly={readOnly}
            autoOpenChangeGroups={params.get('changeGroups') === '1'}
            onAutoOpenHandled={() => {
              const next = new URLSearchParams(params);
              next.delete('changeGroups');
              setParams(next, { replace: true });
            }}
            onOfficialJoined={async () => {
              setImportKey((k) => k + 1);
              await Promise.all([loadSetup(), refreshUser?.()]);
            }}
          />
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
  page: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 16 },
  stack: { gap: 8 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4, paddingVertical: 4 },
  backText: { fontSize: 13, fontWeight: '700' },

  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 22, paddingHorizontal: 9, borderRadius: 999, alignSelf: 'flex-start' },
  pillDot: { width: 6, height: 6, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: '700' },

  header: { padding: 14, gap: 10 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  title: { fontSize: 19, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 },
  scope: { fontSize: 12, lineHeight: 17, marginTop: 1 },
  progress: { gap: 4 },
  dates: { fontSize: 12 },

  row: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, minWidth: 0, borderRadius: 16, paddingHorizontal: 8, paddingVertical: 8 },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statLabel: { flexShrink: 1, fontSize: 11 },
  statValue: { fontSize: 13, fontWeight: '700', marginTop: 2 },

  btn: { flex: 1, minWidth: 0, minHeight: 42, borderRadius: 12, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  btnText: { flexShrink: 1, fontSize: 13, fontWeight: '700' },

  tabs: { flexDirection: 'row', gap: 3, padding: 4, borderRadius: 16 },
  tab: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 2, height: 46, borderRadius: 12 },
  tabText: { fontSize: 11 },
});

export default SetupDetail;