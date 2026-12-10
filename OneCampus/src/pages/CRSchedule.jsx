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
  Layers,
  Pencil,
  Rocket,
  Undo2,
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
  { key: 'subjects', label: 'Subjects', short: 'Subjects', icon: BookOpen },
  { key: 'rules', label: 'Weekly and makeup classes', short: 'Weekly', icon: CalendarClock },
  { key: 'items', label: 'Exams, holidays and cancellations', short: 'Calendar', icon: CalendarRange },
  { key: 'history', label: 'History', short: 'History', icon: History },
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

const Fact = ({ icon: Icon, label, children, colors }) => (
  <View style={[styles.factBox, { backgroundColor: colors.inset }]}>
    <View style={styles.factTop}>
      <Icon size={13} color={colors.muted} />
      <Text style={[styles.factLabel, { color: colors.muted }]}>{label}</Text>
    </View>
    <Text style={[styles.factValue, { color: colors.ink }]}>{children}</Text>
  </View>
);

const SectionTabs = ({ value, onChange, colors }) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    style={{ marginBottom: 14 }}
    contentContainerStyle={[
      styles.tabsTrack,
      { backgroundColor: colors.inset, borderColor: colors.line },
    ]}
  >
    {TABS.map(({ key, short, icon: Icon }) => {
      const on = value === key;
      return (
        <TouchableOpacity
          key={key}
          onPress={() => onChange(key)}
          activeOpacity={0.75}
          style={[styles.tabPill, on ? { backgroundColor: colors.accent } : null]}
        >
          <Icon size={16} color={on ? '#FFFFFF' : colors.body} />
          <Text style={[styles.tabText, { color: on ? '#FFFFFF' : colors.body }]}>{short}</Text>
        </TouchableOpacity>
      );
    })}
  </ScrollView>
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
          <Text style={[styles.backAccent, { color: colors.accent }]}>Back to CR Studio</Text>
        </Link>
      </View>
    );
  }

  const archived = schedule.status === 'archived';
  const published = schedule.status === 'published';
  const lifeCfg = life ? LIFECYCLE[life] : {};
  const groupList = Array.isArray(schedule.groups) ? schedule.groups : [];
  const semesterText = [schedule.semesterLabel, schedule.academicYear].filter(Boolean).join(' · ');

  return (
    <View style={styles.page}>
      <Link to="/cr-studio" style={styles.backRow}>
        <ArrowLeft size={15} color={colors.muted} />
        <Text style={[styles.backMuted, { color: colors.muted }]}>CR Studio</Text>
      </Link>

      <Card style={styles.headerCard}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.ink }]}>
            {[schedule.branch, schedule.section && `Section ${schedule.section}`]
              .filter(Boolean)
              .join(' ') || 'Schedule'}
          </Text>
          <Badge tone={tone[schedule.status] || 'neutral'}>
            {statusText[schedule.status] || schedule.status}
          </Badge>
        </View>

        <View style={styles.metaRow}>
          <Text style={[styles.metaText, { color: colors.muted }]}>
            {[
              schedule.college,
              semesterText,
              `${fmtDate(schedule.semesterStart)} to ${fmtDate(schedule.semesterEnd)}`,
              schedule.createdByName ? `by ${schedule.mine ? 'you' : schedule.createdByName}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {groupList.map((g, i) => (
            <Badge key={g.key || i} tone="brand">
              {g.label || g.key}
            </Badge>
          ))}
        </View>

        {!archived ? (
          <View style={styles.actionRow}>
            {published ? (
              <Button variant="glass" size="sm" onPress={() => openLife('unpublish')}>
                <Undo2 size={14} color={colors.ink} />
                <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                  Move to draft
                </Text>
              </Button>
            ) : (
              <Button size="sm" onPress={() => openLife('publish')}>
                <Rocket size={14} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Publish</Text>
              </Button>
            )}
            <Button variant="glass" size="sm" onPress={openEdit}>
              <Pencil size={14} color={colors.ink} />
              <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>Edit</Text>
            </Button>
            <Button variant="glass" size="sm" onPress={() => setImportOpen(true)}>
              <ImagePlus size={14} color={colors.ink} />
              <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>Import images</Text>
              <BetaBadge />
            </Button>
            <Button variant="ghost" size="sm" onPress={() => openLife('archive')}>
              <Archive size={14} color={colors.body} />
              <Text style={{ color: colors.body, fontSize: 13, fontWeight: '600' }}>Archive</Text>
            </Button>
          </View>
        ) : null}

        <View style={{ marginTop: 12 }}>
          <SemesterMeter start={schedule.semesterStart} end={schedule.semesterEnd} />
        </View>

        {archived ? (
          <Alert type="warning" style={{ marginTop: 12 }}>
            This schedule is archived and read-only.
          </Alert>
        ) : null}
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
        <Alert type="info">
          The college, academic year, semester, branch and section decide which CRs and students can see this schedule, so they can't be changed here. You can change the semester dates and groups. If the class details are wrong, archive this schedule and create a new one.
        </Alert>

        <View style={styles.factsGrid}>
          <Fact icon={BookOpen} label="Academic year" colors={colors}>
            {schedule.academicYear || '-'}
          </Fact>
          <Fact icon={BookOpen} label="Semester" colors={colors}>
            {schedule.semesterLabel || '-'}
          </Fact>
          <Fact icon={Layers} label="Branch" colors={colors}>
            {schedule.branch || '-'}
          </Fact>
          <Fact icon={Layers} label="Section" colors={colors}>
            {schedule.section || '-'}
          </Fact>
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
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 18,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    paddingVertical: 4,
  },
  backMuted: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  backAccent: {
    fontSize: 14,
    fontWeight: '600',
  },
  headerCard: {
    padding: 16,
    marginBottom: 14,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 23,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  metaText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  tabsTrack: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 13,
    borderRadius: 12,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
  },
  factsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  factBox: {
    width: '48.6%',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  factTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  factLabel: {
    fontSize: 12,
  },
  factValue: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
});

export default CRSchedule;
