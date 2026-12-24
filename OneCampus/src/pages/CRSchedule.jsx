import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Archive, ArrowLeft, BookOpen, CalendarClock, CalendarRange, History, ImagePlus, Lock,
  Pencil, Rocket, Settings, Undo2,
} from 'lucide-react-native';
import { officialSchedulesApi, scheduleRolesApi, errMsg, toDateInput } from '@/api/endpoints';
import { useAuth } from '@/context/AuthContext';
import { fromApiGroups, cleanGroups } from '@/lib/groups';
import { Link, useParams } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { Alert, Badge, Field, PageSpinner, fmtDate } from '@/components/Ui';
import { FormModal } from '@/components/FormKit';
import ActionDialog from '@/components/ActionDialog';
import GroupsEditor from '@/components/GroupsEditor';
import SemesterMeter from '@/components/SemesterMeter';
import ImportFromImages from '@/components/ImportFromImages';
import SubjectsPanel from './cr/SubjectsPanel';
import OfficialRules from './cr/OfficialRules';
import ItemsPanel from './cr/ItemsPanel';
import HistoryPanel from './cr/HistoryPanel';
import { useThemeTokens } from '@/styles/darkTheme';

/* ───── Liquid Glass ───── */
const HAIR = StyleSheet.hairlineWidth;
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
  { key: 'subjects', label: 'Subjects', icon: BookOpen },
  { key: 'rules', label: 'Weekly', icon: CalendarClock },
  { key: 'items', label: 'Calendar', icon: CalendarRange },
  { key: 'history', label: 'History', icon: History },
];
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
const MenuTile = ({ icon: Icon, label, onPress, color, tag }) => {
  const { colors, dark } = useThemeTokens();
  const c = color || (dark ? colors.ink : colors.accent);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={tag ? `${label}, ${tag}` : label}
      style={({ pressed }) => [st.tile, dark ? surface(colors, dark, pressed) : tint(c, pressed)]}>
      <View style={[st.tileIcon, { backgroundColor: color ? rgba(color, 0.18, 'transparent') : dark ? 'rgba(255,255,255,0.08)' : rgba(c, 0.14, 'transparent') }]}>
        <Icon size={15} color={c} />
      </View>
      <Text style={[st.tabText, st.flex, { color: colors.ink }]} numberOfLines={2}>{label}</Text>
      {tag ? <Text style={[st.tag, { color: colors.muted }]}>{tag}</Text> : null}
    </Pressable>
  );
};

