import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, CalendarRange, Check, CheckCircle2, ChevronDown, ChevronUp, GraduationCap, Link2, RefreshCw, Unlink } from 'lucide-react-native';
import { officialApi, errMsg } from '@/api/endpoints';
import { Alert, Button, Card, Checkbox, EmptyState, Modal, PageSpinner, Summary, Warnings } from './Ui';
import { Chip, GroupLabel } from './FormKit';
import { useThemeTokens } from '@/styles/darkTheme';

const idOf = (s) => s?._id || s?.id;
const classOf = (s) => [s.branch, s.section && `Section ${s.section}`].filter(Boolean).join(', ') || 'Official schedule';
const termOf = (s) => [s.semesterLabel, s.academicYear].filter(Boolean).join(', ');

const fmt = (s) => {
  if (!s) return '';
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  try {
    return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return String(s).slice(0, 10);
  }
};
const rangeText = (a, b) => (a && b ? `${fmt(a)} to ${fmt(b)}` : a ? `From ${fmt(a)}` : b ? `Until ${fmt(b)}` : '');

const SecondaryButton = ({ onPress, disabled, loading, children, icon: Icon, style }) => {
  const { colors } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.secondaryBtn,
        { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line, opacity: disabled ? 0.5 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.accent} />
      ) : (
        <>
          {Icon ? <Icon size={15} color={colors.ink} /> : null}
          <Text style={[styles.secondaryText, { color: colors.ink }]}>{children}</Text>
        </>
      )}
    </Pressable>
  );
};

// Icon tile, title and one supporting line.
const Head = ({ icon: Icon, bg, fg, title, text }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={styles.rowCenter}>
      <View style={[styles.tile, { backgroundColor: bg }]}>
        <Icon size={18} color={fg} />
      </View>
      <View style={styles.flex}>
        <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
        {text ? <Text style={[styles.sub, { color: colors.muted }]}>{text}</Text> : null}
      </View>
    </View>
  );
};

const DatesPanel = ({ change, schedule }) => {
  const { colors } = useThemeTokens();
  const hasDates = Boolean(schedule?.semesterStart || schedule?.semesterEnd);

  if (!change) {
    return (
      <View style={[styles.panel, { backgroundColor: colors.inset }]}>
        <Text style={[styles.panelTitle, { color: colors.ink }]}>Semester dates stay the same</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>
          {hasDates ? 'Your dates already match the official schedule.' : 'The official schedule has no dates set, so yours are kept.'}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.panel, { backgroundColor: colors.brandBg }]}>
      <Text style={[styles.panelTitle, { color: colors.ink }]}>Your semester dates will change</Text>
      <Text style={[styles.dateOld, { color: colors.muted }]}>
        {rangeText(change.from?.startDate, change.from?.endDate) || 'No dates set'}
      </Text>
      <View style={styles.dateNewRow}>
        <ArrowRight size={14} color={colors.accent} />
        <Text style={[styles.dateNew, { color: colors.ink }]}>{rangeText(change.to?.startDate, change.to?.endDate)}</Text>
      </View>
      <Text style={[styles.sub, { color: colors.muted }]}>Applies only when you join. Your own classes are adjusted to fit.</Text>
      {change.classesLeftOut > 0 && (
        <Alert type="warning">
          {change.classesLeftOut} of your classes
          {change.markedClassesLeftOut > 0 ? ` (${change.markedClassesLeftOut} with attendance marked)` : ''} fall outside the new dates. They stop
          counting toward your attendance. Nothing is deleted, and the marks come back if the dates are widened again.
        </Alert>
      )}
    </View>
  );
};

