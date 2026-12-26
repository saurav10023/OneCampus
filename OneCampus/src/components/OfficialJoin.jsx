import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ArrowRight, Check, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, GraduationCap, Link2, Pencil, RefreshCw, RotateCcw, SlidersHorizontal, Unlink } from 'lucide-react-native';
import { officialApi, extraApi, errMsg } from '@/api/endpoints';
import { useNetworkOffline } from '@/lib/offlineQueue';
import { partitionScheduleGroups, toggleGroupSelection } from '@/lib/groups';
import { Alert, Badge, Checkbox, EmptyState, Field, Modal, PageSpinner, Summary, Warnings, fmtDate } from './Ui';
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
  const mark = dark ? SOLID : colors.accent;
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
        selected && { backgroundColor: rgba(mark, 0.12, colors.brandBg), borderColor: mark, borderTopColor: mark },
        disabled && styles.off,
      ]}
    >
      <View
        style={[
          styles.indicator,
          { borderRadius: exclusive ? 999 : 7, borderColor: selected ? mark : colors.muted },
          selected && { backgroundColor: mark },
        ]}
      >
        {selected ? <Check size={13} color={dark ? ON_SOLID : '#FFFFFF'} /> : null}
      </View>
      <View style={styles.chipBody}>
        <Text style={[styles.chipTitle, { color: colors.ink }]}>{titleText}</Text>
        {detail ? <Text style={[styles.chipSub, { color: colors.muted }]}>{detail}</Text> : null}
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

const sameSelection = (a = [], b = []) => {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
};

