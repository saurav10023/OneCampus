import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  Archive,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CalendarRange,
  History,
  ImagePlus,
  Lock,
  MoreHorizontal,
  Pencil,
  Rocket,
  Undo2,
  X,
} from 'lucide-react-native';
import { officialSchedulesApi, scheduleRolesApi, errMsg, toDateInput } from '@/api/endpoints';
import { fromApiGroups, cleanGroups } from '@/lib/groups';
import { Link, useParams } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { Alert, Badge, Button, Card, Field, PageSpinner, fmtDate } from '@/components/Ui';
import { FormModal } from '@/components/FormKit';
import ActionDialog from '@/components/ActionDialog';
import GroupsEditor from '@/components/GroupsEditor';
import SemesterMeter from '@/components/SemesterMeter';
import ImportFromImages from '@/components/ImportFromImages';
import { BetaBadge } from '@/components/ImportBetaWarning';
import SubjectsPanel from './cr/SubjectsPanel';
import OfficialRules from './cr/OfficialRules';
import ItemsPanel from './cr/ItemsPanel';
import HistoryPanel from './cr/HistoryPanel';
import { useThemeTokens } from '@/styles/darkTheme';

const TABS = [
  { key: 'subjects', short: 'Subjects', icon: BookOpen },
  { key: 'rules', short: 'Weekly', icon: CalendarClock },
  { key: 'items', short: 'Calendar', icon: CalendarRange },
  { key: 'history', short: 'History', icon: History },
];

const tone = { published: 'green', draft: 'amber', archived: 'neutral' };
const statusText = { published: 'Live', draft: 'Draft', archived: 'Archived' };

const LIFECYCLE = {
  publish: {
    title: 'Publish this schedule?',
    text: 'Students in this class will be able to find and join it. After that, every change you save syncs to them automatically.',
    confirmLabel: 'Publish',
    tone: 'primary',
  },
  unpublish: {
    title: 'Move back to draft?',
    text: "Students won't see this schedule until you publish it again.",
    confirmLabel: 'Move to draft',
    tone: 'primary',
  },
  archive: {
    title: 'Archive this schedule?',
    text: 'Use this at the end of the semester. An archived schedule becomes read-only.',
    confirmLabel: 'Archive',
    tone: 'danger',
  },
};

