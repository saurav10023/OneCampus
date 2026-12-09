import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CheckCheck, ChevronDown, ChevronUp, Megaphone, RefreshCw, RotateCcw } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, useNavigate } from '@/lib/router';
import { Alert, Badge, Button, Card } from '@/components/Ui';
import OfficialJoin from '@/components/OfficialJoin';
import { homeApi, msg } from '@/api/home';
import { officialApi } from '@/api/official';
import { useThemeTokens } from '@/styles/darkTheme';

const ROUTES = { home: '/', setup: '/onboarding/setup', login: '/login' };

const humanize = (k) => {
  const t = String(k).replace(/([A-Z])/g, ' $1').replace(/[_-]/g, ' ').trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const itemLabel = (x) =>
  typeof x === 'string' ? x : x?.name ?? x?.title ?? x?.label ?? x?.summary ?? x?.subjectName ?? '';
const when = (v) => {
  const d = v ? new Date(v) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getDate()} ${months[d.getMonth()]}`;
};
const titleOf = (s) =>
  s
    ? [s.semesterLabel, [s.branch, s.section].filter(Boolean).join('-')].filter(Boolean).join(' ') +
      (s.academicYear ? `, ${s.academicYear}` : '')
    : 'Official schedule';
const updateText = (u) =>
  typeof u.summary === 'string' && u.summary
    ? u.summary
    : u.summary?.text || `A ${u.targetKind || 'schedule item'} was ${u.change || 'updated'}.`;

const changeTone = { added: 'green', updated: 'brand', withdrawn: 'red', conflict: 'amber' };
const idOf = (x) => x?._id ?? x?.id;

const UpdateRow = ({ u, run, busy, setupId, confirm, setConfirm, colors }) => {
  const pending = u.status === 'pending';
  const unread = !u.readAt;
  const key = idOf(u);

  const accept = async (flags = {}) => {
    try {
      await officialApi.accept(setupId, key, flags);
    } catch (e) {
      if (e?.response?.status === 409) {
        setConfirm({
          id: key,
          errors: e.response.data?.errors?.length
            ? e.response.data.errors
            : [e.response.data?.message || 'This change needs your confirmation.'],
        });
        return;
      }
      throw e;
    }
    setConfirm(null);
  };

  return (
    <View style={[styles.updateItem, { backgroundColor: colors.inset }]}>
      <View style={styles.updateTop}>
        <View
          style={[
            styles.unreadDot,
            { backgroundColor: unread ? colors.accent : 'transparent' },
          ]}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.updateText, { color: colors.ink }]}>{updateText(u)}</Text>
          <View style={styles.updateBadges}>
            {u.change ? (
              <Badge tone={changeTone[u.change] || 'brand'}>{humanize(u.change)}</Badge>
            ) : null}
            {pending ? <Badge tone="amber">Needs you</Badge> : null}
            {u.status === 'dismissed' || u.status === 'superseded' ? (
              <Badge tone="amber">{humanize(u.status)}</Badge>
            ) : null}
            {when(u.createdAt) ? (
              <Text style={[styles.whenText, { color: colors.muted }]}>{when(u.createdAt)}</Text>
            ) : null}
          </View>
        </View>
      </View>

      {confirm?.id === key ? (
        <View
          style={[
            styles.confirmBox,
            { backgroundColor: colors.warnBg, borderColor: colors.warnLine },
          ]}
        >
          {confirm.errors.map((x) => (
            <Text key={x} style={[styles.confirmText, { color: colors.warnFg }]}>
              {x}
            </Text>
          ))}
          <View style={styles.confirmBtns}>
            <Button
              size="sm"
              onPress={() =>
                run(`a${key}`, () => accept({ confirm: true, confirmOverlap: true }), {
                  ok: 'Change accepted.',
                })
              }
            >
              Accept anyway
            </Button>
            <Button size="sm" variant="glass" onPress={() => setConfirm(null)}>
              Cancel
            </Button>
          </View>
        </View>
      ) : null}

      {(pending || unread) && confirm?.id !== key ? (
        <View style={styles.actionRow}>
          {pending ? (
            <>
              <Button
                size="sm"
                loading={busy === `a${key}`}
                onPress={() => run(`a${key}`, () => accept(), { ok: 'Change accepted.' })}
              >
                Accept
              </Button>
              <Button
                size="sm"
                variant="glass"
                loading={busy === `d${key}`}
                onPress={() =>
                  run(`d${key}`, () => officialApi.dismiss(setupId, key), {
                    ok: 'Change dismissed.',
                  })
                }
              >
                Dismiss
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="glass"
              onPress={() => run(`r${key}`, () => officialApi.read(setupId, key), { quiet: true })}
            >
              Mark as read
            </Button>
          )}
        </View>
      ) : null}
    </View>
  );
};

const TABS = [
  ['all', 'All'],
  ['pending', 'Needs you'],
  ['archived', 'Dismissed'],
];

const Inbox = ({ updates, setupId, run, busy, colors }) => {
  const [tab, setTab] = useState('all');
  const [confirm, setConfirm] = useState(null);

  const counts = useMemo(
    () => ({
      all: updates.filter((u) => u.status !== 'dismissed' && u.status !== 'superseded').length,
      pending: updates.filter((u) => u.status === 'pending').length,
      archived: updates.filter((u) => u.status === 'dismissed' || u.status === 'superseded').length,
    }),
    [updates]
  );

  const unread = updates.filter((u) => !u.readAt && u.status !== 'superseded').length;
  const list = updates
    .filter((u) =>
      tab === 'pending'
        ? u.status === 'pending'
        : tab === 'archived'
        ? u.status === 'dismissed' || u.status === 'superseded'
        : u.status !== 'dismissed' && u.status !== 'superseded'
    )
    .sort(
      (a, b) =>
        Number(b.status === 'pending') - Number(a.status === 'pending') ||
        String(b.createdAt).localeCompare(String(a.createdAt))
    );

  return (
    <Card style={styles.card}>
      <View style={styles.inboxHdr}>
        <Text style={[styles.secTitle, { color: colors.ink }]}>Updates</Text>
        {unread > 0 ? (
          <Button
            size="sm"
            variant="glass"
            onPress={() =>
              run('readall', () => officialApi.readAll(setupId), {
                ok: 'All updates marked as read.',
              })
            }
          >
            <CheckCheck size={14} color={colors.ink} />
            <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>Mark all read</Text>
          </Button>
        ) : null}
      </View>

      <View
        style={[
          styles.tabTrack,
          { backgroundColor: colors.inset, borderColor: colors.line },
        ]}
      >
        {TABS.map(([k, label]) => {
          const on = tab === k;
          return (
            <TouchableOpacity
              key={k}
              onPress={() => setTab(k)}
              style={[styles.tabBtn, on ? { backgroundColor: colors.accent } : null]}
            >
              <Text style={[styles.tabLabel, { color: on ? '#FFFFFF' : colors.body }]}>
                {label}{' '}
                <Text style={{ color: on ? 'rgba(255,255,255,0.75)' : colors.muted }}>
                  {counts[k]}
                </Text>
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {list.length ? (
        <View style={{ gap: 10, marginTop: 14 }}>
          {list.map((u) => (
            <UpdateRow
              key={idOf(u)}
              u={u}
              run={run}
              busy={busy}
              setupId={setupId}
              confirm={confirm}
              setConfirm={setConfirm}
              colors={colors}
            />
          ))}
        </View>
      ) : (
        <View style={[styles.emptyUpdates, { backgroundColor: colors.inset }]}>
          <Text style={[styles.emptyUpdatesText, { color: colors.muted }]}>
            {tab === 'pending'
              ? 'Nothing is waiting for you.'
              : tab === 'archived'
              ? 'No dismissed updates.'
              : 'No updates yet. Changes from your CR will appear here.'}
          </Text>
        </View>
      )}
    </Card>
  );
};

const Skeleton = ({ colors }) => (
  <View style={{ gap: 12 }}>
    <View style={{ height: 104, borderRadius: 16, backgroundColor: colors.lineSoft }} />
    <View style={{ height: 220, borderRadius: 16, backgroundColor: colors.lineSoft }} />
  </View>
);

const Official = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();

  const [st, setSt] = useState({
    loading: true,
    error: '',
    noSetup: false,
    setup: null,
    status: null,
    joined: false,
    updates: [],
    optOuts: [],
  });
  const [busy, setBusy] = useState('');
  const [flash, setFlash] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [hiddenOpen, setHiddenOpen] = useState(false);

  const load = useCallback(async () => {
    setSt((p) => ({ ...p, loading: !p.setup, error: '' }));
    try {
      let setup;
      try {
        setup = await homeApi.activeSetup();
      } catch (e) {
        if (e?.response?.status === 404) {
          return setSt((p) => ({ ...p, loading: false, noSetup: true }));
        }
        throw e;
      }
      const id = setup._id;
      const status = await officialApi.status(id);
      const joined = Boolean(
        status?.officialStatus === 'joined' ||
          status?.joined ||
          status?.isJoined ||
          setup.officialScheduleId
      );
      const [updates, optOuts] = await Promise.all([
        joined ? officialApi.updates(id) : [],
        officialApi.optOuts(id).catch(() => []),
      ]);
      setSt({ loading: false, error: '', noSetup: false, setup, status, joined, updates, optOuts });
    } catch (e) {
      setSt((p) => ({
        ...p,
        loading: false,
        error: msg(e, 'Could not load the official schedule'),
      }));
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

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
        <Skeleton colors={colors} />
      </View>
    );
  }

  const { setup, status, joined, updates, optOuts, loading, error, noSetup } = st;
  const sid = setup?._id;
  const schedule = status?.schedule ?? status?.officialSchedule;
  const syncText = status?.sync?.status;

  return (
    <View style={styles.page}>
      <View style={styles.hdr}>
        <View style={{ flex: 1 }}>
          <Link to={ROUTES.home}>
            <Text style={[styles.backLink, { color: colors.accent }]}>Back to home</Text>
          </Link>
          <Text style={[styles.pageTitle, { color: colors.ink }]}>Official schedule</Text>
          <Text style={[styles.pageSub, { color: colors.muted }]}>
            The timetable your class representative publishes. Join it and every change reaches you without retyping.
          </Text>
        </View>
        {user ? (
          <Button size="sm" variant="glass" onPress={load}>
            <RefreshCw size={15} color={colors.ink} />
            <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>Refresh</Text>
          </Button>
        ) : null}
      </View>

      {!user ? (
        <Card style={styles.centerCard}>
          <Text style={[styles.centerTitle, { color: colors.ink }]}>
            Log in to see your official schedule
          </Text>
          <Text style={[styles.centerSub, { color: colors.muted }]}>
            Official schedules are matched to your college, branch and section.
          </Text>
          <View style={{ marginTop: 16 }}>
            <Button onPress={() => navigate(ROUTES.login)}>Log in</Button>
          </View>
        </Card>
      ) : (
        <View style={{ gap: 14 }}>
          {flash ? (
            <Alert type={flash.tone === 'err' ? 'error' : 'success'}>{flash.text}</Alert>
          ) : null}

          {loading && !setup ? <Skeleton colors={colors} /> : null}

          {error ? (
            <Card style={styles.card}>
              <Text style={[styles.secTitle, { color: colors.ink }]}>We couldn't load this page</Text>
              <Text style={[styles.centerSub, { color: colors.muted, textAlign: 'left', marginTop: 4 }]}>
                {error}. If the server was asleep, it can take up to a minute to wake up.
              </Text>
              <View style={{ marginTop: 12, alignSelf: 'flex-start' }}>
                <Button variant="glass" size="sm" onPress={load}>
                  Try again
                </Button>
              </View>
            </Card>
          ) : null}

          {noSetup ? (
            <Card style={styles.centerCard}>
              <Text style={[styles.centerTitle, { color: colors.ink }]}>Set up your semester first</Text>
              <Text style={[styles.centerSub, { color: colors.muted }]}>
                Official schedules are matched to your semester, branch and section.
              </Text>
              <View style={{ marginTop: 16 }}>
                <Button onPress={() => navigate(ROUTES.setup)}>Create a setup</Button>
              </View>
            </Card>
          ) : null}

          {setup && joined ? (
            <>
              <Card style={styles.card}>
                <View style={styles.syncTop}>
                  <View style={[styles.megaBox, { backgroundColor: colors.brandBg }]}>
                    <Megaphone size={20} color={colors.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.secTitle, { color: colors.ink }]}>
                      {schedule ? titleOf(schedule) : setup.name}
                    </Text>
                    <Text style={[styles.syncMeta, { color: colors.muted }]}>
                      You're in sync{when(setup.joinedOfficialAt) ? `, joined ${when(setup.joinedOfficialAt)}` : ''}.
                      {syncText ? ` Last sync: ${humanize(syncText).toLowerCase()}.` : ''}
                    </Text>
                  </View>
                </View>

                <View style={styles.syncActions}>
                  <Button
                    size="sm"
                    variant="glass"
                    loading={busy === 'sync'}
                    onPress={() =>
                      run(
                        'sync',
                        async () => {
                          const r = await officialApi.sync(sid);
                          setSt((p) => ({
                            ...p,
                            status: { ...p.status, sync: r?.sync ?? r },
                          }));
                        },
                        { ok: "Synced with your CR's schedule." }
                      )
                    }
                  >
                    <RefreshCw size={14} color={colors.ink} />
                    <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>Sync now</Text>
                  </Button>
                  <Button size="sm" variant="glass" onPress={() => setLeaving(true)}>
                    Leave
                  </Button>
                </View>

                {leaving ? (
                  <View
                    style={[
                      styles.confirmBox,
                      { backgroundColor: colors.warnBg, borderColor: colors.warnLine, marginTop: 14 },
                    ]}
                  >
                    <Text style={[styles.confirmText, { color: colors.warnFg }]}>
                      Leave this schedule? Your setup, classes and attendance stay, but you'll stop receiving changes from your CR.
                    </Text>
                    <View style={styles.confirmBtns}>
                      <Button
                        size="sm"
                        loading={busy === 'leave'}
                        onPress={() =>
                          run(
                            'leave',
                            async () => {
                              await officialApi.leave(sid, { confirm: true });
                              setLeaving(false);
                            },
                            { ok: 'You left the official schedule.' }
                          )
                        }
                      >
                        Leave schedule
                      </Button>
                      <Button size="sm" variant="glass" onPress={() => setLeaving(false)}>
                        Stay
                      </Button>
                    </View>
                  </View>
                ) : null}
              </Card>

              <Inbox updates={updates} setupId={sid} run={run} busy={busy} colors={colors} />

              <Card style={styles.card}>
                <TouchableOpacity
                  onPress={() => setHiddenOpen((v) => !v)}
                  activeOpacity={0.7}
                  style={styles.hiddenHdr}
                >
                  <Text style={[styles.secTitle, { color: colors.ink }]}>
                    Hidden by you{' '}
                    <Text style={{ color: colors.muted, fontWeight: '400' }}>{optOuts.length}</Text>
                  </Text>
                  {hiddenOpen ? (
                    <ChevronUp size={18} color={colors.faint} />
                  ) : (
                    <ChevronDown size={18} color={colors.faint} />
                  )}
                </TouchableOpacity>

                {hiddenOpen ? (
                  optOuts.length ? (
                    <View style={{ gap: 8, marginTop: 12 }}>
                      {optOuts.map((o) => {
                        const kind = o.kind ?? o.targetKind;
                        const oid = o.targetId ?? o.id ?? o._id;
                        return (
                          <View
                            key={`${kind}${oid}`}
                            style={[styles.hiddenItem, { backgroundColor: colors.inset }]}
                          >
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={[styles.hiddenName, { color: colors.ink }]} numberOfLines={1}>
                                {itemLabel(o) || humanize(kind || 'item')}
                              </Text>
                              <Text style={[styles.hiddenKind, { color: colors.muted }]}>
                                {humanize(kind || 'item')}
                              </Text>
                            </View>
                            <Button
                              size="sm"
                              variant="glass"
                              onPress={() =>
                                run(`o${oid}`, () => officialApi.restore(sid, kind, oid), {
                                  ok: 'Item restored.',
                                })
                              }
                            >
                              <RotateCcw size={14} color={colors.ink} />
                              <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                                Restore
                              </Text>
                            </Button>
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={[styles.emptyHidden, { color: colors.muted }]}>
                      Nothing hidden. Official items you delete show up here so you can bring them back.
                    </Text>
                  )
                ) : null}
              </Card>
            </>
          ) : null}

          {setup && !joined && !loading ? <OfficialJoin setupId={sid} onJoined={load} /> : null}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 20,
  },
  hdr: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  backLink: {
    fontSize: 13,
    fontWeight: '600',
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: '700',
    marginTop: 6,
  },
  pageSub: {
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 4,
  },
  card: {
    padding: 16,
  },
  centerCard: {
    padding: 28,
    alignItems: 'center',
  },
  centerTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  centerSub: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
  },
  secTitle: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  syncTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  megaBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncMeta: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  syncActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  inboxHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  tabTrack: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 14,
  },
  tabBtn: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  updateItem: {
    borderRadius: 12,
    padding: 12,
  },
  updateTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    marginTop: 6,
  },
  updateText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  updateBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  whenText: {
    fontSize: 12,
  },
  confirmBox: {
    marginTop: 10,
    borderRadius: 11,
    borderWidth: 1,
    padding: 11,
    gap: 8,
  },
  confirmText: {
    fontSize: 13,
    lineHeight: 18,
  },
  confirmBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    paddingLeft: 18,
  },
  emptyUpdates: {
    borderRadius: 12,
    paddingVertical: 28,
    paddingHorizontal: 14,
    marginTop: 14,
    alignItems: 'center',
  },
  emptyUpdatesText: {
    fontSize: 13.5,
    textAlign: 'center',
  },
  hiddenHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hiddenItem: {
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hiddenName: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  hiddenKind: {
    fontSize: 12,
    marginTop: 1,
  },
  emptyHidden: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 10,
  },
});

export default Official;
