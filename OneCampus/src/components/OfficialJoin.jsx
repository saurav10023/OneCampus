import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ArrowRight, CalendarRange, Check, CheckCircle2, Link2, Unlink } from 'lucide-react-native';
import { officialApi, errMsg } from '@/api/endpoints';
import { Alert, Button, Card, Checkbox, EmptyState, Modal, PageSpinner, Summary, Warnings } from './Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const idOf = (s) => s?._id || s?.id;
const titleOf = (s) =>
  [s.branch, s.section && `Section ${s.section}`, s.semesterLabel, s.academicYear].filter(Boolean).join(' - ') ||
  'Official schedule';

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

const STEPS = ['Select schedule', 'Preview changes', 'Confirm and join'];

const StepIndicator = ({ current }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {STEPS.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                backgroundColor: done || active ? colors.accent : colors.track,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {done ? (
                <Check size={13} color="#FFFFFF" />
              ) : (
                <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : colors.muted }}>{i + 1}</Text>
              )}
            </View>
            <Text style={{ fontSize: 13, fontWeight: active ? '600' : '400', color: active ? colors.ink : colors.muted }}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

const SectionLabel = ({ children, hint }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ marginBottom: 8 }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>{children}</Text>
      {hint ? <Text style={{ fontSize: 13, color: colors.muted, marginTop: 2 }}>{hint}</Text> : null}
    </View>
  );
};