const OfficialJoin = ({ setupId, readOnly, onJoined, autoContinue = false }) => {
  const { colors } = useThemeTokens();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [selected, setSelected] = useState(null);
  const [groups, setGroups] = useState([]);
  const [preview, setPreview] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [showChanges, setShowChanges] = useState(false);

  const load = useCallback(async () => {
    setError('');
    const [st, list] = await Promise.allSettled([officialApi.status(setupId), officialApi.listJoinable(setupId)]);
    setStatus(st.status === 'fulfilled' ? st.value : null);
    if (list.status === 'fulfilled') {
      setSchedules(list.value);
      // With only one schedule there is nothing to choose, so open it.
      if (list.value.length === 1) setSelected((cur) => cur || list.value[0]);
    } else setError(errMsg(list.reason, "We couldn't load the official schedules. Please refresh and try again."));
    setLoading(false);
  }, [setupId]);

  useEffect(() => {
    load();
  }, [load]);

  const linked = Boolean(
    status &&
      (status.officialStatus === 'joined' ||
        status.linked ||
        status.joined ||
        status.isLinked ||
        status.officialScheduleId ||
        status.scheduleId ||
        status.schedule)
  );

  const p = preview?.preview ?? preview;
  const dateChange = p?.dateChange ?? null;
  const joinedSetup = result?.setup;
  const joinedSummary = result?.summary;

  const resetPreview = () => {
    setPreview(null);
    setConfirmed(false);
    setShowChanges(false);
  };

  const choose = (s) => {
    if (idOf(s) === idOf(selected)) return;
    setSelected(s);
    setGroups([]);
    resetPreview();
    setResult(null);
    setError('');
  };

  const toggleGroup = (key) => {
    resetPreview();
    setGroups((g) => (g.includes(key) ? g.filter((x) => x !== key) : [...g, key]));
  };

  const body = () => ({ scheduleId: idOf(selected), groups });

  const doPreview = async () => {
    setBusy('preview');
    setError('');
    setConfirmed(false);
    try {
      setPreview(await officialApi.previewJoin(setupId, body()));
    } catch (e) {
      setError(errMsg(e, "We couldn't load the preview. Please try again."));
    } finally {
      setBusy('');
    }
  };

  const doJoin = async () => {
    if (!preview || !confirmed) return;
    setBusy('join');
    setError('');
    try {
      const data = await officialApi.join(setupId, { ...body(), confirm: true });
      if (autoContinue && onJoined) {
        onJoined(data);
        return;
      }
      setResult(data);
      resetPreview();
      await load();
    } catch (e) {
      setError(errMsg(e, "We couldn't join this schedule. Please try again."));
    } finally {
      setBusy('');
    }
  };

  const doLeave = async () => {
    setBusy('leave');
    setError('');
    try {
      await officialApi.leave(setupId, {});
      setLeaveOpen(false);
      setSelected(null);
      setGroups([]);
      resetPreview();
      setResult(null);
      await load();
    } catch (e) {
      setLeaveOpen(false);
      setError(errMsg(e, "We couldn't remove you from this schedule. Please try again."));
    } finally {
      setBusy('');
    }
  };

  if (loading) return <PageSpinner />;

  const details = (s) => (
    <View style={[styles.details, { borderTopColor: colors.line }]}>
      {Array.isArray(s.groups) && s.groups.length > 0 && (
        <View style={{ gap: 8 }}>
          <GroupLabel>Your lab batch or elective group</GroupLabel>
          <Text style={[styles.sub, { color: colors.muted }]}>Select all that apply, or skip.</Text>
          <View style={styles.chipWrap}>
            {s.groups.map((g, i) => (
              <Chip
                key={g.key || i}
                label={g.label || g.key}
                minWidth={0}
                selected={groups.includes(g.key)}
                disabled={Boolean(busy)}
                onPress={() => toggleGroup(g.key)}
              />
            ))}
          </View>
        </View>
      )}

      {preview ? (
        <>
          <View style={[styles.changes, { borderColor: colors.line }]}>
            <Pressable
              onPress={() => setShowChanges((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showChanges }}
              style={({ pressed }) => [styles.changesHead, pressed && { backgroundColor: colors.inset }]}
            >
              <View style={styles.flex}>
                <Text style={[styles.panelTitle, { color: colors.ink }]}>What changes</Text>
                <Text style={[styles.sub, { color: dateChange?.classesLeftOut > 0 ? colors.badFg : colors.muted }]}>
                  {dateChange
                    ? `New semester dates${dateChange.classesLeftOut > 0 ? `, ${dateChange.classesLeftOut} of your classes stop counting` : ''}`
                    : 'Semester dates stay the same'}
                </Text>
              </View>
              {showChanges ? <ChevronUp size={16} color={colors.faint} /> : <ChevronDown size={16} color={colors.faint} />}
            </Pressable>
            {showChanges && (
              <View style={styles.changesBody}>
                <DatesPanel change={dateChange} schedule={p?.schedule ?? s} />
                <Warnings data={preview} />
                <Summary data={preview} />
                <Pressable onPress={doPreview} disabled={readOnly || Boolean(busy)} accessibilityRole="button" style={styles.link}>
                  {busy === 'preview' ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <>
                      <RefreshCw size={13} color={colors.accent} />
                      <Text style={[styles.linkText, { color: colors.accent }]}>Refresh preview</Text>
                    </>
                  )}
                </Pressable>
              </View>
            )}
          </View>
          <Checkbox
            checked={confirmed}
            onChange={setConfirmed}
            label={`Cancel and lock the schedule's cancelled classes${dateChange ? ' and update my semester dates' : ''}.`}
          />
          <Button
            loading={busy === 'join'}
            onPress={doJoin}
            disabled={readOnly || !confirmed || Boolean(busy)}
            style={styles.primaryBtn}
          >
            Join schedule
          </Button>
        </>
      ) : (
        <>
          <Button loading={busy === 'preview'} onPress={doPreview} disabled={readOnly || Boolean(busy)} style={styles.primaryBtn}>
            Preview changes
          </Button>
          <Text style={[styles.hint, { color: colors.muted }]}>Nothing changes until you confirm.</Text>
        </>
      )}
    </View>
  );

  return (
    <View style={styles.root}>
      <Alert type="error">{error}</Alert>
      {readOnly && <Alert type="info">You are in view-only mode, so joining or leaving a schedule is turned off.</Alert>}

      {(result || linked) && (
        <Card style={styles.card}>
          <Head
            icon={result ? CheckCircle2 : Link2}
            bg={colors.okBg}
            fg={colors.okIcon}
            title={result ? 'You joined the official schedule' : 'You are on an official schedule'}
            text={
              result ? 'Its subjects and classes were added to your setup.' : 'Changes from your CR appear in your setup automatically.'
            }
          />

          {joinedSetup?.startDate && joinedSetup?.endDate && (
            <View style={[styles.panel, { backgroundColor: colors.inset }]}>
              <Text style={[styles.panelTitle, { color: colors.ink }]}>
                {joinedSummary?.datesChanged ? 'Semester dates updated' : 'Semester dates'}
              </Text>
              <Text style={[styles.sub, { color: colors.body }]}>{rangeText(joinedSetup.startDate, joinedSetup.endDate)}</Text>
              {joinedSummary?.classesLeftOut > 0 && (
                <Text style={[styles.sub, { color: colors.muted }]}>
                  {joinedSummary.classesLeftOut} of your classes fall outside these dates and no longer count. Their marks are kept.
                </Text>
              )}
            </View>
          )}

          {result ? <Warnings data={result} /> : null}
          <Summary data={result || status} />

          {result && onJoined && (
            <Button onPress={() => onJoined(result)} style={styles.primaryBtn}>
              Continue
            </Button>
          )}
          {linked && !readOnly && (
            <SecondaryButton icon={Unlink} onPress={() => setLeaveOpen(true)}>
              Leave schedule
            </SecondaryButton>
          )}
        </Card>
      )}

      {!linked && schedules.length === 0 && !error && (
        <EmptyState
          title="No official schedule available yet"
          text="Your class representative (CR) hasn't published a schedule for your college, branch and section. Until then, you can add your subjects and classes yourself."
        />
      )}

      {!linked && schedules.length > 0 && (
        <View style={{ gap: 10 }}>
          <Text style={[styles.intro, { color: colors.muted }]}>
            Join your CR's schedule to add all subjects and classes at once and use the official semester dates. Later updates sync automatically.
          </Text>

          {schedules.map((s) => {
            const on = idOf(s) === idOf(selected);
            const dates = rangeText(s.semesterStart, s.semesterEnd);
            return (
              <View
                key={idOf(s)}
                style={[styles.scheduleCard, { backgroundColor: colors.surface, borderColor: on ? colors.accent : colors.line }]}
              >
                <Pressable
                  onPress={() => choose(s)}
                  disabled={Boolean(busy)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${classOf(s)}, ${termOf(s)}`}
                  style={({ pressed }) => [styles.scheduleHead, pressed && { backgroundColor: colors.inset }]}
                >
                  <View style={[styles.tile, { backgroundColor: on ? colors.accent : colors.inset }]}>
                    <GraduationCap size={18} color={on ? '#FFFFFF' : colors.body} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={[styles.title, { color: colors.ink }]}>{classOf(s)}</Text>
                    <Text style={[styles.sub, { color: colors.body }]}>{[termOf(s), s.college].filter(Boolean).join(', ')}</Text>
                    <View style={styles.dateLineRow}>
                      <CalendarRange size={12} color={colors.muted} />
                      <Text style={[styles.hintLeft, { color: colors.muted }]}>{dates || 'No dates set, yours stay'}</Text>
                    </View>
                  </View>
                  <View style={[styles.radio, { borderColor: on ? colors.accent : colors.line }, on && { backgroundColor: colors.accent }]}>
                    {on ? <Check size={12} color="#FFFFFF" /> : null}
                  </View>
                </Pressable>
                {on && details(s)}
              </View>
            );
          })}
        </View>
      )}

      <Modal open={leaveOpen} onClose={() => busy !== 'leave' && setLeaveOpen(false)} title="Leave this schedule?">
        <View style={{ gap: 16 }}>
          <Text style={[styles.leaveText, { color: colors.body }]}>
            You will stop receiving updates from your CR. The subjects and classes already added to your setup will stay, and you can edit them
            yourself. Your semester dates stay as they are.
          </Text>
          <View style={styles.actionRow}>
            <SecondaryButton disabled={busy === 'leave'} onPress={() => setLeaveOpen(false)} style={{ flex: 1 }}>
              Stay
            </SecondaryButton>
            <Button variant="danger" loading={busy === 'leave'} onPress={doLeave} style={[styles.primaryBtn, { flex: 1 }]}>
              Leave
            </Button>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  card: { padding: 14, borderRadius: 18, gap: 12 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12.5, lineHeight: 18, marginTop: 1 },
  intro: { fontSize: 13, lineHeight: 19, paddingHorizontal: 2 },
  scheduleCard: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  scheduleHead: { padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  dateLineRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  details: { borderTopWidth: StyleSheet.hairlineWidth, padding: 14, gap: 12 },
  changes: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  changesHead: { minHeight: 52, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  changesBody: { paddingHorizontal: 12, paddingBottom: 6, gap: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  panel: { borderRadius: 14, padding: 12, gap: 4 },
  panelTitle: { fontSize: 13.5, fontWeight: '700' },
  dateOld: { fontSize: 13, textDecorationLine: 'line-through' },
  dateNewRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dateNew: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  hint: { fontSize: 12.5, textAlign: 'center' },
  hintLeft: { fontSize: 12, flexShrink: 1 },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  linkText: { fontSize: 13, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 10 },
  leaveText: { fontSize: 14, lineHeight: 20 },
  primaryBtn: { height: 48, borderRadius: 14 },
  secondaryBtn: {
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryText: { fontSize: 14, fontWeight: '600' },
});

export default OfficialJoin;