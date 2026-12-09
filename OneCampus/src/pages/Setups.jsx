import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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
import { setupsApi, errMsg } from '@/api/endpoints';
import { Alert, Badge, Button, Card, PageHeader, fmtDate } from '@/components/Ui';
import {
  ConfirmDialog,
  FadeIn,
  Flash,
  SemesterBar,
  SkeletonCards,
  Tabs,
  useFlash,
} from '@/components/Ux';
import { useThemeTokens } from '@/styles/darkTheme';
import { toneFor } from '@/styles/tones';

const NEW_SETUP_PATH = '/onboarding/setup';
const scopeOf = (s) =>
  [s.branch, s.section && `Section ${s.section}`, s.semesterLabel, s.academicYear]
    .filter(Boolean)
    .join(' · ');

const STEPS = [
  { icon: Layers, title: 'Create a setup', text: 'Name your semester and set its start and end dates.' },
  { icon: Link2, title: 'Join your class schedule', text: "Follow your CR's official timetable, or add subjects yourself." },
  { icon: ClipboardCheck, title: 'Mark attendance', text: 'Tap present or absent each day and watch your percentage.' },
];

const Setups = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const brandTone = toneFor(colors, 'brand');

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

  useEffect(() => {
    load();
  }, [load]);

  const current = useMemo(
    () => all.find((s) => s._id === user?.activeSetupId && s.status !== 'archived'),
    [all, user]
  );
  const counts = useMemo(
    () => ({
      all: all.length,
      active: all.filter((s) => s.status !== 'archived').length,
      archived: all.filter((s) => s.status === 'archived').length,
    }),
    [all]
  );

  const showHero = Boolean(current) && filter !== 'archived';
  const visible = all
    .filter((s) =>
      filter === 'all' ? true : filter === 'archived' ? s.status === 'archived' : s.status !== 'archived'
    )
    .filter((s) => !(showHero && s._id === current._id));

  const act = async (id, fn, failText, okText) => {
    setBusyId(id);
    setError('');
    try {
      await fn(id);
      await Promise.all([load(), refreshUser()]);
      if (okText) flash(okText);
    } catch (e) {
      setError(errMsg(e, failText));
    } finally {
      setBusyId(null);
    }
  };

  const confirmArchive = async () => {
    const s = toArchive;
    await act(s._id, setupsApi.archive, 'Could not archive', `"${s.name}" archived`);
    setToArchive(null);
  };

  return (
    <View style={styles.page}>
      <PageHeader
        title="Your setups"
        subtitle="One setup is one semester. Keep the current one up to date and archive the old ones."
        action={
          <Button onPress={() => navigate(NEW_SETUP_PATH)}>
            <Plus size={15} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>New setup</Text>
          </Button>
        }
      />

      <View style={{ gap: 14 }}>
        {error ? <Alert type="error">{error}</Alert> : null}
        <Flash message={flashMsg} />

        {loading ? (
          <SkeletonCards count={4} />
        ) : all.length === 0 ? (
          <FadeIn>
            <Card style={styles.onboardCard}>
              <Text style={[styles.onboardTitle, { color: colors.ink }]}>
                Let's get your semester started
              </Text>
              <Text style={[styles.onboardSub, { color: colors.muted }]}>
                Three quick steps and your timetable is ready.
              </Text>
              <View style={styles.stepList}>
                {STEPS.map(({ icon: Icon, title, text }, i) => (
                  <View
                    key={title}
                    style={[
                      styles.stepItem,
                      { backgroundColor: colors.inset, borderColor: colors.lineSoft },
                    ]}
                  >
                    <Text style={[styles.stepWatermark, { color: colors.lineStrong }]}>
                      {i + 1}
                    </Text>
                    <View style={[styles.stepIcon, { backgroundColor: brandTone.bg }]}>
                      <Icon size={20} color={brandTone.tx} />
                    </View>
                    <Text style={[styles.stepTitle, { color: colors.ink }]}>{title}</Text>
                    <Text style={[styles.stepText, { color: colors.muted }]}>{text}</Text>
                  </View>
                ))}
              </View>
              <View style={{ marginTop: 18, alignSelf: 'flex-start' }}>
                <Button onPress={() => navigate(NEW_SETUP_PATH)}>
                  <Plus size={15} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Create my first setup</Text>
                </Button>
              </View>
            </Card>
          </FadeIn>
        ) : (
          <>
            {showHero ? (
              <FadeIn>
                <Card style={styles.heroCard}>
                  <View style={[styles.heroBar, { backgroundColor: colors.accent }]} />
                  <View style={styles.heroInner}>
                    <View style={[styles.currentChip, { backgroundColor: brandTone.bg }]}>
                      <CheckCircle2 size={13} color={brandTone.tx} />
                      <Text style={[styles.currentChipText, { color: brandTone.tx }]}>
                        Current setup
                      </Text>
                    </View>
                    <Text style={[styles.heroName, { color: colors.ink }]}>{current.name}</Text>
                    {scopeOf(current) ? (
                      <Text style={[styles.heroScope, { color: colors.muted }]}>
                        {scopeOf(current)}
                      </Text>
                    ) : null}

                    <View style={styles.heroActions}>
                      <Button style={{ flex: 1 }} onPress={() => navigate('/dashboard')}>
                        <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Today's classes</Text>
                        <ArrowRight size={15} color="#FFFFFF" />
                      </Button>
                      <Button variant="glass" style={{ flex: 1 }} onPress={() => navigate(`/setups/${current._id}`)}>
                        Manage
                      </Button>
                    </View>

                    <View style={{ marginTop: 14, gap: 6 }}>
                      <SemesterBar start={current.startDate} end={current.endDate} />
                      <Text style={[styles.dateSpan, { color: colors.muted }]}>
                        {fmtDate(current.startDate)} → {fmtDate(current.endDate)}
                      </Text>
                    </View>
                  </View>
                </Card>
              </FadeIn>
            ) : null}

            {!showHero ? (
              <Card style={[styles.emptyCard, { marginBottom: 4 }]}>
                <Text style={[styles.emptyTitle, { color: colors.ink }]}>No current setup active</Text>
                <Text style={[styles.emptySub, { color: colors.muted, marginBottom: 14 }]}>
                  Activate one of your setups below to open Today, Timetable, Attendance, and Calendar, or create a new semester setup.
                </Text>
                <Button size="sm" onPress={() => navigate(NEW_SETUP_PATH)}>
                  <Plus size={14} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Create new setup</Text>
                </Button>
              </Card>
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
              <FadeIn>
                <Card style={styles.emptyCard}>
                  <View style={[styles.emptyIcon, { backgroundColor: brandTone.bg }]}>
                    <CalendarDays size={22} color={brandTone.tx} />
                  </View>
                  <Text style={[styles.emptyTitle, { color: colors.ink }]}>
                    {filter === 'archived'
                      ? 'No archived setups'
                      : showHero
                      ? "That's your only active setup"
                      : 'Nothing here'}
                  </Text>
                  <Text style={[styles.emptySub, { color: colors.muted }]}>
                    {filter === 'archived'
                      ? 'Old semesters will appear here when you archive them.'
                      : 'Create another one whenever a new semester begins.'}
                  </Text>
                </Card>
              </FadeIn>
            ) : (
              <View style={{ gap: 12 }}>
                {visible.map((s, i) => {
                  const archived = s.status === 'archived';
                  const busy = busyId === s._id;
                  return (
                    <FadeIn key={s._id} delay={i * 45}>
                      <Card style={styles.itemCard}>
                        <View
                          style={[
                            styles.itemTopBar,
                            { backgroundColor: archived ? colors.lineStrong : colors.accent },
                          ]}
                        />
                        <View style={styles.itemInner}>
                          <View style={styles.itemHdr}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={[styles.itemName, { color: colors.ink }]} numberOfLines={1}>
                                {s.name}
                              </Text>
                              {scopeOf(s) ? (
                                <Text style={[styles.itemScope, { color: colors.muted }]}>
                                  {scopeOf(s)}
                                </Text>
                              ) : null}
                            </View>
                            {archived ? (
                              <Badge tone="amber">Archived</Badge>
                            ) : s.officialScheduleId ? (
                              <Badge tone="green">Official</Badge>
                            ) : null}
                          </View>

                          <View style={{ marginTop: 12, gap: 4 }}>
                            {!archived ? (
                              <SemesterBar start={s.startDate} end={s.endDate} />
                            ) : null}
                            <Text style={[styles.dateSpan, { color: colors.muted }]}>
                              {fmtDate(s.startDate)} → {fmtDate(s.endDate)}
                            </Text>
                          </View>

                          <View style={styles.itemActions}>
                            <Button size="sm" onPress={() => navigate(`/setups/${s._id}`)}>
                              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>
                                Open
                              </Text>
                              <ChevronRight size={15} color="#FFFFFF" />
                            </Button>
                            {!archived ? (
                              <Button
                                size="sm"
                                variant="glass"
                                loading={busy}
                                onPress={() =>
                                  act(
                                    s._id,
                                    setupsApi.activate,
                                    'Could not activate',
                                    `"${s.name}" is now your current setup`
                                  )
                                }
                              >
                                <CheckCircle2 size={14} color={colors.ink} />
                                <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                                  Make current
                                </Text>
                              </Button>
                            ) : null}
                            {!archived ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onPress={() => setToArchive(s)}
                              >
                                <Archive size={14} color={colors.body} />
                                <Text style={{ color: colors.body, fontSize: 13, fontWeight: '600' }}>
                                  Archive
                                </Text>
                              </Button>
                            ) : null}
                          </View>
                        </View>
                      </Card>
                    </FadeIn>
                  );
                })}
              </View>
            )}

            {showHero ? (
              <View style={styles.archiveCurrentWrap}>
                <Button size="sm" variant="ghost" onPress={() => setToArchive(current)}>
                  <Archive size={14} color={colors.body} />
                  <Text style={{ color: colors.body, fontSize: 13, fontWeight: '600' }}>
                    Archive current setup
                  </Text>
                </Button>
              </View>
            ) : null}
          </>
        )}
      </View>

      <ConfirmDialog
        open={Boolean(toArchive)}
        title="Archive this setup?"
        confirmLabel="Archive setup"
        busy={busyId === toArchive?._id}
        onConfirm={confirmArchive}
        onClose={() => setToArchive(null)}
      >
        <Text style={{ color: colors.body, fontSize: 14, lineHeight: 20 }}>
          <Text style={{ fontWeight: '700', color: colors.ink }}>{toArchive?.name}</Text> becomes read-only: you can still look at it, but you can no longer change its classes or attendance.
        </Text>
        {toArchive?._id === user?.activeSetupId ? (
          <Text style={{ color: colors.body, fontSize: 14, lineHeight: 20, marginTop: 8 }}>
            It is your current setup, so you will need to make another one current afterwards.
          </Text>
        ) : null}
      </ConfirmDialog>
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
  onboardCard: {
    padding: 18,
  },
  onboardTitle: {
    fontSize: 21,
    fontWeight: '700',
  },
  onboardSub: {
    fontSize: 14,
    marginTop: 4,
  },
  stepList: {
    marginTop: 18,
    gap: 10,
  },
  stepItem: {
    position: 'relative',
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  stepWatermark: {
    position: 'absolute',
    top: 12,
    right: 16,
    fontSize: 26,
    fontWeight: '700',
  },
  stepIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 12,
  },
  stepText: {
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 3,
  },
  heroCard: {
    padding: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  heroBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  heroInner: {
    padding: 18,
    paddingLeft: 20,
  },
  currentChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  currentChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  heroName: {
    fontSize: 23,
    fontWeight: '700',
    marginTop: 10,
  },
  heroScope: {
    fontSize: 13.5,
    marginTop: 3,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  dateSpan: {
    fontSize: 12.5,
  },
  emptyCard: {
    padding: 24,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    marginTop: 10,
  },
  emptySub: {
    fontSize: 13.5,
    textAlign: 'center',
    marginTop: 4,
  },
  itemCard: {
    padding: 0,
    overflow: 'hidden',
  },
  itemTopBar: {
    height: 4,
    width: '100%',
  },
  itemInner: {
    padding: 16,
  },
  itemHdr: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  itemName: {
    fontSize: 17.5,
    fontWeight: '700',
  },
  itemScope: {
    fontSize: 13,
    marginTop: 2,
  },
  itemActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  archiveCurrentWrap: {
    alignItems: 'flex-end',
  },
});

export default Setups;