/* Equal-width segmented control: fits any phone, no sideways scrolling */
const SectionTabs = ({ value, onChange, colors }) => (
  <View style={[styles.tabsTrack, { backgroundColor: colors.inset, borderColor: colors.line }]}>
    {TABS.map(({ key, short, icon: Icon }) => {
      const on = value === key;
      return (
        <TouchableOpacity
          key={key}
          onPress={() => onChange(key)}
          activeOpacity={0.75}
          style={[styles.tabPill, on ? { backgroundColor: colors.accent } : null]}
        >
          <Icon size={15} color={on ? '#FFFFFF' : colors.body} />
          <Text
            numberOfLines={1}
            style={[styles.tabText, { color: on ? '#FFFFFF' : colors.body }]}
          >
            {short}
          </Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const MenuItem = ({ icon: Icon, label, onPress, color, last, colors, children }) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.7}
    style={[styles.menuItem, !last && { borderBottomWidth: 1, borderBottomColor: colors.lineSoft || colors.line }]}
  >
    <Icon size={16} color={color} />
    <Text style={[styles.menuText, { color }]}>{label}</Text>
    {children}
  </TouchableOpacity>
);

const CRSchedule = () => {
  const { scheduleId } = useParams();
  const { colors } = useThemeTokens();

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
        roles.some((r) => r.role === 'admin' && (r.status === 'approved' || r.status === 'active'))
      );
      setError('');
    } catch (e) {
      setError(errMsg(e, "We couldn't load this schedule. Please refresh and try again."));
    } finally {
      setLoading(false);
    }
  }, [scheduleId]);

  useEffect(() => {
    load();
  }, [load]);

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
      setLifeError(
        errMsg(e, `We couldn't ${LIFECYCLE[life].confirmLabel.toLowerCase()} this schedule. Please try again.`)
      );
    } finally {
      setLifeBusy(false);
    }
  };

  const openEdit = () => {
    setMenuOpen(false);
    const f = {
      semesterStart: toDateInput(schedule.semesterStart),
      semesterEnd: toDateInput(schedule.semesterEnd),
    };
    const g = fromApiGroups(schedule.groups);
    setForm(f);
    setGroups(g);
    setInitial(JSON.stringify({ f, g }));
    setErrors({});
    setFormError('');
    setEditOpen(true);
  };

  const setF = (k) => (v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const setStart = (v) => {
    setForm((f) => ({
      ...f,
      semesterStart: v,
      semesterEnd: f.semesterEnd && f.semesterEnd < v ? v : f.semesterEnd,
    }));
    setErrors((x) => ({ ...x, semesterStart: undefined, semesterEnd: undefined }));
  };

  const dirty = editOpen && JSON.stringify({ f: form, g: groups }) !== initial;

  const saveEdit = async () => {
    if (saving) return;
    const errs = {};
    if (!form.semesterStart) errs.semesterStart = 'Pick the start date.';
    if (!form.semesterEnd) errs.semesterEnd = 'Pick the end date.';
    else if (form.semesterStart && form.semesterEnd < form.semesterStart) {
      errs.semesterEnd = 'Must be on or after the start date.';
    }
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Check the highlighted fields.');
      return;
    }

    const { groups: cleaned, error: groupError } = cleanGroups(groups);
    if (groupError) return setFormError(groupError);

    const body = {
      semesterStart: form.semesterStart,
      semesterEnd: form.semesterEnd,
      groups: cleaned,
    };

    setSaving(true);
    setFormError('');
    try {
      await officialSchedulesApi.update(scheduleId, body);
      setEditOpen(false);
      await load();
      changed();
    } catch (err) {
      setFormError(errMsg(err, "We couldn't save your changes. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <PageSpinner label="Loading schedule" sub="Fetching subjects, rules, and updates…" />;
  }

  if (!schedule) {
    return (
      <View style={styles.page}>
        <Alert type="error">{error || "We couldn't find this schedule."}</Alert>
        <Link to="/cr-studio" style={styles.backRow}>
          <ArrowLeft size={15} color={colors.accent} />
          <Text style={[styles.backText, { color: colors.accent, fontWeight: '600' }]}>
            Back to CR Studio
          </Text>
        </Link>
      </View>
    );
  }

  const archived = schedule.status === 'archived';
  const published = schedule.status === 'published';
  const lifeCfg = life ? LIFECYCLE[life] : {};
  const groupList = Array.isArray(schedule.groups) ? schedule.groups : [];
  const title =
    [schedule.branch, schedule.section && `Section ${schedule.section}`].filter(Boolean).join(' ') ||
    'Schedule';
  const subline = [schedule.semesterLabel, schedule.academicYear, schedule.college]
    .filter(Boolean)
    .join(' · ');
  const byline = schedule.createdByName
    ? `By ${schedule.mine ? 'you' : schedule.createdByName}`
    : '';

  return (
    <View style={styles.page}>
      <Link to="/cr-studio" style={styles.backRow}>
        <ArrowLeft size={16} color={colors.muted} />
        <Text style={[styles.backText, { color: colors.muted }]}>CR Studio</Text>
      </Link>

      <Card style={styles.headerCard}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
            {title}
          </Text>
          <Badge tone={tone[schedule.status] || 'neutral'}>
            {statusText[schedule.status] || schedule.status}
          </Badge>
        </View>

        <Text style={[styles.subline, { color: colors.body }]} numberOfLines={2}>
          {subline}
        </Text>

        {groupList.length > 0 ? (
          <View style={styles.groupsRow}>
            {groupList.map((g, i) => (
              <Badge key={g.key || i} tone="brand">
                {g.label || g.key}
              </Badge>
            ))}
          </View>
        ) : null}

        <View style={styles.meterWrap}>
          <SemesterMeter start={schedule.semesterStart} end={schedule.semesterEnd} />
        </View>
        <View style={styles.footRow}>
          <Text style={[styles.footText, { color: colors.muted }]} numberOfLines={1}>
            {fmtDate(schedule.semesterStart)} – {fmtDate(schedule.semesterEnd)}
          </Text>
          {byline ? (
            <Text style={[styles.footText, { color: colors.muted }]} numberOfLines={1}>
              {byline}
            </Text>
          ) : null}
        </View>

        {!archived ? (
          <>
            <View style={styles.actionRow}>
              {published ? (
                <Button variant="glass" size="sm" onPress={() => openLife('unpublish')} style={{ flex: 1 }}>
                  <Undo2 size={14} color={colors.ink} />
                  <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                    Move to draft
                  </Text>
                </Button>
              ) : (
                <Button size="sm" onPress={() => openLife('publish')} style={{ flex: 1 }}>
                  <Rocket size={14} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Publish</Text>
                </Button>
              )}
              <TouchableOpacity
                onPress={() => setMenuOpen((v) => !v)}
                activeOpacity={0.75}
                style={[
                  styles.moreBtn,
                  {
                    backgroundColor: menuOpen ? colors.brandBg : colors.surface,
                    borderColor: menuOpen ? colors.accent : colors.line,
                  },
                ]}
              >
                {menuOpen ? (
                  <X size={17} color={colors.accent} />
                ) : (
                  <MoreHorizontal size={17} color={colors.ink} />
                )}
              </TouchableOpacity>
            </View>

            {menuOpen ? (
              <View style={[styles.menu, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                <MenuItem icon={Pencil} label="Edit dates and groups" onPress={openEdit} color={colors.ink} colors={colors} />
                <MenuItem
                  icon={ImagePlus}
                  label="Import from images"
                  onPress={() => {
                    setMenuOpen(false);
                    setImportOpen(true);
                  }}
                  color={colors.ink}
                  colors={colors}
                >
                  <BetaBadge />
                </MenuItem>
                <MenuItem
                  icon={Archive}
                  label="Archive schedule"
                  onPress={() => openLife('archive')}
                  color="#DC2626"
                  colors={colors}
                  last
                />
              </View>
            ) : null}
          </>
        ) : (
          <Alert type="warning" style={{ marginTop: 12 }}>
            This schedule is archived and read-only.
          </Alert>
        )}
      </Card>

      {error ? <Alert type="error" style={{ marginBottom: 12 }}>{error}</Alert> : null}

      <SectionTabs value={tab} onChange={setTab} colors={colors} />

      <View>
        {tab === 'subjects' && (
          <SubjectsPanel
            key={importKey}
            scheduleId={scheduleId}
            readOnly={archived}
            onChanged={changed}
          />
        )}
        {tab === 'rules' && (
          <OfficialRules
            key={importKey}
            schedule={schedule}
            scheduleId={scheduleId}
            readOnly={archived}
            onChanged={changed}
          />
        )}
        {tab === 'items' && (
          <ItemsPanel
            key={importKey}
            schedule={schedule}
            scheduleId={scheduleId}
            readOnly={archived}
            onChanged={changed}
          />
        )}
        {tab === 'history' && (
          <HistoryPanel
            scheduleId={scheduleId}
            isAdmin={isAdmin}
            readOnly={archived}
            version={version}
            onChanged={changed}
          />
        )}
      </View>

      <ImportFromImages
        open={importOpen}
        onClose={() => setImportOpen(false)}
        schedule={schedule}
        scheduleId={scheduleId}
        onDone={() => {
          setImportKey((k) => k + 1);
          changed();
        }}
      />

      <FormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit schedule details"
        onSubmit={saveEdit}
        submitLabel="Save changes"
        saving={saving}
        dirty={dirty}
        error={formError}
      >
        <View style={[styles.lockBox, { backgroundColor: colors.inset }]}>
          <Lock size={14} color={colors.muted} style={{ marginTop: 2 }} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.lockTitle, { color: colors.ink }]}>
              {[schedule.academicYear, schedule.semesterLabel, schedule.branch, schedule.section && `Section ${schedule.section}`]
                .filter(Boolean)
                .join(' · ') || '-'}
            </Text>
            <Text style={[styles.lockText, { color: colors.muted }]}>
              Class details decide who can see this schedule, so they can't be changed. If they are
              wrong, archive this schedule and create a new one.
            </Text>
          </View>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Field
              label="Semester start"
              type="date"
              value={form.semesterStart || ''}
              onChangeText={setStart}
              error={errors.semesterStart}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Semester end"
              type="date"
              value={form.semesterEnd || ''}
              onChangeText={setF('semesterEnd')}
              error={errors.semesterEnd}
            />
          </View>
        </View>

        <GroupsEditor groups={groups} setGroups={setGroups} lockExisting />
      </FormModal>

      <ActionDialog
        open={Boolean(life)}
        title={lifeCfg.title}
        noteLabel="Note for your history (optional)"
        notePlaceholder="For example: added the new lab timings"
        confirmLabel={lifeCfg.confirmLabel}
        tone={lifeCfg.tone}
        busy={lifeBusy}
        error={lifeError}
        onConfirm={runLife}
        onClose={() => setLife(null)}
      >
        {lifeCfg.text}
      </ActionDialog>
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 28,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  backText: { fontSize: 13.5, fontWeight: '500' },

  headerCard: { padding: 14, marginBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  subline: { fontSize: 13, lineHeight: 18, marginTop: 4 },
  groupsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  meterWrap: { marginTop: 12 },
  footRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 8,
  },
  footText: { fontSize: 12, flexShrink: 1 },

  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  moreBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menu: { marginTop: 10, borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  menuText: { fontSize: 14, fontWeight: '600', flex: 1 },

  tabsTrack: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  tabPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  tabText: { fontSize: 12.5, fontWeight: '600' },

  lockBox: { flexDirection: 'row', gap: 10, borderRadius: 12, padding: 12 },
  lockTitle: { fontSize: 13.5, fontWeight: '700' },
  lockText: { fontSize: 12.5, lineHeight: 18, marginTop: 3 },
  row2: { flexDirection: 'row', gap: 10 },
});

export default CRSchedule;