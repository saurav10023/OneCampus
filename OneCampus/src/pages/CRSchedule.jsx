import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  Archive, ArrowLeft, BookOpen, CalendarClock, CalendarRange, ChevronDown, ChevronUp, History, ImagePlus, Lock,
  Pencil, Rocket, Settings, Undo2, Users,
} from 'lucide-react-native';
import { officialSchedulesApi, scheduleRolesApi, errMsg, toDateInput } from '@/api/endpoints';
import { useAuth } from '@/context/AuthContext';
import { fromApiGroups, cleanGroups } from '@/lib/groups';
import { Link, useParams, useSearchParams } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { getCached, hydratePersistedValue, isSameSnapshot, setCached } from '@/lib/appCache';
import { isNetworkOfflineError } from '@/lib/offlineQueue';
import { Alert, Badge, Field, PageSpinner, fmtDate } from '@/components/Ui';
import SyncStatusPill from '@/components/SyncStatusPill';
import { FormModal } from '@/components/FormKit';
import ActionDialog from '@/components/ActionDialog';
import GroupsEditor from '@/components/GroupsEditor';
import SemesterMeter from '@/components/SemesterMeter';
import ImportFromImages from '@/components/ImportFromImages';
import OfficialScheduleEndedPrompt from '@/components/OfficialScheduleEndedPrompt';
import SubjectsPanel from './cr/SubjectsPanel';
import OfficialRules from './cr/OfficialRules';
import ItemsPanel from './cr/ItemsPanel';
import StudentsPanel from './cr/StudentsPanel';
import HistoryPanel from './cr/HistoryPanel';
import { useThemeTokens } from '@/styles/darkTheme';

const WIDE_BREAKPOINT = 600;

/* ───── Liquid Glass ───── */
const rgba = (c, a, fb) => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fb;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: dark ? (pressed ? colors?.hover || '#141A28' : colors?.cardSurface || '#0D1017') : pressed ? colors.inset : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.18)' } : {}),
});
const tint = (c, pressed) => ({
  borderWidth: 1,
  backgroundColor: rgba(c, pressed ? 0.15 : 0.08, '#F1F5F9'),
  borderColor: rgba(c, 0.24, '#CBD5E1'),
});

/* ───── constants ───── */
const TABS = [
  { key: 'subjects', label: 'Subjects', title: 'Subjects', icon: BookOpen, desc: 'Subjects shared across this official schedule.' },
  { key: 'rules', label: 'Weekly', title: 'Weekly classes', icon: CalendarClock, desc: 'Weekly repeating classes and lab slots by batch or group.' },
  { key: 'items', label: 'Calendar', title: 'Calendar', icon: CalendarRange, desc: 'One-off classes, cancellations, holidays, and exam notices.' },
  { key: 'students', label: 'Students', title: 'Students', icon: Users, desc: 'Students synced with this schedule and their batch/group sync status.' },
  { key: 'history', label: 'History', title: 'History', icon: History, desc: 'Recent schedule edits, publish actions, and rollbacks.' },
];
const VALID_TABS = new Set(TABS.map((t) => t.key));
const tone = { published: 'green', draft: 'amber', archived: 'neutral' };
const statusText = { published: 'Live', draft: 'Draft', archived: 'Archived' };
const LIFECYCLE = {
  publish: {
    title: 'Publish this schedule?',
    text: 'Students in this class will be able to find and join it. After that, every change you save syncs to them automatically.',
    confirmLabel: 'Publish', tone: 'primary',
  },
  unpublish: {
    title: 'Move back to draft?', text: "Students won't see this schedule until you publish it again.",
    confirmLabel: 'Move to draft', tone: 'primary',
  },
  archive: {
    title: 'Archive this schedule?', text: 'Use this at the end of the semester. An archived schedule becomes read-only.',
    confirmLabel: 'Archive', tone: 'danger',
  },
};