const CRSchedule = () => {
  const { scheduleId } = useParams();
  const { user } = useAuth();
  const { colors, dark } = useThemeTokens();

  const [schedule, setSchedule] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('subjects');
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
    try {
      const [s, roles] = await Promise.all([
        officialSchedulesApi.get(scheduleId),
        scheduleRolesApi.mine().catch(() => []),
      ]);
      const sid = s?._id || s?.id || scheduleId;
      setSchedule({ ...s, _id: sid, id: sid });
      setIsAdmin(
        roles.some((r) => r.role === 'admin' && (r.status === 'approved' || r.status === 'active')) ||
          user?.role === 'admin'
      );
      setError('');
    } catch (e) {
      setError(errMsg(e, "We couldn't load this schedule. Please refresh and try again."));
    } finally {
      setLoading(false);
    }
  }, [scheduleId, user?.role]);

  useEffect(() => { load(); }, [load]);
  usePullToRefresh(async () => {
    await load();
    setImportKey((k) => k + 1);
  });

  const changed = () => setVersion((v) => v + 1);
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
      <ArrowLeft size={16} color={colors.ink} />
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
  const panelProps = { scheduleId, readOnly: archived, onChanged: changed };
  const selected = dark
    ? { backgroundColor: 'rgba(255,255,255,0.16)', borderTopColor: 'rgba(255,255,255,0.32)' }
    : tint(colors.accent);

  return (
    <View style={st.page}>
      <View style={[st.card, surface(colors, dark)]}>
        <View style={st.row}>
          {back}
          <Pressable onPress={() => setMenuOpen((v) => !v)} hitSlop={6} accessibilityRole="button"
            accessibilityLabel="Schedule settings" accessibilityState={{ expanded: menuOpen }} style={[st.row, st.flex]}>
            <View style={st.flex}>
              <Text style={[st.title, ink]} numberOfLines={1}>{classOf.filter(Boolean).join(' ') || 'Schedule'}</Text>
              <Text style={[st.meta, muted]} numberOfLines={1}>{subline}</Text>
            </View>
            <Badge tone={tone[schedule.status] || 'neutral'}>{statusText[schedule.status] || schedule.status}</Badge>
            <View style={[st.iconBtn, surface(colors, dark), menuOpen && selected]}>
              <Settings size={16} color={menuOpen && !dark ? colors.accent : colors.ink} />
            </View>
          </Pressable>
        </View>

        {menuOpen ? (
          <>
            {groupList.length ? (
              <View style={st.groups}>
                {groupList.map((g, i) => <Badge key={g.key || i} tone="neutral">{g.label || g.key}</Badge>)}
              </View>
            ) : null}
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
                <MenuTile icon={Pencil} label="Edit details" onPress={openEdit} />
                <MenuTile icon={ImagePlus} label="Import from images" tag="Beta"
                  onPress={() => { setMenuOpen(false); setImportOpen(true); }} />
                {published ? (
                  <MenuTile icon={Undo2} label="Move to draft" color={colors.warnSolid} onPress={() => openLife('unpublish')} />
                ) : (
                  <MenuTile icon={Rocket} label="Publish" color={colors.okSolid} onPress={() => openLife('publish')} />
                )}
                <MenuTile icon={Archive} label="Archive" color={colors.badSolid} onPress={() => openLife('archive')} />
              </View>
            ) : null}
          </>
        ) : null}
        {archived ? <Alert type="warning">This schedule is archived and read-only.</Alert> : null}
      </View>

      {error ? <Alert type="error">{error}</Alert> : null}

      <View style={[st.tabs, surface(colors, dark)]}>
        {TABS.map(({ key, label, icon: Icon }) => {
          const on = tab === key;
          const fg = on ? (dark ? '#111113' : '#FFFFFF') : colors.body;
          return (
            <Pressable key={key} onPress={() => setTab(key)} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={[st.tab, on && { backgroundColor: dark ? '#F4F4F5' : colors.accent }]}>
              <Icon size={13} color={fg} />
              <Text numberOfLines={1} style={[st.tabText, { color: fg }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View>
        {tab === 'subjects' && <SubjectsPanel key={importKey} {...panelProps} />}
        {tab === 'rules' && <OfficialRules key={importKey} schedule={schedule} {...panelProps} />}
        {tab === 'items' && <ItemsPanel key={importKey} schedule={schedule} {...panelProps} />}
        {tab === 'history' && <HistoryPanel isAdmin={isAdmin} version={version} {...panelProps} />}
      </View>

      <ImportFromImages open={importOpen} onClose={() => setImportOpen(false)} schedule={schedule} scheduleId={scheduleId}
        onDone={() => { setImportKey((k) => k + 1); changed(); }} />

      <FormModal open={editOpen} onClose={() => setEditOpen(false)} title="Edit schedule details" onSubmit={saveEdit}
        submitLabel="Save changes" saving={saving} dirty={editOpen && JSON.stringify({ f: form, g: groups }) !== initial} error={formError}>
        <View style={[st.lock, surface(colors, dark)]}>
          <Lock size={14} color={colors.muted} />
          <View style={st.flex}>
            <Text style={[st.tabText, ink]}>
              {[schedule.academicYear, schedule.semesterLabel, ...classOf].filter(Boolean).join(' · ') || '-'}
            </Text>
            <Text style={[st.meta, muted]}>
              Class details decide who can see this schedule, so they can't be changed. If they are wrong, archive this schedule and create a new one.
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
  page: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  flex: { flex: 1, minWidth: 0 },
  card: { padding: 14, gap: 8, borderRadius: 22 },
  title: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4 },
  meta: { fontSize: 11.5, lineHeight: 16 },
  small: { fontSize: 10.5, fontWeight: '600' },
  iconBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 7 },
  tile: { width: '49%', minHeight: 46, borderRadius: 14, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 7 },
  tileIcon: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tag: { fontSize: 10.5, fontWeight: '800' },
  groups: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14 },
  tab: { flex: 1, height: 36, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  tabText: { fontSize: 12, fontWeight: '700' },
  lock: { flexDirection: 'row', gap: 9, borderRadius: 16, padding: 11 },
});

export default CRSchedule;