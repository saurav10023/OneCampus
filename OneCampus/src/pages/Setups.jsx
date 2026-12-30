import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  Archive, ArrowRight, CalendarDays, CheckCircle2, ChevronRight, ClipboardCheck, Layers, Link2, Plus, Share2,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useNavigate, useSearchParams } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { getCachedSetupsList, setupsApi, errMsg } from '@/api/endpoints';
import { hydratePersistedValue, isSameSnapshot } from '@/lib/appCache';
import { isNetworkOfflineError, useNetworkOffline, useOnReconnect } from '@/lib/offlineQueue';
import { isScheduleEnded } from '@/lib/dates';
import { getTonePalette } from '@/lib/attendance';
import { Alert, PageHeader, PageSpinner, fmtDate } from '@/components/Ui';
import OfflineEmptyCard from '@/components/OfflineEmptyCard';
import SyncStatusPill from '@/components/SyncStatusPill';
import OfficialConnectPrompt from '@/components/OfficialConnectPrompt';
import SetupEndedPrompt from '@/components/SetupEndedPrompt';
import { ConfirmDialog, FadeIn, Flash, SemesterBar, SkeletonCards, useFlash } from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';

const NEW_SETUP_PATH = '/onboarding/setup';
const SETUPS_CACHE_TTL_MS = 300000;
const SETUPS_FOCUS_FRESH_MS = 45000;

/* ---------- glass helpers ---------- */

const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.10)';
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';

const cardSurface = (colors, dark) => ({
  borderWidth: 1,
  backgroundColor: dark ? colors.cardSurface || '#0D1017' : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.11)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});

const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: dark ? (pressed ? colors.hover || '#141A28' : colors.inset || '#0C1018') : pressed ? colors.inset : colors.surface,
  borderColor: dark ? LINE : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.16)' } : {}),
});

const alpha = (c, a, fallback) => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fallback;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

// Status colour wash. Only used for green, amber and red in dark mode.
const tinted = (color, dark) => ({
  borderWidth: 1,
  backgroundColor: alpha(color, dark ? 0.14 : 0.08, '#F1F5F9'),
  borderColor: alpha(color, dark ? 0.36 : 0.24, 'rgba(15,23,42,0.08)'),
});

/* ---------- small building blocks ---------- */

const Pill = ({ tone = 'neutral', palette, icon: Icon, children }) => {
  const { colors, dark } = useThemeTokens();
  const box = palette.box[tone] || palette.box.neutral;
  const status = { green: colors.okSolid, amber: colors.warnSolid, red: colors.badSolid }[tone];
  const text = dark && !status ? colors.ink : palette.text[tone] || colors.body;
  const look = !dark ? { backgroundColor: box.backgroundColor } : status ? tinted(status, true) : surface(colors, true);
  return (
    <View style={[styles.pill, look]}>
      {Icon ? <Icon size={11} color={text} /> : <View style={[styles.pillDot, { backgroundColor: text }]} />}
      <Text style={[styles.pillText, { color: text }]}>{children}</Text>
    </View>
  );
};

const Btn = ({ icon: Icon, label, onPress, disabled, primary, iconAfter, iconColor }) => {
  const { colors, dark } = useThemeTokens();
  const fg = !primary ? colors.ink : dark ? ON_SOLID : '#FFFFFF';
  const glyph = Icon ? <Icon size={14} color={iconColor || fg} /> : null;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        primary
          ? { backgroundColor: dark ? SOLID : colors.accent, opacity: pressed ? 0.88 : 1 }
          : surface(colors, dark, pressed),
        disabled && { opacity: 0.5 },
      ]}
    >
      {!iconAfter && glyph}
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
      {iconAfter && glyph}
    </Pressable>
  );
};

