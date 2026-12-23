import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ArrowRight, Check, CheckCircle2, ChevronDown, ChevronUp, GraduationCap, Link2, RefreshCw, Unlink } from 'lucide-react-native';
import { officialApi, errMsg } from '@/api/endpoints';
import { partitionScheduleGroups, toggleGroupSelection } from '@/lib/groups';
import { Alert, Checkbox, EmptyState, Modal, PageSpinner, Summary, Warnings } from './Ui';
import { GroupLabel } from './FormKit';
import { Btn, rgba, surface, tint } from './LiquidKit';
import { useThemeTokens } from '@/styles/darkTheme';

const LINE = 'rgba(255,255,255,0.10)';
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';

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

const Chip = ({ label, primary, detail, exclusive, selected, disabled, halfWidth, onPress }) => {
  const { colors, dark } = useThemeTokens();
  const solid = dark ? SOLID : colors.accent;
  const fg = !selected ? colors.ink : dark ? ON_SOLID : '#FFFFFF';
  const subFg = !selected ? colors.muted : dark ? 'rgba(17,17,19,0.72)' : 'rgba(255,255,255,0.82)';
  const checkColor = dark ? ON_SOLID : '#FFFFFF';
  const titleText = primary || label;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={exclusive ? 'radio' : 'checkbox'}
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={detail ? `${titleText}, ${detail}` : titleText}
      style={({ pressed }) => [
        styles.chip,
        halfWidth && styles.chipHalf,
        surface(colors, dark, pressed),
        selected && { backgroundColor: solid, borderColor: solid, borderTopColor: solid },
        disabled && styles.off,
      ]}
    >
      <View style={styles.chipBody}>
        <Text style={[styles.chipTitle, { color: fg }]}>{titleText}</Text>
        {detail ? <Text style={[styles.chipSub, { color: subFg }]}>{detail}</Text> : null}
      </View>
      <View
        style={[
          styles.indicator,
          { borderRadius: exclusive ? 999 : 6, borderColor: selected ? (dark ? 'rgba(17,17,19,0.35)' : 'rgba(255,255,255,0.55)') : colors.muted },
          selected && { backgroundColor: dark ? 'rgba(17,17,19,0.14)' : 'rgba(255,255,255,0.2)' },
        ]}
      >
        {selected ? <Check size={11} color={selected && dark ? ON_SOLID : checkColor} /> : null}
      </View>
    </Pressable>
  );
};

const Primary = ({ label, loading, disabled, onPress }) => {
  const { colors, dark } = useThemeTokens();
  const fg = dark ? ON_SOLID : '#FFFFFF';
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }}
      style={({ pressed }) => [styles.primary, { backgroundColor: dark ? SOLID : colors.accent },
        pressed && { opacity: 0.85 }, disabled && !loading && styles.off]}>
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.title, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
};

const IconTile = ({ icon: Icon, color }) => {
  const { colors, dark } = useThemeTokens();
  const bg = color ? rgba(color, dark ? 0.2 : 0.14, colors.inset) : dark ? colors.inset || '#0C1018' : rgba(colors.accent, 0.14, colors.inset);
  return (
    <View style={[styles.icon, { backgroundColor: bg, borderWidth: dark && !color ? 1 : 0, borderColor: dark ? 'rgba(255,255,255,0.08)' : 'transparent' }]}>
      <Icon size={16} color={color || (dark ? colors.accentSoft : colors.accent)} />
    </View>
  );
};

const Head = ({ icon, color, title, text }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={styles.row}>
      <IconTile icon={icon} color={color} />
      <View style={styles.flex}>
        <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
        {text ? <Text style={[styles.meta, { color: colors.muted }]}>{text}</Text> : null}
      </View>
    </View>
  );
};