const DatesPanel = ({ change, schedule }) => {
  const { colors } = useThemeTokens();
  const scheduleHasDates = Boolean(schedule?.semesterStart || schedule?.semesterEnd);

  if (!change) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 14, backgroundColor: colors.inset, padding: 14 }}>
        <CalendarRange size={20} color={colors.muted} style={{ marginTop: 2 }} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Semester dates stay the same</Text>
          <Text style={{ fontSize: 13, color: colors.muted, marginTop: 2 }}>
            {scheduleHasDates ? 'Your dates already match the official schedule.' : 'The official schedule has no dates set, so yours are kept.'}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ borderRadius: 14, backgroundColor: colors.brandBg, borderWidth: 1, borderColor: colors.brandLine, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <CalendarRange size={18} color={colors.accentSoft} />
        <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Your semester dates will change</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <View style={{ borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 10, paddingVertical: 6 }}>
          <Text style={{ fontSize: 13, color: colors.muted, textDecorationLine: 'line-through' }}>
            {rangeText(change.from?.startDate, change.from?.endDate)}
          </Text>
        </View>
        <ArrowRight size={16} color={colors.accentSoft} />
        <View style={{ borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.brandLine, paddingHorizontal: 10, paddingVertical: 6 }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink }}>
            {rangeText(change.to?.startDate, change.to?.endDate)}
          </Text>
        </View>
      </View>
      <Text style={{ fontSize: 12.5, color: colors.muted }}>
        This follows the official schedule and happens only now, when you join. Your own classes are adjusted to fit.
      </Text>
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

  const load = useCallback(async () => {
    setError('');
    const [st, list] = await Promise.allSettled([officialApi.status(setupId), officialApi.listJoinable(setupId)]);
    setStatus(st.status === 'fulfilled' ? st.value : null);
    if (list.status === 'fulfilled') setSchedules(list.value);
    else setError(errMsg(list.reason, "We couldn't load the official schedules. Please refresh and try again."));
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

  const choose = (s) => {
    setSelected(s);
    setGroups([]);
    setPreview(null);
    setConfirmed(false);
    setResult(null);
    setError('');
  };

  const toggleGroup = (key) => {
    setPreview(null);
    setConfirmed(false);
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
      setPreview(null);
      setConfirmed(false);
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
      setPreview(null);
      setConfirmed(false);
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

  const step = !selected ? 0 : !preview ? 1 : 2;
  const joinHint = !preview
    ? 'Tap Preview first to see what will change.'
    : !confirmed
      ? 'Tick the box above to enable Join.'
      : '';

  return (
    <View style={{ gap: 16 }}>
      <Alert type="error">{error}</Alert>
      {readOnly && <Alert type="info">You are in view-only mode, so joining or leaving a schedule is turned off.</Alert>}

      {result && (
        <Card style={{ padding: 16, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.okBg, alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle2 size={20} color={colors.okIcon} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: colors.ink }}>You have joined the official schedule</Text>
              <Text style={{ fontSize: 13, color: colors.muted }}>These subjects and classes were added to your setup.</Text>
            </View>
          </View>

          {joinedSetup?.startDate && joinedSetup?.endDate && (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 12, backgroundColor: colors.inset, padding: 14 }}>
              <CalendarRange size={18} color={colors.accentSoft} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>
                  {joinedSummary?.datesChanged ? 'Semester dates updated' : 'Semester dates'}
                </Text>
                <Text style={{ fontSize: 13.5, color: colors.body, marginTop: 2 }}>
                  {rangeText(joinedSetup.startDate, joinedSetup.endDate)}
                </Text>
                {joinedSummary?.classesLeftOut > 0 && (
                  <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 4 }}>
                    {joinedSummary.classesLeftOut} of your classes fall outside these dates and no longer count. Their marks are kept.
                  </Text>
                )}
              </View>
            </View>
          )}

          <Warnings data={result} />
          <Summary data={result} />
          {onJoined && <Button onPress={() => onJoined(result)}>Continue</Button>}
        </Card>
      )}

      {linked && (
        <Card style={{ padding: 16, gap: 14 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 200 }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.okBg, alignItems: 'center', justifyContent: 'center' }}>
                <Link2 size={20} color={colors.okIcon} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: colors.ink }}>You are on an official schedule</Text>
                <Text style={{ fontSize: 13, color: colors.muted }}>Changes made by your CR will appear in your setup automatically.</Text>
              </View>
            </View>
            {!readOnly && (
              <Button variant="glass" size="sm" onPress={() => setLeaveOpen(true)}>
                <Unlink size={15} color={colors.ink} />
                Leave schedule
              </Button>
            )}
          </View>
          <Summary data={status} />
        </Card>
      )}

      {!linked && schedules.length === 0 && !error && (
        <EmptyState
          title="No official schedule available yet"
          text="Your class representative (CR) hasn't published a schedule for your college, branch and section. Until then, you can add your subjects and classes yourself."
        />
      )}

      {!linked && schedules.length > 0 && (
        <View style={{ gap: 14 }}>
          <View style={{ gap: 12 }}>
            <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>
              Your CR has published a schedule for your class. Join it to get all your subjects and classes added at once, and your semester dates set to
              the official ones. Later updates from your CR sync into your setup automatically.
            </Text>
            <StepIndicator current={step} />
          </View>

          <View style={{ gap: 10 }}>
            {schedules.map((s) => {
              const on = idOf(s) === idOf(selected);
              const dates = rangeText(s.semesterStart, s.semesterEnd);
              return (
                <Pressable
                  key={idOf(s)}
                  onPress={() => choose(s)}
                  style={{
                    borderRadius: 16,
                    padding: 16,
                    borderWidth: 1,
                    borderColor: on ? colors.brandLine : colors.line,
                    backgroundColor: on ? colors.brandBg : colors.surface,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 15.5, fontWeight: '600', color: colors.ink }}>{titleOf(s)}</Text>
                      {s.college ? <Text style={{ fontSize: 13, color: colors.muted, marginTop: 2 }}>{s.college}</Text> : null}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                        <CalendarRange size={14} color={colors.muted} />
                        <Text style={{ fontSize: 12.5, color: colors.muted, flex: 1 }}>
                          {dates ? `Semester ${dates}` : 'No semester dates set. Yours stay as they are.'}
                        </Text>
                      </View>
                    </View>
                    {on && (
                      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                        <Check size={14} color="#FFFFFF" />
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>

          {selected && (
            <Card style={{ padding: 16, gap: 16 }}>
              {Array.isArray(selected.groups) && selected.groups.length > 0 && (
                <View>
                  <SectionLabel hint="Select every batch or group you belong to. You can skip this if none apply.">
                    Your lab batch or elective group
                  </SectionLabel>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {selected.groups.map((g, i) => {
                      const on = groups.includes(g.key);
                      return (
                        <Pressable
                          key={g.key || i}
                          onPress={() => toggleGroup(g.key)}
                          style={{
                            minHeight: 40,
                            paddingHorizontal: 16,
                            paddingVertical: 8,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: on ? colors.accent : colors.line,
                            backgroundColor: on ? colors.accent : colors.surface,
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ fontSize: 13, fontWeight: '600', color: on ? '#fff' : colors.body }}>
                            {g.label || g.key}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              {preview && (
                <View style={{ gap: 12 }}>
                  <SectionLabel hint="This is what joining will change in your setup.">Preview</SectionLabel>
                  <DatesPanel change={dateChange} schedule={p?.schedule ?? selected} />
                  <Warnings data={preview} />
                  <Summary data={preview} />
                </View>
              )}

              {preview && (
                <View style={{ borderRadius: 12, backgroundColor: colors.warnBg, borderWidth: 1, borderColor: colors.warnLine, padding: 12 }}>
                  <Checkbox
                    checked={confirmed}
                    onChange={setConfirmed}
                    label={`I understand that joining will cancel and lock the classes this schedule cancels, such as holidays, mass bunks and single-class cancellations${
                      dateChange ? ', and will change my semester dates to the official ones' : ''
                    }.`}
                  />
                </View>
              )}

              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  <Button variant="glass" loading={busy === 'preview'} onPress={doPreview} disabled={readOnly || busy === 'join'} style={{ flex: 1 }}>
                    {preview ? 'Refresh preview' : 'Preview'}
                  </Button>
                  <Button loading={busy === 'join'} onPress={doJoin} disabled={readOnly || !preview || !confirmed} style={{ flex: 1 }}>
                    Join this schedule
                  </Button>
                </View>
                {joinHint ? <Text style={{ fontSize: 12.5, color: colors.muted }}>{joinHint}</Text> : null}
              </View>
            </Card>
          )}
        </View>
      )}

      <Modal open={leaveOpen} onClose={() => busy !== 'leave' && setLeaveOpen(false)} title="Leave this schedule?">
        <View style={{ gap: 16 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, color: colors.body }}>
            You will stop receiving updates from your CR. The subjects and classes already added to your setup will stay, and you can edit them yourself.
            Your semester dates stay as they are.
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button variant="glass" disabled={busy === 'leave'} onPress={() => setLeaveOpen(false)} style={{ flex: 1 }}>
              Stay on schedule
            </Button>
            <Button variant="danger" loading={busy === 'leave'} onPress={doLeave} style={{ flex: 1 }}>
              Leave schedule
            </Button>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default OfficialJoin;