// `color` is only passed for status actions; neutral tiles have none.
const MenuTile = ({ icon: Icon, label, onPress, color, tag, wide }) => {
  const { colors, dark } = useThemeTokens();
  const c = color || (dark ? colors.ink : colors.accent);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={tag ? `${label}, ${tag}` : label}
      style={({ pressed }) => [st.tile, wide && st.tileWide, dark ? surface(colors, dark, pressed) : tint(c, pressed)]}>
      <View style={[st.tileIcon, { backgroundColor: color ? rgba(color, 0.18, 'transparent') : dark ? 'rgba(255,255,255,0.08)' : rgba(c, 0.14, 'transparent') }]}>
        <Icon size={15} color={c} />
      </View>
      <Text style={[st.tileText, st.flex, { color: colors.ink }]} numberOfLines={2}>{label}</Text>
      {tag ? <Text style={[st.tag, { color: colors.muted }]}>{tag}</Text> : null}
    </Pressable>
  );
};

// All tabs share the width: icon over label on phones, side by side on wider screens.
const TabBar = ({ active, onSelect, studentCount, wide }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View accessibilityRole="tablist" style={[st.tabs, surface(colors, dark)]}>
      {TABS.map(({ key, label, icon: Icon }) => {
        const on = active === key;
        const fg = on ? (dark ? '#111113' : '#FFFFFF') : colors.body;
        const count = key === 'students' ? studentCount : null;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(key)}
            accessibilityRole="tab"
            accessibilityLabel={count !== null ? `${label}, ${count} joined` : label}
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [
              st.tab,
              wide && st.tabWide,
              pressed && !on && { backgroundColor: colors.inset },
              on && { backgroundColor: dark ? '#F4F4F5' : colors.accent },
            ]}
          >
            <Icon size={18} color={fg} />
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[st.tabText, { color: fg }]}>{label}</Text>
            {count !== null ? (
              <View style={[st.tabCount, !wide && st.tabCountFloating, { backgroundColor: dark ? '#3F3F46' : colors.inset }]}>
                <Text maxFontSizeMultiplier={1.2} style={[st.tabCountText, { color: colors.ink }]}>
                  {count > 999 ? '999+' : count}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
};

const CRSchedule = () => {
  const { scheduleId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const wantedTab = searchParams.get('tab');
  const { user } = useAuth();
  const { colors, dark } = useThemeTokens();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;

  const crKey = `crSchedule:${scheduleId}`;
  const initCr = (scheduleId && scheduleId !== 'undefined' ? getCached(crKey)?.value : null) || null;
  const [schedule, setSchedule] = useState(() => initCr?.schedule || null);
  const [isAdmin, setIsAdmin] = useState(() => Boolean(initCr?.isAdmin));
  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;
  const [loading, setLoading] = useState(!initCr?.schedule);
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(VALID_TABS.has(wantedTab) ? wantedTab : 'subjects');
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importKey, setImportKey] = useState(0);
  const [life, setLife] = useState(null);
  const [lifeBusy, setLifeBusy] = useState(false);
  const [lifeError, setLifeError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({});
  const [groups, setGroups] = useState([]);
  const [initial, setInitial] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    if (!scheduleId || scheduleId === 'undefined') {
      setError("This schedule link isn't valid.");
      setLoading(false);
      return;
    }
    const cached = getCached(crKey)?.value || (await hydratePersistedValue(crKey));
    if (cached?.schedule) {
      setSchedule((prev) => (isSameSnapshot(prev, cached.schedule) ? prev : cached.schedule));
      setIsAdmin(Boolean(cached.isAdmin));
      setLoading(false);
    }
    setSyncing(true);
    try {
      const [s, roles] = await Promise.all([
        officialSchedulesApi.get(scheduleId),
        scheduleRolesApi.mine().catch(() => []),
      ]);
      const sid = s?._id || s?.id || scheduleId;
      const nextSched = { ...s, _id: sid, id: sid };
      const adminFlag =
        roles.some((r) => r.role === 'admin' && (r.status === 'approved' || r.status === 'active')) ||
        user?.role === 'admin';
      setOffline(false);
      setSchedule((prev) => (isSameSnapshot(prev, nextSched) ? prev : nextSched));
      setIsAdmin(adminFlag);
      setCached(crKey, { schedule: nextSched, isAdmin: adminFlag }, { persist: s?.status !== 'archived' });
      setError('');
    } catch (e) {
      if (isNetworkOfflineError(e)) setOffline(true);
      if (!cached?.schedule && !scheduleRef.current) {
        setError(errMsg(e, "We couldn't load this schedule. Please refresh and try again."));
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [scheduleId, crKey, user?.role]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (VALID_TABS.has(wantedTab)) setTab(wantedTab);
  }, [wantedTab]);
  usePullToRefresh(async () => {
    await load();
    setImportKey((k) => k + 1);
  });

  const selectTab = useCallback((nextTab) => {
    setTab(nextTab);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      if (nextTab === 'subjects') p.delete('tab');
      else p.set('tab', nextTab);
      return p;
    }, { replace: true });
  }, [setSearchParams]);

  const changed = () => setVersion((v) => v + 1);
  const toggleMenu = () => setMenuOpen((v) => !v);
  const openLife = (kind) => {
    setMenuOpen(false);
    setLifeError('');
    setLife(kind);
  };
  const runLife = async (note) => {
    setLifeBusy(true);
    setLifeError('');
    try {
      await officialSchedulesApi[life](scheduleId, note);
      setLife(null);
      await load();
      changed();
    } catch (e) {
      setLifeError(errMsg(e, `We couldn't ${LIFECYCLE[life].confirmLabel.toLowerCase()} this schedule. Please try again.`));
    } finally {
      setLifeBusy(false);
    }
  };

  const openEdit = () => {
    setMenuOpen(false);
    const f = { semesterStart: toDateInput(schedule.semesterStart), semesterEnd: toDateInput(schedule.semesterEnd) };
    const g = fromApiGroups(schedule.groups);
    setForm(f);
    setGroups(g);
    setInitial(JSON.stringify({ f, g }));
    setErrors({});
    setFormError('');
    setEditOpen(true);
  };
  const setEnd = (v) => {
    setForm((f) => ({ ...f, semesterEnd: v }));
    setErrors((x) => ({ ...x, semesterEnd: undefined }));
  };
  const setStart = (v) => {
    setForm((f) => ({ ...f, semesterStart: v, semesterEnd: f.semesterEnd && f.semesterEnd < v ? v : f.semesterEnd }));
    setErrors((x) => ({ ...x, semesterStart: undefined, semesterEnd: undefined }));
  };
  const saveEdit = async () => {
    if (saving) return;
    const errs = {};
    if (!form.semesterStart) errs.semesterStart = 'Pick the start date.';
    if (!form.semesterEnd) errs.semesterEnd = 'Pick the end date.';
    else if (form.semesterStart && form.semesterEnd < form.semesterStart) errs.semesterEnd = 'Must be on or after the start date.';
    setErrors(errs);
    if (Object.keys(errs).length) return setFormError('Check the highlighted fields.');
    const { groups: cleaned, error: groupError } = cleanGroups(groups);
    if (groupError) return setFormError(groupError);
    setSaving(true);
    setFormError('');
    try {
      await officialSchedulesApi.update(scheduleId, {
        semesterStart: form.semesterStart, semesterEnd: form.semesterEnd, groups: cleaned,
      });
      setEditOpen(false);
      await load();
      changed();
    } catch (e) {
      setFormError(errMsg(e, "We couldn't save your changes. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageSpinner label="Loading schedule" sub="Fetching subjects, rules, and updates…" />;

  const ink = { color: colors.ink };
  const muted = { color: colors.muted };
  const back = (
    <Link to="/cr-studio" style={StyleSheet.flatten([st.iconBtn, surface(colors, dark)])}>
      <ArrowLeft size={18} color={colors.ink} />
    </Link>
  );

  if (!schedule) {
    return (
      <View style={st.page}>
        {back}
        <Alert type="error">{error || "We couldn't find this schedule."}</Alert>
      </View>
    );
  }

  const archived = schedule.status === 'archived';
  const published = schedule.status === 'published';
  const cfg = life ? LIFECYCLE[life] : {};
  const classOf = [schedule.branch, schedule.section && `Section ${schedule.section}`];
  const subline = [schedule.semesterLabel, schedule.academicYear, schedule.college].filter(Boolean).join(' · ');
  const groupList = Array.isArray(schedule.groups) ? schedule.groups : [];
  const counts = schedule.counts || {};
  const studentCount = Number.isFinite(counts.students) ? counts.students : (Number.isFinite(schedule.joinedCount) ? schedule.joinedCount : null);
  const panelProps = { scheduleId, readOnly: archived, onChanged: changed };
  const activeTabObj = TABS.find((t) => t.key === tab) || TABS[0];
  const selected = dark
    ? { backgroundColor: 'rgba(255,255,255,0.16)', borderTopColor: 'rgba(255,255,255,0.32)' }
    : tint(colors.accent);

  return (
    <View style={[st.page, wide && st.pageWide]}>
      {!archived ? (
        <OfficialScheduleEndedPrompt
          schedule={schedule}
          onArchive={() => openLife('archive')}
          onEdit={openEdit}
        />
      ) : null}

      <View style={[st.card, surface(colors, dark)]}>
        <View style={st.row}>
          {back}
          <Pressable onPress={toggleMenu} accessible={false} style={st.flex}>
            <Text style={[st.title, ink]} numberOfLines={1}>{classOf.filter(Boolean).join(' · ') || 'Schedule'}</Text>
            {subline ? <Text style={[st.meta, muted]} numberOfLines={1}>{subline}</Text> : null}
          </Pressable>
          <Pressable
            onPress={toggleMenu}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Schedule settings"
            accessibilityState={{ expanded: menuOpen }}
            style={[st.iconBtn, surface(colors, dark), menuOpen && selected]}
          >
            <Settings size={18} color={menuOpen && !dark ? colors.accent : colors.ink} />
          </Pressable>
        </View>

        <View style={st.chips}>
          <Badge tone={tone[schedule.status] || 'neutral'}>{statusText[schedule.status] || schedule.status}</Badge>
          <SyncStatusPill syncing={syncing} offline={offline} onRetry={load} />
          {studentCount !== null ? (
            <Pressable
              onPress={() => selectTab('students')}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`${studentCount} joined students`}
              style={({ pressed }) => [
                st.joinedPill,
                surface(colors, dark, pressed),
              ]}
            >
              <Users size={11} color={colors.accentInk} />
              <Text style={[st.joinedPillText, { color: colors.accentInk }]}>
                {studentCount} joined
              </Text>
            </Pressable>
          ) : null}
          {groupList.length ? (
            <Pressable
              onPress={() => setGroupsOpen((v) => !v)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityState={{ expanded: groupsOpen }}
              style={st.groupsToggle}
            >
              <Text style={[st.small, muted]}>Groups ({groupList.length})</Text>
              {groupsOpen ? <ChevronUp size={14} color={colors.muted} /> : <ChevronDown size={14} color={colors.muted} />}
            </Pressable>
          ) : null}
        </View>

        {groupsOpen && groupList.length ? (
          <View style={st.chips}>
            {groupList.map((g, i) => <Badge key={g.key || i} tone="neutral">{g.label || g.key}</Badge>)}
          </View>
        ) : null}

        {menuOpen ? (
          <>
            <SemesterMeter start={schedule.semesterStart} end={schedule.semesterEnd} />
            <View style={st.row}>
              <Text style={[st.small, st.flex, muted]} numberOfLines={1}>
                {fmtDate(schedule.semesterStart)} – {fmtDate(schedule.semesterEnd)}
              </Text>
              {schedule.createdByName ? (
                <Text style={[st.small, muted]} numberOfLines={1}>By {schedule.mine ? 'you' : schedule.createdByName}</Text>
              ) : null}
            </View>
            {!archived ? (
              <View style={st.grid}>
                <MenuTile wide={wide} icon={Pencil} label="Edit details" onPress={openEdit} />
                <MenuTile wide={wide} icon={ImagePlus} label="Import from images" tag="Beta"
                  onPress={() => { setMenuOpen(false); setImportOpen(true); }} />
                {published ? (
                  <MenuTile wide={wide} icon={Undo2} label="Move to draft" color={colors.warnSolid} onPress={() => openLife('unpublish')} />
                ) : (
                  <MenuTile wide={wide} icon={Rocket} label="Publish" color={colors.okSolid} onPress={() => openLife('publish')} />
                )}
                <MenuTile wide={wide} icon={Archive} label="Archive" color={colors.badSolid} onPress={() => openLife('archive')} />
              </View>
            ) : null}
          </>
        ) : null}
        {archived ? <Alert type="warning">This schedule is archived and read-only.</Alert> : null}
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}

      <TabBar active={tab} onSelect={selectTab} studentCount={studentCount} wide={wide} />

      <View style={st.section}>
        <Text accessibilityRole="header" style={[st.sectionTitle, ink]}>{activeTabObj.title}</Text>
        <Text style={[st.meta, muted]}>{activeTabObj.desc}</Text>
      </View>

      <View>
        {tab === 'subjects' && <SubjectsPanel key={importKey} {...panelProps} />}
        {tab === 'rules' && <OfficialRules key={importKey} schedule={schedule} {...panelProps} />}
        {tab === 'items' && <ItemsPanel key={importKey} schedule={schedule} {...panelProps} />}
        {tab === 'students' && (
          <StudentsPanel
            scheduleId={scheduleId}
            scheduleGroups={groupList}
            onCountLoaded={(c) =>
              setSchedule((prev) => (prev ? { ...prev, counts: { ...(prev.counts || {}), students: c } } : prev))
            }
          />
        )}
        {tab === 'history' && <HistoryPanel isAdmin={isAdmin} version={version} {...panelProps} />}
      </View>

      <ImportFromImages open={importOpen} onClose={() => setImportOpen(false)} schedule={schedule} scheduleId={scheduleId}
        onDone={() => { setImportKey((k) => k + 1); changed(); }} />

      <FormModal open={editOpen} onClose={() => setEditOpen(false)} title="Edit semester dates & groups" onSubmit={saveEdit}
        submitLabel="Save changes" saving={saving} dirty={editOpen && JSON.stringify({ f: form, g: groups }) !== initial} error={formError}>
        <View style={[st.lock, surface(colors, dark)]}>
          <Lock size={14} color={colors.muted} />
          <View style={st.flex}>
            <Text style={[st.tileText, ink]}>
              {[schedule.academicYear, schedule.semesterLabel, ...classOf].filter(Boolean).join(' · ') || '-'}
            </Text>
            <Text style={[st.meta, muted]}>
              Extending the semester end date keeps this schedule live for all joined students. Setups follow this end date unless a student extends theirs manually.
            </Text>
          </View>
        </View>
        <View style={st.row}>
          <View style={st.flex}>
            <Field label="Semester start" type="date" value={form.semesterStart || ''} onChangeText={setStart} error={errors.semesterStart} />
          </View>
          <View style={st.flex}>
            <Field label="Semester end" type="date" value={form.semesterEnd || ''} onChangeText={setEnd} error={errors.semesterEnd} />
          </View>
        </View>
        <GroupsEditor groups={groups} setGroups={setGroups} lockExisting />
      </FormModal>

      <ActionDialog open={Boolean(life)} title={cfg.title} noteLabel="Note for your history (optional)"
        notePlaceholder="For example: added the new lab timings" confirmLabel={cfg.confirmLabel} tone={cfg.tone}
        busy={lifeBusy} error={lifeError} onConfirm={runLife} onClose={() => setLife(null)}>
        {cfg.text}
      </ActionDialog>
    </View>
  );
};

const st = StyleSheet.create({
  page: { width: '100%', maxWidth: 900, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 10 },
  pageWide: { paddingHorizontal: 20, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  card: { padding: 12, gap: 10, borderRadius: 20 },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  meta: { fontSize: 12, lineHeight: 17 },
  small: { fontSize: 12, fontWeight: '600' },
  iconBtn: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  groupsToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  tile: { width: '49%', minHeight: 48, borderRadius: 14, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 7 },
  tileWide: { width: '24.2%' },
  tileIcon: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontSize: 12.5, fontWeight: '700' },
  tag: { fontSize: 10.5, fontWeight: '800' },
  joinedPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4, minHeight: 26 },
  joinedPillText: { fontSize: 11, fontWeight: '700' },
  tabs: { flexDirection: 'row', borderRadius: 18, padding: 4, gap: 2 },
  tab: { flex: 1, minWidth: 0, minHeight: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 4 },
  tabWide: { flexDirection: 'row', minHeight: 44, gap: 7 },
  tabText: { fontSize: 11.5, fontWeight: '700' },
  tabCount: { borderRadius: 999, paddingHorizontal: 5, minWidth: 18, alignItems: 'center' },
  tabCountFloating: { position: 'absolute', top: 3, right: 2 },
  tabCountText: { fontSize: 10, lineHeight: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  section: { paddingHorizontal: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  lock: { flexDirection: 'row', gap: 9, borderRadius: 16, padding: 11 },
});

export default CRSchedule;