const GroupSectionsPicker = ({ availableGroups, selectedKeys, disabled, wideGroups, onToggle, title, subtitle }) => {
  const { colors, dark } = useThemeTokens();
  const groupSections = partitionScheduleGroups(availableGroups);
  if (!groupSections.length) return null;
  const ink = { color: colors.ink };
  const muted = { color: colors.muted };

  return (
    <View style={styles.groupSections}>
      <View style={styles.sectionHeaderTop}>
        <View style={styles.flex}>
          <GroupLabel>{title}</GroupLabel>
          <Text style={[styles.meta, muted]}>{subtitle}</Text>
        </View>
        {selectedKeys.length > 0 && (
          <View style={[styles.countPill, { backgroundColor: dark ? SOLID : colors.accent }]}>
            <Text style={[styles.badgeText, { color: dark ? ON_SOLID : '#FFFFFF' }]}>{selectedKeys.length} selected</Text>
          </View>
        )}
      </View>

      {groupSections.map((sec) => {
        const chosenCount = sec.items.filter((it) => selectedKeys.includes(it.key)).length;
        const useTwoCols = wideGroups && sec.items.length > 1;
        return (
          <View key={sec.id} style={styles.groupSection}>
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
                  selected={selectedKeys.includes(item.key)}
                  disabled={disabled}
                  onPress={() => onToggle(item.key, groupSections)}
                />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const MatchSubjectsPanel = ({ setupId, subjects, readOnly, onDone }) => {
  const { colors, dark } = useThemeTokens();
  const [drafts, setDrafts] = useState(() =>
    Object.fromEntries(
      subjects.map((s) => [
        s.id,
        {
          attended: s.held > 0 ? String(s.attended) : '',
          held: s.held > 0 ? String(s.held) : '',
          saving: false,
          saved: null,
          error: '',
        },
      ])
    )
  );

  const setField = (id, key, val) =>
    setDrafts((cur) => ({
      ...cur,
      [id]: { ...cur[id], [key]: val.replace(/[^\d]/g, ''), error: '', saved: null },
    }));

  const saveOne = async (sub) => {
    const d = drafts[sub.id] || {};
    if (d.attended === '' || d.held === '') {
      setDrafts((cur) => ({ ...cur, [sub.id]: { ...cur[sub.id], error: 'Enter both attended and held classes.' } }));
      return;
    }
    const collegeAttended = Number.parseInt(d.attended, 10);
    const collegeHeld = Number.parseInt(d.held, 10);
    if (!Number.isFinite(collegeAttended) || !Number.isFinite(collegeHeld) || collegeHeld < 0 || collegeAttended < 0) {
      setDrafts((cur) => ({ ...cur, [sub.id]: { ...cur[sub.id], error: 'Enter valid non-negative numbers.' } }));
      return;
    }
    if (collegeAttended > collegeHeld) {
      setDrafts((cur) => ({ ...cur, [sub.id]: { ...cur[sub.id], error: 'Attended cannot exceed held.' } }));
      return;
    }

    setDrafts((cur) => ({ ...cur, [sub.id]: { ...cur[sub.id], saving: true, error: '' } }));
    try {
      const res = await extraApi.matchCollege(setupId, sub.id, {
        collegeAttended,
        collegeHeld,
        note: 'Adjusted after changing groups',
      });
      setDrafts((cur) => ({
        ...cur,
        [sub.id]: {
          ...cur[sub.id],
          saving: false,
          saved: res?.college || { attended: collegeAttended, held: collegeHeld },
        },
      }));
    } catch (e) {
      setDrafts((cur) => ({
        ...cur,
        [sub.id]: { ...cur[sub.id], saving: false, error: errMsg(e, 'Could not match attendance.') },
      }));
    }
  };

  const anySaved = Object.values(drafts).some((d) => Boolean(d.saved));

  return (
    <View style={styles.groupSection}>
      <Text style={[styles.title, { color: colors.ink }]}>Match attendance till now (optional)</Text>
      <Text style={[styles.meta, { color: colors.muted }]}>
        Enter how many classes were held so far and how many you attended for each updated subject to keep your percentage accurate.
      </Text>

      {subjects.map((sub) => {
        const d = drafts[sub.id] || { attended: '', held: '', saving: false, saved: null, error: '' };
        return (
          <View key={sub.id} style={[styles.box, surface(colors, dark), { gap: 8 }]}>
            <View style={styles.sectionHead}>
              <View style={styles.flex}>
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>{sub.name}</Text>
                {sub.held > 0 ? (
                  <Text style={[styles.sectionHint, { color: colors.muted }]}>
                    Current app total: {sub.attended}/{sub.held}
                  </Text>
                ) : null}
              </View>
              {d.saved ? (
                <View style={[styles.sectionBadge, { backgroundColor: rgba(colors.okSolid, 0.14), borderColor: colors.okSolid }]}>
                  <Text style={[styles.badgeText, { color: colors.okFg }]}>
                    Matched {d.saved.attended}/{d.saved.held}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.matchInputs}>
              <Field
                label="Attended"
                keyboardType="number-pad"
                placeholder="0"
                value={d.attended}
                disabled={readOnly || d.saving}
                onChangeText={(v) => setField(sub.id, 'attended', v)}
                containerStyle={styles.flex}
              />
              <Field
                label="Held"
                keyboardType="number-pad"
                placeholder="0"
                value={d.held}
                disabled={readOnly || d.saving}
                onChangeText={(v) => setField(sub.id, 'held', v)}
                containerStyle={styles.flex}
              />
            </View>
            {d.error ? <Text style={[styles.sectionHint, { color: colors.badFg }]}>{d.error}</Text> : null}
            <Btn
              label={d.saved ? 'Update match' : 'Save match'}
              loading={d.saving}
              disabled={readOnly}
              onPress={() => saveOne(sub)}
            />
          </View>
        );
      })}

      <Btn label={anySaved ? 'Done' : 'Skip for now'} onPress={onDone} />
    </View>
  );
};

const OfficialJoin = ({ setupId, readOnly: readOnlyProp, onJoined, autoContinue = false, autoOpenChangeGroups = false, onAutoOpenHandled }) => {
  const netOffline = useNetworkOffline();
  const readOnly = Boolean(readOnlyProp || netOffline);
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
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeGroups, setChangeGroups] = useState([]);
  const [changePreview, setChangePreview] = useState(null);
  const [changeConfirmed, setChangeConfirmed] = useState(false);
  const [changeResult, setChangeResult] = useState(null);
  const didAutoOpenRef = useRef(false);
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

  useEffect(() => {
    if (!autoOpenChangeGroups) {
      didAutoOpenRef.current = false;
      return;
    }
    const avail = status?.schedule?.groups;
    if (didAutoOpenRef.current || loading || readOnly || !linked || !Array.isArray(avail) || !avail.length) {
      return;
    }
    didAutoOpenRef.current = true;
    setChangeGroups(Array.isArray(status?.groups) ? [...status.groups] : []);
    setChangePreview(null);
    setChangeConfirmed(false);
    setChangeResult(null);
    setChangeOpen(true);
    onAutoOpenHandled?.();
  }, [autoOpenChangeGroups, loading, readOnly, linked, status, onAutoOpenHandled]);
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
      setChangeOpen(false);
      setChangeResult(null);
      await load();
    } catch (e) {
      setError(errMsg(e, "We couldn't remove you from this schedule. Please try again."));
    } finally {
      setLeaveOpen(false);
      setBusy('');
    }
  };

  const openChangeGroups = () => {
    setError('');
    setResult(null);
    setChangeGroups(Array.isArray(status?.groups) ? [...status.groups] : []);
    setChangePreview(null);
    setChangeConfirmed(false);
    setChangeResult(null);
    setChangeOpen(true);
  };

  const toggleChangeGroup = (key, sections = []) => {
    setChangePreview(null);
    setChangeConfirmed(false);
    setChangeGroups((cur) => toggleGroupSelection(cur, key, sections));
  };

  const doPreviewChange = async () => {
    setBusy('change-preview');
    setError('');
    setChangeConfirmed(false);
    try {
      setChangePreview(await officialApi.previewChangeGroups(setupId, { groups: changeGroups }));
    } catch (e) {
      setError(errMsg(e, "We couldn't preview your group changes. Please try again."));
    } finally {
      setBusy('');
    }
  };

  const doApplyChange = async () => {
    if (!changePreview || !changeConfirmed) return;
    setBusy('change-apply');
    setError('');
    try {
      const data = await officialApi.changeGroups(setupId, { groups: changeGroups, confirm: true });
      setChangeOpen(false);
      setChangePreview(null);
      setChangeConfirmed(false);
      setChangeResult(data);
      await load();
    } catch (e) {
      setError(errMsg(e, "We couldn't update your batches & electives. Please try again."));
    } finally {
      setBusy('');
    }
  };

  const finishChangeResult = async () => {
    setChangeResult(null);
    await load();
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
      <GroupSectionsPicker
        availableGroups={s.groups}
        selectedKeys={groups}
        disabled={Boolean(busy)}
        wideGroups={wideGroups}
        onToggle={toggleGroup}
        title="Your batches & electives"
        subtitle="Choose the batch and electives you attend — only those classes will be added."
      />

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
      {netOffline ? (
        <Alert type="info">You are offline. Connecting to or updating an official CR schedule requires an internet connection.</Alert>
      ) : readOnlyProp ? (
        <Alert type="info">You are in view-only mode, so joining or leaving a schedule is turned off.</Alert>
      ) : null}

      {(result || linked) && (() => {
        const sched = status?.schedule || {};
        const availableScheduleGroups = sched.groups || [];
        const currentGroupKeys = Array.isArray(status?.groups) ? status.groups : [];
        const partitioned = partitionScheduleGroups(availableScheduleGroups);
        const flatItems = partitioned.flatMap((sec) => sec.items.map((it) => ({ ...it, sectionTitle: sec.title })));
        const itemByKey = new Map(flatItems.map((it) => [it.key, it]));
        const activeItems = flatItems.filter((it) => currentGroupKeys.includes(it.key));
        const hasGroupDiff = !sameSelection(changeGroups, currentGroupKeys);
        const addedItems = changeGroups
          .filter((k) => !currentGroupKeys.includes(k))
          .map((k) => itemByKey.get(k)?.primary || k);
        const removedItems = currentGroupKeys
          .filter((k) => !changeGroups.includes(k))
          .map((k) => itemByKey.get(k)?.primary || k);
        const cp = changePreview?.preview ?? changePreview;
        const lastRev = status?.lastSyncedContentRevision ?? 0;
        const latestRev = status?.latestRevision ?? sched.contentRevision ?? null;
        const inSync = latestRev == null || lastRev >= latestRev;
        const isLive = status?.officialStatus === 'joined';

        return (
          <View style={[styles.card, styles.pad, surface(colors, dark)]}>
            <Head
              icon={result ? CheckCircle2 : Link2}
              color={colors.okSolid}
              title={
                result
                  ? 'You joined the official schedule'
                  : sched.branch || sched.semesterLabel
                    ? [classOf(sched), termOf(sched)].filter(Boolean).join(' · ')
                    : 'Official schedule'
              }
              text={
                result
                  ? 'Its subjects and classes were added to your setup.'
                  : `${sched.college ? `${sched.college} · ` : ''}Changes made by your CR appear in your setup automatically.`
              }
            />
            {linked && !result ? (
              <View style={styles.wrap}>
                <Badge tone={isLive ? 'green' : 'amber'}>{isLive ? 'Connected' : 'Paused'}</Badge>
                {latestRev != null ? (
                  <Badge tone={inSync ? 'green' : 'amber'}>
                    {inSync ? 'Synced' : `Rev ${lastRev}/${latestRev}`}
                  </Badge>
                ) : null}
              </View>
            ) : null}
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
            {result ? <Summary data={result} /> : null}

            {linked && !readOnly && !changeOpen && !changeResult && availableScheduleGroups.length > 0 && (
              <Pressable
                onPress={openChangeGroups}
                disabled={Boolean(busy)}
                accessibilityRole="button"
                accessibilityLabel="Change groups"
                accessibilityState={{ disabled: Boolean(busy) }}
                style={({ pressed }) => [styles.groupsCta, { backgroundColor: colors.accent }, pressed && styles.pressed, busy && styles.off]}
              >
                <View style={styles.ctaIcon}>
                  <SlidersHorizontal size={20} color="#FFFFFF" />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.ctaTitle}>Change groups</Text>
                  <Text style={styles.ctaSub}>Batches &amp; electives</Text>
                </View>
                <ChevronRight size={20} color="#FFFFFF" />
              </Pressable>
            )}

            {linked && availableScheduleGroups.length > 0 && !changeOpen && !changeResult && (
              <View style={[styles.box, styles.selectedBox, surface(colors, dark)]}>
                <Text style={[styles.sectionTitle, ink]}>Selected batches &amp; electives</Text>
                {activeItems.length > 0 ? (
                  <View style={styles.activeTagWrap}>
                    {activeItems.map((it) => (
                      <View key={it.key} style={[styles.activeTag, surface(colors, dark)]}>
                        <Text style={[styles.sectionHint, styles.shrink, ink, { fontWeight: '700' }]}>
                          {it.primary}{it.detail ? ` · ${it.detail}` : ''}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={[styles.sectionHint, muted]}>No lab batch or elective selected yet.</Text>
                )}
                {!readOnly ? (
                  <Pressable
                    onPress={openChangeGroups}
                    disabled={Boolean(busy)}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: Boolean(busy) }}
                    style={({ pressed }) => [styles.editButton, surface(colors, dark, pressed), busy && styles.off]}
                  >
                    <Pencil size={14} color={colors.accentSoft} />
                    <Text style={[styles.sectionTitle, { color: colors.accentSoft }]}>Edit selection</Text>
                  </Pressable>
                ) : null}
              </View>
            )}

            {linked && changeOpen && (
              <View style={[styles.details, { padding: 0, paddingTop: 10, borderTopColor: dark ? LINE : colors.line }]}>
                <GroupSectionsPicker
                  availableGroups={availableScheduleGroups}
                  selectedKeys={changeGroups}
                  disabled={Boolean(busy)}
                  wideGroups={wideGroups}
                  onToggle={toggleChangeGroup}
                  title="Update your batches & electives"
                  subtitle="Dropped classes and their recorded attendance will be removed; new classes will be added."
                />

                <View>
                  {!hasGroupDiff ? (
                    <Text style={[styles.sectionHint, styles.center, muted]}>
                      Tap a different batch or elective above to preview changes.
                    </Text>
                  ) : (
                    <View style={styles.changes}>
                      <View style={[styles.wrap, { gap: 6 }]}>
                        {addedItems.map((name) => (
                          <Badge key={`add-${name}`} tone="green">{`+ ${name}`}</Badge>
                        ))}
                        {removedItems.map((name) => (
                          <Badge key={`rem-${name}`} tone="amber">{`− ${name}`}</Badge>
                        ))}
                      </View>
                      <Btn
                        icon={RotateCcw}
                        label="Reset"
                        style={styles.selfStart}
                        disabled={Boolean(busy)}
                        onPress={() => {
                          setChangeGroups([...currentGroupKeys]);
                          setChangePreview(null);
                          setChangeConfirmed(false);
                        }}
                      />
                    </View>
                  )}
                </View>

                {cp && (
                  <View style={[styles.box, surface(colors, dark), { gap: 8 }]}>
                    <Text style={[styles.sectionTitle, ink]}>Preview of changes</Text>
                    <View style={styles.diffGrid}>
                      <View style={[styles.diffCard, wideGroups && styles.diffCardWide, surface(colors, dark)]}>
                        <Text style={[styles.sectionHint, muted]}>Classes added</Text>
                        <Text style={[styles.sectionTitle, ink]}>
                          +{cp.classes?.added ?? 0} ({cp.classes?.newClassesToCreate ?? 0} sessions)
                        </Text>
                      </View>
                      <View style={[styles.diffCard, wideGroups && styles.diffCardWide, surface(colors, dark)]}>
                        <Text style={[styles.sectionHint, muted]}>Classes removed</Text>
                        <Text style={[styles.sectionTitle, ink]}>
                          -{cp.classes?.removedRules ?? 0} ({cp.classes?.removedClasses ?? 0} sessions)
                        </Text>
                      </View>
                      <View style={[styles.diffCard, wideGroups && styles.diffCardWide, surface(colors, dark)]}>
                        <Text style={[styles.sectionHint, muted]}>Subjects added</Text>
                        <Text style={[styles.sectionTitle, ink]}>+{cp.subjects?.added?.length ?? 0}</Text>
                      </View>
                      <View style={[styles.diffCard, wideGroups && styles.diffCardWide, surface(colors, dark)]}>
                        <Text style={[styles.sectionHint, muted]}>Subjects removed</Text>
                        <Text style={[styles.sectionTitle, ink]}>-{cp.subjects?.removed?.length ?? 0}</Text>
                      </View>
                    </View>
                    <Warnings data={changePreview} />
                    <Checkbox
                      checked={changeConfirmed}
                      onChange={setChangeConfirmed}
                      label="I understand switching removes dropped classes, unused old subjects, and their recorded attendance, and adds the new classes."
                    />
                  </View>
                )}

                <View style={styles.actionRow}>
                  <Btn
                    label="Cancel"
                    disabled={Boolean(busy)}
                    onPress={() => {
                      setChangeOpen(false);
                      setChangePreview(null);
                      setChangeConfirmed(false);
                    }}
                    style={styles.actionFlex}
                  />
                  {!cp ? (
                    <Btn
                      solid
                      label={hasGroupDiff ? 'Preview changes' : 'Pick a change'}
                      loading={busy === 'change-preview'}
                      disabled={readOnly || !hasGroupDiff || Boolean(busy)}
                      onPress={doPreviewChange}
                      style={styles.actionMain}
                    />
                  ) : (
                    <Btn
                      solid
                      label={changeConfirmed ? 'Apply changes' : 'Tick box first'}
                      loading={busy === 'change-apply'}
                      disabled={readOnly || !changeConfirmed || Boolean(busy)}
                      onPress={doApplyChange}
                      style={styles.actionMain}
                    />
                  )}
                </View>
              </View>
            )}

            {changeResult && (
              <View style={[styles.details, { padding: 0, paddingTop: 10, borderTopColor: dark ? LINE : colors.line }]}>
                <Head
                  icon={CheckCircle2}
                  color={colors.okSolid}
                  title="Batches & electives updated"
                  text={`Added ${changeResult.summary?.classesAdded ?? 0} class(es), removed ${changeResult.summary?.classesRemoved ?? 0} session(s)${changeResult.summary?.subjectsRemoved ? `, removed ${changeResult.summary.subjectsRemoved} old subject(s)` : ''}.`}
                />
                {Array.isArray(changeResult.matchSubjects) && changeResult.matchSubjects.length > 0 ? (
                  <MatchSubjectsPanel
                    key={(changeResult.setup?.officialGroups || []).join(',') || 'match'}
                    setupId={setupId}
                    subjects={changeResult.matchSubjects}
                    readOnly={readOnly}
                    onDone={finishChangeResult}
                  />
                ) : (
                  <Btn label="Done" onPress={finishChangeResult} />
                )}
              </View>
            )}

            {linked && !result && !changeOpen && !changeResult ? (
              <View style={styles.diffGrid}>
                <View style={[styles.diffCard, surface(colors, dark)]}>
                  <Text style={[styles.sectionHint, muted]}>Joined on</Text>
                  <Text numberOfLines={2} style={[styles.sectionTitle, ink]}>
                    {status?.joinedAt ? fmtDate(status.joinedAt) : 'Connected'}
                  </Text>
                </View>
                <View style={[styles.diffCard, surface(colors, dark)]}>
                  <Text style={[styles.sectionHint, muted]}>Schedule sync</Text>
                  <Text numberOfLines={2} style={[styles.sectionTitle, ink]}>
                    {latestRev != null ? `Revision ${lastRev} of ${latestRev}` : `Revision ${lastRev}`}
                  </Text>
                </View>
                <View style={[styles.diffCard, surface(colors, dark), { width: '100%' }]}>
                  <Text style={[styles.sectionHint, muted]}>Official semester dates</Text>
                  <Text numberOfLines={2} style={[styles.sectionTitle, ink]}>
                    {rangeText(sched.semesterStart, sched.semesterEnd) || 'Uses your setup dates'}
                  </Text>
                </View>
              </View>
            ) : null}
            {result && onJoined && <Primary label="Continue" onPress={() => onJoined(result)} />}
            {linked && !readOnly && !changeOpen && !changeResult && (
              <View style={styles.actionRow}>
                <Btn icon={Unlink} label="Leave schedule" onPress={() => setLeaveOpen(true)} disabled={Boolean(busy)} style={styles.actionFlex} />
              </View>
            )}
          </View>
        );
      })()}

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
  root: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  actionFlex: { flex: 1, minWidth: 110 },
  groupsCta: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  ctaIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  ctaTitle: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  ctaSub: { fontSize: 12.5, lineHeight: 18, color: 'rgba(255,255,255,0.85)' },
  pressed: { opacity: 0.85 },
  editButton: { minHeight: 44, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  shrink: { flexShrink: 1 },
  changes: { gap: 8 },
  selfStart: { alignSelf: 'flex-start' },
  selectedBox: { gap: 10 },
  actionMain: { flexGrow: 2, flexBasis: 0, minWidth: 130 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  card: { borderRadius: 20, overflow: 'hidden' },
  pad: { padding: 14, gap: 12 },
  box: { borderRadius: 16, padding: 12, gap: 6 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  meta: { fontSize: 13, lineHeight: 19 },
  center: { textAlign: 'center' },
  strike: { textDecorationLine: 'line-through' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  details: { borderTopWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  groupSections: { gap: 18 },
  sectionHeaderTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  countPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  groupSection: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  sectionHint: { fontSize: 12, lineHeight: 17 },
  sectionBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  chip: { width: '100%', maxWidth: '100%', minHeight: 52, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  chipHalf: { width: '48.8%', flexGrow: 1 },
  chipBody: { flex: 1, minWidth: 0 },
  chipTitle: { fontSize: 13.5, fontWeight: '700', lineHeight: 18 },
  chipSub: { fontSize: 11.5, lineHeight: 16, marginTop: 1 },
  indicator: { width: 22, height: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  activeTagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  activeTag: { maxWidth: '100%', flexShrink: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
  diffGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  diffCard: { width: '48%', flexGrow: 1, minWidth: 120, borderRadius: 14, padding: 10, gap: 2 },
  diffCardWide: { width: '23%' },
  matchInputs: { flexDirection: 'row', gap: 8 },
  primary: { minHeight: 48, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.45 },
});

export default OfficialJoin;