const DatesPanel = ({ change, schedule }) => {
  const { colors, dark } = useThemeTokens();
  const ink = { color: colors.ink };
  const muted = { color: colors.muted };
  if (!change) {
    return (
      <View style={[styles.box, surface(colors, dark)]}>
        <Text style={[styles.title, ink]}>Semester dates stay the same</Text>
        <Text style={[styles.meta, muted]}>
          {schedule?.semesterStart || schedule?.semesterEnd
            ? 'Your dates already match the official schedule.'
            : 'The official schedule has no dates set, so yours are kept.'}
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.box, dark ? surface(colors, dark) : tint(colors.accent, dark)]}>
      <Text style={[styles.title, ink]}>Your semester dates will change</Text>
      <Text style={[styles.meta, styles.strike, muted]}>{rangeText(change.from?.startDate, change.from?.endDate) || 'No dates set'}</Text>
      <View style={styles.row}>
        <ArrowRight size={13} color={dark ? colors.ink : colors.accent} />
        <Text style={[styles.title, styles.flex, ink]}>{rangeText(change.to?.startDate, change.to?.endDate)}</Text>
      </View>
      <Text style={[styles.meta, muted]}>Applies only when you join. Your own classes are adjusted to fit.</Text>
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
  const { colors, dark } = useThemeTokens();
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
  const { width } = useWindowDimensions();
  const wideGroups = width >= 560;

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

  useEffect(() => { load(); }, [load]);

  const linked = Boolean(
    status &&
      (status.officialStatus === 'joined' || status.linked || status.joined || status.isLinked ||
        status.officialScheduleId || status.scheduleId || status.schedule)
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
  const toggleGroup = (key, sections = []) => {
    resetPreview();
    setGroups((g) => toggleGroupSelection(g, key, sections));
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
      if (autoContinue && onJoined) return onJoined(data);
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
      setSelected(null);
      setGroups([]);
      resetPreview();
      setResult(null);
      await load();
    } catch (e) {
      setError(errMsg(e, "We couldn't remove you from this schedule. Please try again."));
    } finally {
      setLeaveOpen(false);
      setBusy('');
    }
  };

  if (loading) return <PageSpinner compact />;

  const ink = { color: colors.ink };
  const muted = { color: colors.muted };
  const mark = dark ? SOLID : colors.accent;
  const selectedCard = dark
    ? [surface(colors, dark), { borderColor: 'rgba(255,255,255,0.24)', borderTopColor: 'rgba(255,255,255,0.36)' }]
    : tint(colors.accent, dark);

  const details = (s) => (
    <View style={[styles.details, { borderTopColor: dark ? LINE : colors.line }]}>
      {s.groups?.length > 0 && (() => {
        const groupSections = partitionScheduleGroups(s.groups);
        return (
          <View style={styles.groupSections}>
            <View style={styles.sectionHeaderTop}>
              <View style={styles.flex}>
                <GroupLabel>Your batches &amp; electives</GroupLabel>
                <Text style={[styles.meta, muted]}>
                  Choose the batch and electives you attend — only those classes will be added.
                </Text>
              </View>
              {groups.length > 0 && (
                <View style={[styles.countPill, { backgroundColor: dark ? SOLID : colors.accent }]}>
                  <Text style={[styles.badgeText, { color: dark ? ON_SOLID : '#FFFFFF' }]}>
                    {groups.length} selected
                  </Text>
                </View>
              )}
            </View>

            {groupSections.map((sec) => {
              const chosenCount = sec.items.filter((it) => groups.includes(it.key)).length;
              const useTwoCols = wideGroups && sec.items.length > 1;
              return (
                <View
                  key={sec.id}
                  style={[
                    styles.groupSection,
                    tint(colors, dark),
                    { borderColor: dark ? LINE : colors.line },
                  ]}
                >
                  <View style={styles.sectionHead}>
                    <View style={styles.flex}>
                      <Text style={[styles.sectionTitle, ink]}>{sec.title}</Text>
                      <Text style={[styles.sectionHint, muted]}>{sec.hint}</Text>
                    </View>
                    <View
                      style={[
                        styles.sectionBadge,
                        {
                          backgroundColor: chosenCount > 0 ? rgba(dark ? SOLID : colors.accent, 0.14) : 'transparent',
                          borderColor: chosenCount > 0 ? (dark ? SOLID : colors.accent) : (dark ? LINE : colors.line),
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          { color: chosenCount > 0 ? (dark ? SOLID : colors.accent) : colors.muted },
                        ]}
                      >
                        {chosenCount > 0 ? (sec.exclusive ? 'Chosen' : `${chosenCount} chosen`) : sec.badge}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.wrap}>
                    {sec.items.map((item) => (
                      <Chip
                        key={item.key}
                        primary={item.primary}
                        detail={item.detail}
                        exclusive={sec.exclusive}
                        halfWidth={useTwoCols}
                        selected={groups.includes(item.key)}
                        disabled={Boolean(busy)}
                        onPress={() => toggleGroup(item.key, groupSections)}
                      />
                    ))}
                  </View>
                </View>
              );
            })}
          </View>
        );
      })()}

      {preview ? (
        <>
          <Pressable onPress={() => setShowChanges((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showChanges }}
            style={({ pressed }) => [styles.box, styles.row, surface(colors, dark, pressed)]}>
            <View style={styles.flex}>
              <Text style={[styles.title, ink]}>What changes</Text>
              <Text style={[styles.meta, { color: dateChange?.classesLeftOut > 0 ? colors.badFg : colors.muted }]}>
                {dateChange
                  ? `New semester dates${dateChange.classesLeftOut > 0 ? `, ${dateChange.classesLeftOut} of your classes stop counting` : ''}`
                  : 'Semester dates stay the same'}
              </Text>
            </View>
            {showChanges ? <ChevronUp size={15} color={colors.muted} /> : <ChevronDown size={15} color={colors.muted} />}
          </Pressable>
          {showChanges && (
            <>
              <DatesPanel change={dateChange} schedule={p?.schedule ?? s} />
              <Warnings data={preview} />
              <Summary data={preview} />
              <Btn icon={RefreshCw} label="Refresh preview" onPress={doPreview} loading={busy === 'preview'} disabled={readOnly || Boolean(busy)} />
            </>
          )}
          <Checkbox checked={confirmed} onChange={setConfirmed}
            label={`Cancel and lock the schedule's cancelled classes${dateChange ? ' and update my semester dates' : ''}.`} />
          <Primary label="Join schedule" loading={busy === 'join'} onPress={doJoin} disabled={readOnly || !confirmed || Boolean(busy)} />
        </>
      ) : (
        <>
          <Primary label="Preview changes" loading={busy === 'preview'} onPress={doPreview} disabled={readOnly || Boolean(busy)} />
          <Text style={[styles.meta, styles.center, muted]}>Nothing changes until you confirm.</Text>
        </>
      )}
    </View>
  );

  return (
    <View style={styles.root}>
      {error ? <Alert type="error">{error}</Alert> : null}
      {readOnly && <Alert type="info">You are in view-only mode, so joining or leaving a schedule is turned off.</Alert>}

      {(result || linked) && (
        <View style={[styles.card, styles.pad, surface(colors, dark)]}>
          <Head icon={result ? CheckCircle2 : Link2} color={colors.okSolid}
            title={result ? 'You joined the official schedule' : 'You are on an official schedule'}
            text={result ? 'Its subjects and classes were added to your setup.' : 'Changes from your CR appear in your setup automatically.'} />
          {joinedSetup?.startDate && joinedSetup?.endDate && (
            <View style={[styles.box, surface(colors, dark)]}>
              <Text style={[styles.title, ink]}>{joinedSummary?.datesChanged ? 'Semester dates updated' : 'Semester dates'}</Text>
              <Text style={[styles.meta, { color: colors.body }]}>{rangeText(joinedSetup.startDate, joinedSetup.endDate)}</Text>
              {joinedSummary?.classesLeftOut > 0 && (
                <Text style={[styles.meta, muted]}>
                  {joinedSummary.classesLeftOut} of your classes fall outside these dates and no longer count. Their marks are kept.
                </Text>
              )}
            </View>
          )}
          {result ? <Warnings data={result} /> : null}
          <Summary data={result || status} />
          {result && onJoined && <Primary label="Continue" onPress={() => onJoined(result)} />}
          {linked && !readOnly && <Btn icon={Unlink} label="Leave schedule" onPress={() => setLeaveOpen(true)} />}
        </View>
      )}

      {!linked && schedules.length === 0 && !error && (
        <EmptyState title="No official schedule available yet"
          text="Your class representative (CR) hasn't published a schedule for your college, branch and section. Until then, you can add your subjects and classes yourself." />
      )}

      {!linked && schedules.length > 0 && (
        <>
          <Text style={[styles.meta, muted]}>Join to add all subjects, classes and official dates at once. Later updates sync automatically.</Text>
          {schedules.map((s) => {
            const on = idOf(s) === idOf(selected);
            const sub = [termOf(s), s.college].filter(Boolean).join(', ');
            return (
              <View key={idOf(s)} style={[styles.card, on ? selectedCard : surface(colors, dark)]}>
                <Pressable onPress={() => choose(s)} disabled={Boolean(busy)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                  accessibilityLabel={`${classOf(s)}, ${termOf(s)}`}
                  style={({ pressed }) => [styles.row, styles.pad, pressed && !on && { opacity: 0.7 }]}>
                  <IconTile icon={GraduationCap} />
                  <View style={styles.flex}>
                    <Text style={[styles.title, ink]}>{classOf(s)}</Text>
                    {sub ? <Text style={[styles.meta, { color: colors.body }]}>{sub}</Text> : null}
                    <Text style={[styles.meta, muted]}>{rangeText(s.semesterStart, s.semesterEnd) || 'No dates set, yours stay'}</Text>
                  </View>
                  <View style={[styles.radio, { borderColor: on ? mark : colors.muted }, on && { backgroundColor: mark }]}>
                    {on ? <Check size={12} color={dark ? ON_SOLID : '#FFFFFF'} /> : null}
                  </View>
                </Pressable>
                {on && details(s)}
              </View>
            );
          })}
        </>
      )}

      <Modal open={leaveOpen} onClose={() => busy !== 'leave' && setLeaveOpen(false)} title="Leave this schedule?">
        <View style={styles.root}>
          <Text style={[styles.meta, { color: colors.body }]}>
            You will stop receiving updates from your CR. The subjects and classes already added to your setup will stay, and you can edit them
            yourself. Your semester dates stay as they are.
          </Text>
          <View style={styles.actionRow}>
            <Btn label="Stay" disabled={busy === 'leave'} onPress={() => setLeaveOpen(false)} style={styles.actionFlex} />
            <Btn solid color={colors.badSolid} label="Leave" loading={busy === 'leave'} onPress={doLeave} style={styles.actionFlex} />
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  actionFlex: { flex: 1, minWidth: 110 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  card: { borderRadius: 20, overflow: 'hidden' },
  pad: { padding: 14, gap: 10 },
  box: { borderRadius: 16, padding: 11, gap: 4 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  meta: { fontSize: 12.5, lineHeight: 18 },
  center: { textAlign: 'center' },
  strike: { textDecorationLine: 'line-through' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  details: { borderTopWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  groupSections: { gap: 10 },
  sectionHeaderTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  countPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  groupSection: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 11, gap: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
  sectionHint: { fontSize: 11.5, lineHeight: 16 },
  sectionBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  chip: { width: '100%', minHeight: 46, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  chipHalf: { width: '48.8%', flexGrow: 1 },
  chipBody: { flex: 1, minWidth: 0 },
  chipTitle: { fontSize: 13.5, fontWeight: '700', lineHeight: 18 },
  chipSub: { fontSize: 11.5, lineHeight: 16, marginTop: 1 },
  indicator: { width: 18, height: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  primary: { minHeight: 48, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.45 },
});

export default OfficialJoin;