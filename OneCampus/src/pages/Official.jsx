import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ArrowLeft, CheckCheck, ChevronDown, ChevronUp, Megaphone, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, useNavigate, useSearchParams } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { Alert, Badge, PageSpinner } from '@/components/Ui';
import NoSetupNavigator from '@/components/NoSetupNavigator';
import OfficialJoin from '@/components/OfficialJoin';
import SetupEndedPrompt from '@/components/SetupEndedPrompt';
import SyncStatusPill from '@/components/SyncStatusPill';
import { Btn, Panel, rgba, surface, tint } from '@/components/LiquidKit';
import { homeApi, msg } from '@/api/home';
import { getCachedActiveSetup, resolveActiveSetup } from '@/api/endpoints';
import { getCached, hydratePersistedValue, isSameSnapshot, setCached } from '@/lib/appCache';
import { isNetworkOfflineError, useNetworkOffline, useOnReconnect } from '@/lib/offlineQueue';
import { officialApi } from '@/api/official';
import { useThemeTokens } from '@/styles/darkTheme';

const WIDE_BREAKPOINT = 600;
const ROUTES = { home: '/', setup: '/onboarding/setup', login: '/login' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const humanize = (k) => {
  const t = String(k).replace(/([A-Z])/g, ' $1').replace(/[_-]/g, ' ').trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const itemLabel = (x) => (typeof x === 'string' ? x : x?.name ?? x?.title ?? x?.label ?? x?.summary ?? x?.subjectName ?? '');
const when = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? `${d.getDate()} ${MONTHS[d.getMonth()]}` : '';
};
const titleOf = (s) =>
  [s.semesterLabel, [s.branch, s.section].filter(Boolean).join('-')].filter(Boolean).join(' ') +
  (s.academicYear ? `, ${s.academicYear}` : '');
const updateText = (u) =>
  typeof u.summary === 'string' && u.summary ? u.summary : u.summary?.text || `A ${u.targetKind || 'schedule item'} was ${u.change || 'updated'}.`;
const changeTone = { added: 'green', updated: 'brand', withdrawn: 'red', conflict: 'amber' };
const idOf = (x) => x?._id ?? x?.id;
const isGone = (u) => u.status === 'dismissed' || u.status === 'superseded';
const TABS = [
  ['all', 'All', (u) => !isGone(u), 'No updates yet. Changes from your CR will appear here.'],
  ['pending', 'Needs you', (u) => u.status === 'pending', 'Nothing is waiting for you.'],
  ['archived', 'Dismissed', isGone, 'No dismissed updates.'],
];

const UpdateRow = ({ u, run, busy, setupId, confirm, setConfirm, offline }) => {
  const { colors, dark } = useThemeTokens();
  const pending = u.status === 'pending';
  const unread = !u.readAt;
  const key = idOf(u);
  const confirming = confirm?.id === key;
  const wide = useWindowDimensions().width >= WIDE_BREAKPOINT;
  const grow = !wide && styles.actionFlex;

  const accept = async (flags = {}) => {
    try {
      await officialApi.accept(setupId, key, flags);
    } catch (e) {
      if (e?.response?.status !== 409) throw e;
      const data = e.response.data;
      setConfirm({ id: key, errors: data?.errors?.length ? data.errors : [data?.message || 'This change needs your confirmation.'] });
      return;
    }
    setConfirm(null);
  };

  return (
    <View style={[styles.item, surface(colors, dark)]}>
      {unread || pending ? <View style={[styles.edge, { backgroundColor: pending ? colors.warnSolid : colors.accent }]} /> : null}
      <Text style={[styles.name, { color: colors.ink }]}>{updateText(u)}</Text>
      <View style={styles.wrap}>
        {u.change ? <Badge tone={changeTone[u.change] || 'brand'}>{humanize(u.change)}</Badge> : null}
        {pending ? <Badge tone="amber">Needs you</Badge> : null}
        {isGone(u) ? <Badge tone="amber">{humanize(u.status)}</Badge> : null}
        <Text style={[styles.meta, styles.date, { color: colors.muted }]}>{when(u.createdAt)}</Text>
      </View>

      {confirming ? (
        <View style={[styles.item, tint(colors.warnSolid, dark)]}>
          {confirm.errors.map((x) => <Text key={x} style={[styles.meta, { color: colors.warnFg }]}>{x}</Text>)}
          <View style={styles.actionRow}>
            <Btn solid label="Accept anyway" style={grow} disabled={offline} loading={busy === `a${key}`}
              onPress={() => run(`a${key}`, () => accept({ confirm: true, confirmOverlap: true }), { ok: 'Change accepted.' })} />
            <Btn label="Cancel" style={grow} onPress={() => setConfirm(null)} />
          </View>
        </View>
      ) : null}

      {!confirming && pending ? (
        <View style={styles.actionRow}>
          <Btn solid label="Accept" style={grow} disabled={offline} loading={busy === `a${key}`} onPress={() => run(`a${key}`, () => accept(), { ok: 'Change accepted.' })} />
          <Btn label="Dismiss" style={grow} disabled={offline} loading={busy === `d${key}`}
            onPress={() => run(`d${key}`, () => officialApi.dismiss(setupId, key), { ok: 'Change dismissed.' })} />
        </View>
      ) : null}
      {!confirming && !pending && unread ? (
        <Btn label="Mark as read" style={styles.start} disabled={offline} onPress={() => run(`r${key}`, () => officialApi.read(setupId, key), { quiet: true })} />
      ) : null}
    </View>
  );
};

const Inbox = ({ updates, setupId, run, busy, wantedTab, offline }) => {
  const { colors, dark } = useThemeTokens();
  const [tab, setTab] = useState(() => (TABS.some((t) => t[0] === wantedTab) ? wantedTab : 'all'));
  useEffect(() => {
    if (wantedTab && TABS.some((t) => t[0] === wantedTab)) setTab(wantedTab);
  }, [wantedTab]);
  const [confirm, setConfirm] = useState(null);
  const current = TABS.find((t) => t[0] === tab);
  const unread = updates.filter((u) => !u.readAt && u.status !== 'superseded').length;
  const list = updates
    .filter(current[2])
    .sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || String(b.createdAt).localeCompare(String(a.createdAt)));

  return (
    <Panel>
      <View style={styles.actionRow}>
        <Text style={[styles.head, styles.flex, { color: colors.ink }]}>Updates</Text>
        {unread > 0 ? (
          <Btn icon={CheckCheck} label="Mark all read" disabled={offline} loading={busy === 'readall'}
            onPress={() => run('readall', () => officialApi.readAll(setupId), { ok: 'All updates marked as read.' })} />
        ) : null}
      </View>
      <View style={[styles.tabs, surface(colors, dark)]}>
        {TABS.map(([k, label, match]) => {
          const on = tab === k;
          const fg = on ? (dark ? '#111113' : '#FFFFFF') : colors.body;
          return (
            <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={({ pressed }) => [
                styles.tab,
                pressed && !on && { backgroundColor: colors.inset },
                on && { backgroundColor: dark ? '#F4F4F5' : colors.accent },
              ]}>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.tabText, { color: fg }]}>{label}</Text>
              <View style={[styles.count, { backgroundColor: on ? (dark ? 'rgba(17,17,19,0.12)' : 'rgba(255,255,255,0.22)') : colors.inset }]}>
                <Text maxFontSizeMultiplier={1.2} style={[styles.countText, { color: fg }]}>{updates.filter(match).length}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {list.length ? (
        list.map((u) => (
          <UpdateRow key={idOf(u)} u={u} run={run} busy={busy} setupId={setupId} confirm={confirm} setConfirm={setConfirm} offline={offline} />
        ))
      ) : (
        <Text style={[styles.meta, styles.none, { color: colors.muted }]}>{current[3]}</Text>
      )}
    </Panel>
  );
};

const Official = () => {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { colors, dark } = useThemeTokens();
  const knownSetupId = user?.activeSetupId || getCachedActiveSetup()?.setup?._id || '';
  const initialCache = (knownSetupId ? getCached(`setup:${knownSetupId}:official`)?.value : null) || null;
  const [st, setSt] = useState(() =>
    initialCache?.setup
      ? {
          loading: false,
          error: '',
          noSetup: false,
          hasSetups: true,
          setupsCount: 1,
          archivedCount: 0,
          activatableCount: 1,
          setup: initialCache.setup,
          status: initialCache.status || null,
          joined: Boolean(initialCache.joined),
          updates: initialCache.updates || [],
          optOuts: initialCache.optOuts || [],
        }
      : {
          loading: true,
          error: '',
          noSetup: false,
          hasSetups: false,
          setupsCount: 0,
          archivedCount: 0,
          activatableCount: 0,
          setup: null,
          status: null,
          joined: false,
          updates: [],
          optOuts: [],
        }
  );
  const setupRef = useRef(st.setup);
  setupRef.current = st.setup;
  const netOffline = useNetworkOffline();
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(false);
  const isOffline = offline || netOffline;
  const [busy, setBusy] = useState('');
  const [flash, setFlash] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const wide = useWindowDimensions().width >= WIDE_BREAKPOINT;

  useEffect(() => {
    if (searchParams.get('section') !== 'hidden' || !st.joined) return;
    setHiddenOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('section');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, st.joined]);

  const load = useCallback(async () => {
    let candidateId = setupRef.current?._id || user?.activeSetupId || getCachedActiveSetup()?.setup?._id;
    if (!candidateId) {
      const setupsList = await hydratePersistedValue('setups:list:all');
      if (Array.isArray(setupsList)) {
        const active = setupsList.find((s) => s.status !== 'archived');
        candidateId = active?._id;
      }
    }
    let cached = candidateId ? getCached(`setup:${candidateId}:official`)?.value : null;
    if (!cached && candidateId) cached = await hydratePersistedValue(`setup:${candidateId}:official`);
    if (cached?.setup) {
      setSt((p) =>
        isSameSnapshot(
          { setup: p.setup, status: p.status, joined: p.joined, updates: p.updates, optOuts: p.optOuts },
          cached
        )
          ? { ...p, loading: false, error: '' }
          : {
              loading: false,
              error: '',
              noSetup: false,
              hasSetups: true,
              setupsCount: 1,
              archivedCount: 0,
              activatableCount: 1,
              setup: cached.setup,
              status: cached.status || null,
              joined: Boolean(cached.joined),
              updates: cached.updates || [],
              optOuts: cached.optOuts || [],
            }
      );
    } else {
      setSt((p) => ({ ...p, loading: !p.setup, error: '' }));
    }

    setSyncing(true);
    try {
      const resolved = await resolveActiveSetup();
      if (resolved.noSetup || !resolved.setup) {
        setOffline(false);
        return setSt((p) => ({
          ...p,
          loading: false,
          noSetup: true,
          hasSetups: Boolean(resolved.hasSetups),
          setupsCount: resolved.setupsCount ?? (resolved.hasSetups ? 1 : 0),
          archivedCount: resolved.archivedCount ?? 0,
          activatableCount: resolved.activatableCount ?? 0,
          setup: null,
          redirectTo: resolved.redirectTo,
        }));
      }
      const setup = resolved.setup;
      const id = setup._id;
      const status = await officialApi.status(id);
      const joined = Boolean(status?.officialStatus === 'joined' || status?.joined || status?.isJoined || setup.officialScheduleId);
      const [updates, optOuts] = await Promise.all([joined ? officialApi.updates(id) : [], officialApi.optOuts(id).catch(() => [])]);
      const snap = { setup, status, joined, updates, optOuts };
      setOffline(false);
      setCached(`setup:${id}:official`, snap, { persist: setup?.status !== 'archived' });
      setSt({
        loading: false,
        error: '',
        noSetup: false,
        hasSetups: true,
        setupsCount: 1,
        archivedCount: 0,
        activatableCount: 1,
        setup,
        status,
        joined,
        updates,
        optOuts,
      });
    } catch (e) {
      if (isNetworkOfflineError(e)) setOffline(true);
      setSt((p) => ({
        ...p,
        loading: false,
        error: p.setup ? '' : msg(e, 'Could not load the official schedule'),
      }));
    } finally {
      setSyncing(false);
    }
  }, [user?.activeSetupId]);

  useEffect(() => { if (user) load(); }, [user, load]);
  usePullToRefresh(() => (user ? load() : null));
  useOnReconnect(() => { if (user) load(); });

  const run = async (key, fn, { ok, reload = true, quiet = false } = {}) => {
    setBusy(key);
    setFlash(null);
    try {
      await fn();
      if (ok) setFlash({ tone: 'ok', text: ok });
      if (reload) await load();
    } catch (e) {
      if (!quiet) setFlash({ tone: 'err', text: msg(e) });
    } finally {
      setBusy('');
    }
  };

  if (authLoading) {
    return (
      <View style={styles.page}>
        <PageSpinner compact label="Official schedule" sub="Syncing class representative updates…" />
      </View>
    );
  }

  if (user?.campusMode === 'general') {
    return (
      <View style={[styles.page, wide && styles.pageWide]}>
        <Panel style={{ padding: 18, gap: 10 }}>
          <Text style={{ fontSize: 20, fontWeight: '700', color: colors.ink }}>Shared setups</Text>
          <Text style={{ fontSize: 13.5, color: colors.muted, lineHeight: 20 }}>
            Official CR Schedules are exclusively for BIT Mesra. For your college, you can join a classmate&apos;s timetable in 1 tap using Shared Setups.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 4 }}>
            <Btn primary onPress={() => navigate('/shared')}>
              Browse &amp; join by code
            </Btn>
            <Btn onPress={() => navigate(ROUTES.home)}>
              Back to home
            </Btn>
          </View>
        </Panel>
      </View>
    );
  }

  const { setup, status, joined, updates, optOuts, loading, error, noSetup } = st;
  if (noSetup) {
    return (
      <View style={[styles.page, wide && styles.pageWide]}>
        <NoSetupNavigator
          hasSetups={st.hasSetups}
          setupsCount={st.setupsCount}
          archivedCount={st.archivedCount}
          activatableCount={st.activatableCount}
          contextLabel="Official schedule"
          showHomeLink
          onRefresh={load}
          refreshing={loading}
          user={user}
        />
      </View>
    );
  }

  const sid = setup?._id;
  const schedule = status?.schedule ?? status?.officialSchedule;
  const syncText = status?.sync?.status;
  const ink = { color: colors.ink };
  const muted = { color: colors.muted };

  const sync = () =>
    run('sync', async () => {
      const r = await officialApi.sync(sid);
      setSt((p) => ({ ...p, status: { ...p.status, sync: r?.sync ?? r } }));
    }, { ok: "Synced with your CR's schedule." });
  const leave = () =>
    run('leave', async () => {
      await officialApi.leave(sid, { confirm: true });
      setLeaving(false);
    }, { ok: 'You left the official schedule.' });

  return (
    <View style={[styles.page, wide && styles.pageWide]}>
      <Panel>
        <View style={styles.row}>
          <Link to={ROUTES.home} style={StyleSheet.flatten([styles.iconBtn, surface(colors, dark)])}>
            <ArrowLeft size={16} color={colors.ink} />
          </Link>
          <View style={styles.flex}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.title, ink]}>Official schedule</Text>
              <SyncStatusPill syncing={syncing} offline={offline} onRetry={load} />
            </View>
            <Text style={[styles.meta, muted]}>Your CR's timetable, kept in sync.</Text>
          </View>
          {user ? (
            <Pressable onPress={load} hitSlop={6} accessibilityRole="button" accessibilityLabel="Refresh"
              style={({ pressed }) => [styles.iconBtn, surface(colors, dark, pressed)]}>
              <RefreshCw size={15} color={colors.ink} />
            </Pressable>
          ) : null}
        </View>

        {user && setup && joined ? (
          <>
            <View style={[styles.item, styles.row, surface(colors, dark)]}>
              <View style={[styles.iconBtn, { backgroundColor: rgba(colors.accent, 0.18, colors.brandBg) }]}>
                <Megaphone size={16} color={colors.accent} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.name, ink]}>{schedule ? titleOf(schedule) : setup.name}</Text>
                <Text style={[styles.meta, muted]}>
                  In sync{when(setup.joinedOfficialAt) ? `, joined ${when(setup.joinedOfficialAt)}` : ''}
                  {syncText ? ` · Last sync: ${humanize(syncText).toLowerCase()}` : ''}
                </Text>
              </View>
            </View>
            {isOffline ? (
              <Alert type="info">
                You are offline. CR updates and schedule syncing require an internet connection; your last synced schedule stays visible here.
              </Alert>
            ) : null}
            {leaving ? (
              <View style={[styles.item, tint(colors.warnSolid, dark)]}>
                <Text style={[styles.meta, { color: colors.warnFg }]}>
                  Leave this schedule? Your setup, classes and attendance stay, but you'll stop receiving changes from your CR.
                </Text>
                <View style={styles.actionRow}>
                  <Btn solid color={colors.badSolid} label="Leave schedule" loading={busy === 'leave'} disabled={isOffline} onPress={leave} />
                  <Btn label="Stay" onPress={() => setLeaving(false)} />
                </View>
              </View>
            ) : (
              <View style={styles.actionRow}>
                {Array.isArray(schedule?.groups) && schedule.groups.length > 0 ? (
                  <Btn
                    icon={SlidersHorizontal}
                    label="Batches & electives"
                    disabled={isOffline}
                    onPress={() => navigate(`/setups/${sid}?tab=official&changeGroups=1`)}
                    style={wide ? styles.actionFlex : styles.fullRow}
                  />
                ) : null}
                <Btn icon={RefreshCw} label="Sync now" color={colors.accent} loading={busy === 'sync'} disabled={isOffline} onPress={sync} style={styles.actionFlex} />
                <Btn label="Leave" disabled={isOffline} onPress={() => setLeaving(true)} />
              </View>
            )}
          </>
        ) : null}
      </Panel>

      {!user ? (
        <Panel>
          <Text style={[styles.head, styles.center, ink]}>Log in to see your official schedule</Text>
          <Text style={[styles.meta, styles.center, muted]}>Official schedules are matched to your college, branch and section.</Text>
          <Btn solid label="Log in" onPress={() => navigate(ROUTES.login)} />
        </Panel>
      ) : (
        <>
          {flash ? <Alert type={flash.tone === 'err' ? 'error' : 'success'}>{flash.text}</Alert> : null}
          {loading && !setup ? <PageSpinner compact label="Syncing schedule" sub="Loading rules, updates, and opt-outs…" /> : null}
          {error ? (
            <Panel>
              <Text style={[styles.head, ink]}>We couldn't load this page</Text>
              <Text style={[styles.meta, muted]}>{error}. If the server was asleep, it can take up to a minute to wake up.</Text>
              <Btn label="Try again" onPress={load} style={styles.start} />
            </Panel>
          ) : null}

          {setup ? (
            <SetupEndedPrompt
              setup={setup}
              onArchived={async () => {
                await refreshUser?.();
                await load();
              }}
              onDeleted={async () => {
                await refreshUser?.();
                await load();
              }}
            />
          ) : null}

          {setup && joined ? (
            <>
              <Inbox updates={updates} setupId={sid} run={run} busy={busy} wantedTab={searchParams.get('tab')} offline={isOffline} />
              <Panel>
                <Pressable onPress={() => setHiddenOpen((v) => !v)} hitSlop={8} accessibilityState={{ expanded: hiddenOpen }} style={styles.row}>
                  <Text style={[styles.head, ink]}>Hidden by you</Text>
                  <View style={[styles.count, { backgroundColor: colors.inset }]}>
                    <Text style={[styles.countText, ink]}>{optOuts.length}</Text>
                  </View>
                  <View style={styles.flex} />
                  {hiddenOpen ? <ChevronUp size={16} color={colors.muted} /> : <ChevronDown size={16} color={colors.muted} />}
                </Pressable>
                {hiddenOpen && !optOuts.length ? (
                  <Text style={[styles.meta, muted]}>Nothing hidden. Official items you delete show up here so you can bring them back.</Text>
                ) : null}
                {hiddenOpen
                  ? optOuts.map((o) => {
                      const kind = o.kind ?? o.targetKind;
                      const oid = o.targetId ?? o.id ?? o._id;
                      return (
                        <View key={`${kind}${oid}`} style={[styles.item, styles.actionRow, surface(colors, dark)]}>
                          <View style={[styles.flex, styles.optOutInfo]}>
                            <Text style={[styles.name, ink]}>{itemLabel(o) || humanize(kind || 'item')}</Text>
                            <Text style={[styles.meta, muted]}>{humanize(kind || 'item')}</Text>
                          </View>
                          <Btn icon={RotateCcw} label="Restore" disabled={isOffline} loading={busy === `o${oid}`}
                            onPress={() => run(`o${oid}`, () => officialApi.restore(sid, kind, oid), { ok: 'Item restored.' })} />
                        </View>
                      );
                    })
                  : null}
              </Panel>
            </>
          ) : null}

          {setup && !joined && !loading ? <OfficialJoin setupId={sid} onJoined={load} /> : null}
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 840, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  actionFlex: { flexGrow: 1, flexBasis: 0, minWidth: 110 },
  fullRow: { flexBasis: '100%' },
  pageWide: { paddingHorizontal: 20, paddingVertical: 16, gap: 14 },
  date: { marginLeft: 'auto' },
  optOutInfo: { minWidth: 160 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  flex: { flex: 1, minWidth: 0 },
  start: { alignSelf: 'flex-start' },
  center: { textAlign: 'center' },
  none: { textAlign: 'center', paddingVertical: 16 },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  head: { fontSize: 15, fontWeight: '700' },
  name: { fontSize: 14, fontWeight: '700', lineHeight: 20 },
  meta: { fontSize: 12.5, lineHeight: 18 },
  iconBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  item: { borderRadius: 16, padding: 12, gap: 8, overflow: 'hidden' },
  edge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16 },
  tab: { flexGrow: 1, flexShrink: 1, minHeight: 40, paddingHorizontal: 6, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tabText: { flexShrink: 1, fontSize: 13, fontWeight: '700' },
  count: { minWidth: 20, paddingHorizontal: 6, borderRadius: 999, alignItems: 'center' },
  countText: { fontSize: 11, lineHeight: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
});

export default Official;