const ArchiveBtn = ({ name, disabled, onPress }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Archive ${name}`}
      style={({ pressed }) => [styles.iconBtn, surface(colors, dark, pressed), disabled && { opacity: 0.4 }]}
    >
      <Archive size={15} color={colors.body} />
    </Pressable>
  );
};

const IconTile = ({ icon: Icon }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[styles.iconTile, { backgroundColor: dark ? colors.raised || '#0F141F' : alpha(colors.accent, 0.12, colors.brandBg), borderWidth: dark ? 1 : 0, borderColor: dark ? LINE : 'transparent' }]}>
      <Icon size={16} color={dark ? colors.accentSoft : colors.accent} />
    </View>
  );
};

/* ---------- pure helpers ---------- */

const scopeOf = (s) =>
  [s.branch, s.section && `Section ${s.section}`, s.semesterLabel, s.academicYear].filter(Boolean).join(' · ');

const STEPS = [
  { icon: Layers, title: 'Create a setup', text: 'Name your semester and set its start and end dates.' },
  { icon: Link2, title: 'Join your class schedule', text: "Follow your CR's official timetable, or add subjects yourself." },
  { icon: ClipboardCheck, title: 'Mark attendance', text: 'Tap present or absent each day and watch your percentage.' },
];

const Progress = ({ setup, showBar = true }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={styles.progress}>
      {showBar ? <SemesterBar start={setup.startDate} end={setup.endDate} /> : null}
      <Text style={[styles.meta, { color: colors.muted }]}>
        {fmtDate(setup.startDate)} → {fmtDate(setup.endDate)}
      </Text>
    </View>
  );
};

/* ---------- current semester ---------- */

const CurrentSetup = ({ setup, busy, palette, onToday, onManage, onArchive }) => {
  const { colors, dark } = useThemeTokens();
  const scope = scopeOf(setup);
  return (
    <View style={[styles.heroCard, cardSurface(colors, dark)]}>
      <View style={styles.rowCenter}>
        <Pill tone="brand" palette={palette} icon={CheckCircle2}>Current</Pill>
        {setup.officialScheduleId ? <Pill tone="green" palette={palette}>Official</Pill> : null}
        <View style={styles.flex1} />
        <ArchiveBtn name={setup.name} disabled={busy} onPress={onArchive} />
      </View>
      <Text numberOfLines={1} style={[styles.heroName, { color: colors.ink }]}>{setup.name}</Text>
      {scope ? <Text numberOfLines={2} style={[styles.meta, { color: colors.muted }]}>{scope}</Text> : null}
      <Progress setup={setup} />
      <View style={styles.actions}>
        <Btn primary icon={ArrowRight} iconAfter label="Today's classes" onPress={onToday} />
        <Btn label="Manage" onPress={onManage} />
      </View>
    </View>
  );
};

/* ---------- any other semester: tap the title to open it ---------- */

const SetupCard = React.memo(function SetupCard({ setup, busy, palette, onOpen, onActivate, onArchive }) {
  const { colors, dark } = useThemeTokens();
  const archived = setup.status === 'archived';
  const edge = archived ? colors.muted : dark ? 'rgba(255,255,255,0.45)' : colors.accent;
  const scope = scopeOf(setup);

  return (
    <View style={[styles.setupCard, cardSurface(colors, dark)]}>
      <View style={[styles.edge, { backgroundColor: edge }]} />
      <Pressable
        onPress={() => onOpen(setup)}
        accessibilityRole="button"
        accessibilityLabel={`Open ${setup.name}`}
        style={({ pressed }) => [styles.setupTrigger, pressed && { opacity: 0.7 }]}
      >
        <View style={styles.flex1}>
          <Text numberOfLines={1} style={[styles.itemName, { color: colors.ink }]}>{setup.name}</Text>
          {scope ? <Text numberOfLines={1} style={[styles.meta, { color: colors.muted }]}>{scope}</Text> : null}
        </View>
        {archived ? (
          <Pill tone="amber" palette={palette}>Archived</Pill>
        ) : setup.officialScheduleId ? (
          <Pill tone="green" palette={palette}>Official</Pill>
        ) : null}
        <ChevronRight size={16} color={colors.muted} />
      </Pressable>

      <View style={[styles.setupBody, { borderTopColor: dark ? LINE : colors.line }]}>
        <Progress setup={setup} showBar={!archived} />
        {!archived ? (
          <View style={styles.actions}>
            <Btn icon={CheckCircle2} iconColor={colors.okSolid} label={busy ? 'Saving…' : 'Make current'}
              disabled={busy} onPress={() => onActivate(setup)} />
            <View style={styles.flex1} />
            <ArchiveBtn name={setup.name} disabled={busy} onPress={() => onArchive(setup)} />
          </View>
        ) : null}
      </View>
    </View>
  );
});

/* ---------- first-time and empty states ---------- */

const Onboarding = ({ onCreate, onJoinShared }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <FadeIn>
      <View style={[styles.heroCard, cardSurface(colors, dark)]}>
        <Text style={[styles.heroName, { color: colors.ink }]}>Let's get your semester started</Text>
        <Text style={[styles.meta, { color: colors.muted }]}>Three quick steps and your timetable is ready.</Text>
        <View style={styles.steps}>
          {STEPS.map(({ icon, title, text }, i) => (
            <View key={title} style={[styles.step, surface(colors, dark)]}>
              <IconTile icon={icon} />
              <View style={styles.flex1}>
                <Text style={[styles.itemName, { color: colors.ink }]}>{i + 1}. {title}</Text>
                <Text style={[styles.meta, { color: colors.muted }]}>{text}</Text>
              </View>
            </View>
          ))}
        </View>
        <View style={[styles.startRow, { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }]}>
          <Btn primary icon={Plus} label="Create my first setup" onPress={onCreate} />
          {onJoinShared ? <Btn icon={Share2} label="Join by share code" onPress={onJoinShared} /> : null}
        </View>
      </View>
    </FadeIn>
  );
};

const Notice = ({ title, text, action }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <FadeIn>
      <View style={[styles.emptyBox, cardSurface(colors, dark)]}>
        <IconTile icon={CalendarDays} />
        <Text style={[styles.itemName, { color: colors.ink }]}>{title}</Text>
        <Text style={[styles.meta, styles.center, { color: colors.muted }]}>{text}</Text>
        {action || null}
      </View>
    </FadeIn>
  );
};

const ArchiveDialog = ({ setup, isCurrent, busy, onConfirm, onClose }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <ConfirmDialog open={Boolean(setup)} title="Archive this setup?" confirmLabel="Archive setup"
      busy={busy} onConfirm={onConfirm} onClose={onClose}>
      <Text style={[styles.dialogText, { color: colors.body }]}>
        <Text style={{ fontWeight: '700', color: colors.ink }}>{setup?.name}</Text> becomes read-only: you can still look at it, but you can no longer change its classes or attendance.
      </Text>
      {isCurrent ? (
        <View style={[styles.warning, tinted(colors.warnSolid, dark)]}>
          <Text style={[styles.dialogText, { color: colors.warnFg }]}>
            It is your current setup, so you will need to make another one current afterwards.
          </Text>
        </View>
      ) : null}
    </ConfirmDialog>
  );
};

/* ---------- screen ---------- */

const Setups = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { colors, dark } = useThemeTokens();
  const palette = useMemo(() => getTonePalette(colors), [colors]);

  const [all, setAll] = useState(() => getCachedSetupsList('', SETUPS_CACHE_TTL_MS) || []);
  const allRef = useRef(all);
  allRef.current = all;
  const [filter, setFilter] = useState(() => {
    const f = searchParams.get('filter');
    return ['all', 'active', 'archived'].includes(f) ? f : 'active';
  });

  React.useEffect(() => {
    const f = searchParams.get('filter');
    if (['all', 'active', 'archived'].includes(f)) setFilter(f);
  }, [searchParams]);
  const [loading, setLoading] = useState(() => !getCachedSetupsList('', SETUPS_CACHE_TTL_MS));
  const [syncing, setSyncing] = useState(false);
  const netOffline = useNetworkOffline();
  const [offline, setOffline] = useState(false);
  const isOffline = offline || netOffline;
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [flashMsg, flash] = useFlash();
  const [toArchive, setToArchive] = useState(null);

  const load = useCallback(async () => {
    let cached = getCachedSetupsList('', SETUPS_CACHE_TTL_MS);
    if (!cached) {
      const persisted = await hydratePersistedValue('setups:list:all');
      if (Array.isArray(persisted)) cached = persisted;
    }
    if (cached) {
      setAll((prev) => (isSameSnapshot(prev, cached) ? prev : cached));
      setLoading(false);
    }
    setError('');
    setSyncing(true);
    try {
      const freshList = await setupsApi.list();
      setOffline(false);
      setAll((prev) => (isSameSnapshot(prev, freshList) ? prev : freshList));
    } catch (e) {
      if (isNetworkOfflineError(e)) setOffline(true);
      if (!cached && !allRef.current?.length) setError(errMsg(e, 'Could not load setups'));
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const id = requestAnimationFrame(() => load());
      return () => cancelAnimationFrame(id);
    }, [load])
  );
  usePullToRefresh(() => Promise.all([load({ force: true }), refreshUser?.().catch(() => {})]));
  useOnReconnect(() => load({ force: true }));

  const activeSetups = useMemo(() => all.filter((s) => s.status !== 'archived'), [all]);
  const current = useMemo(() => {
    const explicit = activeSetups.find((s) => s._id === user?.activeSetupId);
    if (explicit) return explicit;
    return activeSetups.length === 1 ? activeSetups[0] : null;
  }, [activeSetups, user?.activeSetupId]);

  const autoPromotedRef = useRef('');
  React.useEffect(() => {
    if (loading || isOffline || activeSetups.length !== 1) return;
    const only = activeSetups[0];
    if (!only?._id || only._id === user?.activeSetupId || autoPromotedRef.current === only._id) return;
    autoPromotedRef.current = only._id;
    setupsApi.activate(only._id).then(() => refreshUser?.()?.catch(() => {})).catch(() => {});
  }, [loading, isOffline, activeSetups, user?.activeSetupId, refreshUser]);
  const endedSetups = useMemo(() => {
    const list = all.filter((s) => isScheduleEnded({ endDate: s.endDate, timezone: s.timezone, status: s.status }));
    return current ? [...list.filter((s) => s._id === current._id), ...list.filter((s) => s._id !== current._id)] : list;
  }, [all, current]);
  const counts = useMemo(() => {
    const archived = all.filter((s) => s.status === 'archived').length;
    return { all: all.length, active: all.length - archived, archived };
  }, [all]);

  const showHero = Boolean(current) && filter !== 'archived';
  const visible = all
    .filter((s) => filter === 'all' || (filter === 'archived') === (s.status === 'archived'))
    .filter((s) => !(showHero && s._id === current._id));

  const act = useCallback(async (id, fn, failText, okText) => {
    setBusyId(id);
    setError('');
    try {
      await fn(id);
      await Promise.all([load({ force: true }), refreshUser?.().catch(() => {})]);
      if (okText) flash(okText);
    } catch (e) {
      setError(errMsg(e, failText));
    } finally {
      setBusyId(null);
    }
  }, [flash, load, refreshUser]);

  const openSetup = useCallback((s) => navigate(`/setups/${s._id}`), [navigate]);
  const activate = useCallback(
    (s) => act(s._id, setupsApi.activate, 'Could not activate', `"${s.name}" is now your current setup`),
    [act]
  );

  const confirmArchive = async () => {
    const s = toArchive;
    await act(s._id, setupsApi.archive, 'Could not archive', `"${s.name}" archived`);
    setToArchive(null);
  };

  const create = () => navigate(NEW_SETUP_PATH);
  const isGeneral = user?.campusMode === 'general';
  const filters = [
    { k: 'all', l: `All ${counts.all}` },
    { k: 'active', l: `Active ${counts.active}` },
    { k: 'archived', l: `Archived ${counts.archived}` },
  ];

  return (
    <View style={styles.page}>
      <PageHeader
        title="Your setups"
        subtitle="One setup is one semester."
        status={<SyncStatusPill syncing={syncing} offline={isOffline} onRetry={() => load({ force: true })} />}
        action={
          isGeneral ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Btn icon={Share2} label="Join shared" disabled={netOffline} onPress={() => navigate('/shared')} />
              <Btn primary icon={Plus} label="New setup" disabled={netOffline} onPress={create} />
            </View>
          ) : (
            <Btn primary icon={Plus} label="New setup" disabled={netOffline} onPress={create} />
          )
        }
      />

      {error && !(isOffline && all.length === 0) ? <Alert type="error" style={styles.gapB}>{error}</Alert> : null}
      <Flash message={flashMsg} />

      {loading ? (
        <PageSpinner compact label="Loading your setups" sub="Gathering your semesters…">
          <SkeletonCards count={3} height={96} />
        </PageSpinner>
      ) : all.length === 0 ? (
        isOffline ? (
          <OfflineEmptyCard
            title="Semesters aren't saved offline yet"
            text="Connect to the internet once to load your semesters for offline use."
            onRetry={() => load({ force: true })}
          />
        ) : (
          <Onboarding onCreate={create} onJoinShared={isGeneral ? () => navigate('/shared') : undefined} />
        )
      ) : (
        <View style={styles.stack}>
          {current ? (
            <OfficialConnectPrompt
              setup={current}
              onConnected={async () => {
                await Promise.all([load({ force: true }), refreshUser?.()]);
                flash('Connected to official schedule');
              }}
            />
          ) : null}

          {endedSetups[0] ? (
            <SetupEndedPrompt
              setup={endedSetups[0]}
              extraEndedCount={Math.max(0, endedSetups.length - 1)}
              onArchived={async (s) => {
                await Promise.all([load({ force: true }), refreshUser?.()]);
                flash(`"${s.name}" archived`);
              }}
              onDeleted={async (s) => {
                await Promise.all([load({ force: true }), refreshUser?.()]);
                flash(`"${s.name}" deleted`);
              }}
            />
          ) : null}

          {showHero ? (
            <FadeIn>
              <CurrentSetup
                setup={current}
                busy={busyId === current._id}
                palette={palette}
                onToday={() => navigate('/dashboard')}
                onManage={() => navigate(`/setups/${current._id}`)}
                onArchive={() => setToArchive(current)}
              />
            </FadeIn>
          ) : null}

          {!current ? (
            <Notice
              title={counts.active === 0 && counts.archived > 0 ? 'Previous semester archived' : 'No current setup'}
              text={
                counts.active === 0 && counts.archived > 0
                  ? 'All your previous setups are archived read-only. Create a new setup to start tracking a new semester.'
                  : 'Make one of your active setups current to open Today, Timetable, Attendance and Calendar.'
              }
              action={
                isGeneral ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                    <Btn primary icon={Plus} label="Create new setup" onPress={create} />
                    <Btn icon={Share2} label="Join shared" onPress={() => navigate('/shared')} />
                  </View>
                ) : (
                  <Btn primary icon={Plus} label="Create new setup" onPress={create} />
                )
              }
            />
          ) : null}

          <View style={[styles.segment, surface(colors, dark)]}>
            {filters.map(({ k, l }) => {
              const on = filter === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setFilter(k)}
                  accessibilityRole="tab"
                  accessibilityLabel={l}
                  accessibilityState={{ selected: on }}
                  style={[styles.segBtn, on && { backgroundColor: dark ? SOLID : colors.accent }]}
                >
                  <Text style={[styles.btnText, { color: on ? (dark ? ON_SOLID : '#FFFFFF') : colors.body }]}>{l}</Text>
                </Pressable>
              );
            })}
          </View>

          {visible.length === 0 ? (
            <Notice
              title={
                filter === 'archived'
                  ? 'No archived setups'
                  : showHero
                    ? "That's your only active setup"
                    : counts.archived > 0
                      ? 'No active setups'
                      : 'Nothing here'
              }
              text={
                filter === 'archived'
                  ? 'Old semesters will appear here when you archive them.'
                  : counts.archived > 0 && !showHero
                    ? 'Your previous semesters are archived below. Create a new setup whenever a new semester begins.'
                    : 'Create another one whenever a new semester begins.'
              }
              action={counts.archived > 0 && filter === 'active' && !showHero ? <Btn primary icon={Plus} label="Create new setup" onPress={create} /> : null}
            />
          ) : (
            <View style={styles.stack}>
              {visible.map((s, i) => (
                <FadeIn key={s._id} delay={Math.min(i, 6) * 45}>
                  <SetupCard
                    setup={s}
                    busy={busyId === s._id}
                    palette={palette}
                    onOpen={openSetup}
                    onActivate={activate}
                    onArchive={setToArchive}
                  />
                </FadeIn>
              ))}
            </View>
          )}
        </View>
      )}

      <ArchiveDialog
        setup={toArchive}
        isCurrent={Boolean(toArchive) && toArchive._id === user?.activeSetupId}
        busy={Boolean(toArchive) && busyId === toArchive._id}
        onConfirm={confirmArchive}
        onClose={() => setToArchive(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 10 },
  stack: { gap: 8 },
  flex1: { flex: 1, minWidth: 0 },
  gapB: { marginBottom: 10 },
  center: { textAlign: 'center' },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  edge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  iconTile: { width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 22, paddingHorizontal: 9, borderRadius: 999 },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '700' },
  btn: { minHeight: 36, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  btnText: { fontSize: 12.5, fontWeight: '700' },
  heroCard: { borderRadius: 22, padding: 14, gap: 4 },
  heroName: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4, marginTop: 6 },
  meta: { fontSize: 11.5, lineHeight: 16 },
  progress: { marginTop: 8, gap: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  setupCard: { borderRadius: 22, overflow: 'hidden' },
  setupTrigger: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 14, paddingRight: 12, paddingVertical: 12 },
  itemName: { fontSize: 13.5, lineHeight: 18, fontWeight: '700' },
  setupBody: { borderTopWidth: HAIR, paddingHorizontal: 14, paddingTop: 2, paddingBottom: 12 },
  steps: { gap: 8, marginVertical: 10 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 10 },
  startRow: { alignItems: 'flex-start' },
  emptyBox: { borderRadius: 22, padding: 18, alignItems: 'center', gap: 6 },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dialogText: { fontSize: 13, lineHeight: 19 },
  warning: { marginTop: 10, borderRadius: 12, padding: 10 },
});

export default Setups;