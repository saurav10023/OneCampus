import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  BookOpen,
  CalendarClock,
  CalendarRange,
  ChevronRight,
  Inbox,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { officialSchedulesApi, scheduleRolesApi, errMsg } from '@/api/endpoints';
import { cleanGroups } from '@/lib/groups';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PageSpinner,
  fmtDate,
} from '@/components/Ui';
import { FormModal } from '@/components/FormKit';
import ActionDialog from '@/components/ActionDialog';
import GroupsEditor from '@/components/GroupsEditor';
import SemesterMeter from '@/components/SemesterMeter';
import Choice from '@/components/Choice';
import {
  BRANCHES,
  SECTIONS,
  SEMESTERS,
  academicYearOptions,
  pickOption,
  withCurrent,
} from '@/lib/academic';
import { useThemeTokens } from '@/styles/darkTheme';

const roleTone = {
  approved: 'green',
  active: 'green',
  pending: 'amber',
  rejected: 'red',
  revoked: 'red',
  withdrawn: 'neutral',
};
const statusLabel = {
  approved: 'Approved',
  active: 'Approved',
  pending: 'Awaiting review',
  rejected: 'Rejected',
  revoked: 'Removed',
  withdrawn: 'Withdrawn',
};
const roleName = { cr: 'Class Representative', admin: 'College Admin' };
const schedTone = { published: 'green', draft: 'amber', archived: 'neutral' };
const schedLabel = { published: 'Live', draft: 'Draft', archived: 'Archived' };
const isApproved = (r) => r.status === 'approved' || r.status === 'active';

const idOf = (x) => x?._id || x?.id;
const scopeOf = (r) => [r.college, r.branch, r.section && `Section ${r.section}`].filter(Boolean).join(' · ');
const asList = (data) => (Array.isArray(data) ? data : data?.requests || data?.items || data?.roles || []);
const norm = (v) => String(v || '').trim().toLowerCase();
const semesterNumberOf = (s) => {
  if (Number.isFinite(s?.semesterNumber)) return s.semesterNumber;
  const m = String(s?.semesterLabel || '').match(/\d+/);
  return m ? Number(m[0]) : null;
};

const EXISTING_PREFIX = 'existingScheduleId:';

const STEPS = [
  { icon: ShieldCheck, title: 'Request your role', text: 'Tell us your college, branch and section.' },
  { icon: Users, title: 'A college admin approves', text: "They check that you are your class's CR." },
  { icon: Rocket, title: 'Publish your schedule', text: 'Students join it and stay in sync with you.' },
];

const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'published', label: 'Live' },
  { key: 'draft', label: 'Drafts' },
  { key: 'archived', label: 'Archived' },
];

const OWNER_FILTERS = [
  { key: 'all', label: 'Everyone' },
  { key: 'mine', label: 'Mine' },
  { key: 'others', label: 'Classmates' },
];

const SORTS = [
  { key: 'updated', label: 'Recently updated' },
  { key: 'semester', label: 'Semester, newest first' },
  { key: 'students', label: 'Most students' },
  { key: 'name', label: 'Branch and section' },
];

const StatChip = ({ dotColor, value, label, colors }) => (
  <View
    style={[
      styles.statChip,
      { backgroundColor: colors.surface, borderColor: colors.line },
    ]}
  >
    <View style={[styles.chipDot, { backgroundColor: dotColor }]} />
    <Text style={[styles.chipNum, { color: colors.ink }]}>{value}</Text>
    <Text style={[styles.chipLbl, { color: colors.body }]}>{label}</Text>
  </View>
);

const SectionTitle = ({ icon: Icon, title, text, action, colors }) => (
  <View style={styles.secHdr}>
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={styles.secTitleRow}>
        {Icon ? <Icon size={17} color={colors.accent} /> : null}
        <Text style={[styles.secTitle, { color: colors.ink }]}>{title}</Text>
      </View>
      {text ? <Text style={[styles.secSub, { color: colors.muted }]}>{text}</Text> : null}
    </View>
    {action}
  </View>
);

const Count = ({ icon: Icon, value, label, colors }) => (
  <View style={styles.countCell}>
    <Icon size={14} color={colors.muted} />
    <Text style={[styles.countVal, { color: colors.ink }]}>{value}</Text>
    <Text style={[styles.countLbl, { color: colors.muted }]} numberOfLines={1}>
      {label}
    </Text>
  </View>
);

const FilterChip = ({ active, onPress, children, count, colors }) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.75}
    style={[
      styles.filterChip,
      active
        ? { backgroundColor: colors.accent, borderColor: colors.accent }
        : { backgroundColor: colors.surface, borderColor: colors.line },
    ]}
  >
    <Text style={[styles.filterChipText, { color: active ? '#FFFFFF' : colors.body }]}>
      {children}
      {count !== undefined ? (
        <Text style={{ color: active ? 'rgba(255,255,255,0.8)' : colors.muted }}> {count}</Text>
      ) : null}
    </Text>
  </TouchableOpacity>
);

const blankReq = { college: '', role: 'cr', branch: '', section: '', requestNote: '' };

const dedupeById = (list) => {
  const seen = new Set();
  return list.filter((s) => {
    const id = String(idOf(s));
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

const CRStudio = () => {
  const { user } = useAuth();
  const { colors } = useThemeTokens();

  const [roles, setRoles] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [requests, setRequests] = useState([]);
  const [reqLoadError, setReqLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [semFilter, setSemFilter] = useState('all');
  const [sort, setSort] = useState('updated');

  const approvedRoles = roles.filter(isApproved);
  const canManage = approvedRoles.length > 0;
  const isAdmin = approvedRoles.some((r) => r.role === 'admin') || user?.role === 'admin';
  const hasPending = roles.some((r) => r.status === 'pending');

  const load = useCallback(async () => {
    setError('');
    try {
      const r = await scheduleRolesApi.mine();
      setRoles(r);
      const ok = r.filter(isApproved);

      if (ok.length) {
        const [activeRes, archivedRes] = await Promise.allSettled([
          officialSchedulesApi.list(),
          officialSchedulesApi.list({ status: 'archived' }),
        ]);

        if (activeRes.status === 'rejected') {
          setSchedules([]);
          setError(
            errMsg(activeRes.reason, "We couldn't load your schedules. Please refresh and try again.")
          );
        } else {
          let archived = [];
          if (archivedRes.status === 'fulfilled') archived = archivedRes.value;
          else {
            setError("Archived schedules couldn't be loaded. Your live and draft schedules are shown.");
          }
          setSchedules(dedupeById([...activeRes.value, ...archived]));
        }
      } else {
        setSchedules([]);
      }

      const admin = ok.some((x) => x.role === 'admin') || user?.role === 'admin';
      if (admin) {
        try {
          setRequests(asList(await scheduleRolesApi.requests({ status: 'pending' })));
          setReqLoadError('');
        } catch (e) {
          setRequests([]);
          setReqLoadError(errMsg(e, 'Could not load role requests.'));
        }
      } else {
        setRequests([]);
        setReqLoadError('');
      }
    } catch (e) {
      setError(errMsg(e, "We couldn't load your roles. Please refresh and try again."));
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  usePullToRefresh(load);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const [reqOpen, setReqOpen] = useState(false);
  const [req, setReq] = useState(blankReq);
  const [reqInitial, setReqInitial] = useState('');
  const [reqErrors, setReqErrors] = useState({});
  const [reqBusy, setReqBusy] = useState(false);
  const [reqError, setReqError] = useState('');

  const openReq = () => {
    const f = {
      college: user?.college || '',
      role: 'cr',
      branch: pickOption(BRANCHES, user?.branch),
      section: pickOption(SECTIONS, user?.section),
      requestNote: '',
    };
    setReq(f);
    setReqInitial(JSON.stringify(f));
    setReqErrors({});
    setReqError('');
    setReqOpen(true);
  };

  const setR = (k) => (v) => {
    setReq((r) => ({ ...r, [k]: v }));
    setReqErrors((x) => ({ ...x, [k]: undefined }));
  };

  const submitReq = async () => {
    if (reqBusy) return;
    const errs = {};
    if (!req.college.trim()) errs.college = 'Enter your college name.';
    if (req.role === 'cr') {
      if (!req.branch.trim()) errs.branch = 'Choose your branch.';
      if (!req.section.trim()) errs.section = 'Choose your section.';
    }
    setReqErrors(errs);
    if (Object.keys(errs).length) return;

    setReqBusy(true);
    setReqError('');
    const body = { college: req.college.trim().replace(/\s+/g, ' '), role: req.role };
    if (req.role === 'cr') {
      body.branch = req.branch.trim();
      body.section = req.section.trim();
    }
    if (req.requestNote.trim()) body.requestNote = req.requestNote.trim();
    try {
      await scheduleRolesApi.request(body);
      setReqOpen(false);
      await load();
    } catch (err) {
      setReqError(errMsg(err, "We couldn't send your request. Please try again."));
    } finally {
      setReqBusy(false);
    }
  };

  const [dialog, setDialog] = useState(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');

  const openDialog = (kind, role) => {
    setDialogError('');
    setDialog({ kind, role });
  };

  const runDialog = async (note) => {
    const { kind, role } = dialog;
    setDialogBusy(true);
    setDialogError('');
    try {
      if (kind === 'withdraw') await scheduleRolesApi.withdraw(idOf(role));
      else if (kind === 'approve') await scheduleRolesApi.approve(idOf(role), note);
      else await scheduleRolesApi.reject(idOf(role), note);
      setDialog(null);
      await load();
    } catch (e) {
      setDialogError(errMsg(e, "That didn't work. Please try again."));
    } finally {
      setDialogBusy(false);
    }
  };

  const who = (r) => r.userId?.fullName || r.user?.fullName || r.username || 'this student';
  const dialogCfg = !dialog
    ? {}
    : {
        withdraw: {
          title:
            dialog.role.status === 'pending'
              ? 'Cancel this request?'
              : 'Step down from this role?',
          text:
            dialog.role.status === 'pending'
              ? 'Your request will be withdrawn. You can send a new one any time.'
              : 'You will lose access to create and publish schedules for this role. You can request it again later.',
          confirmLabel: dialog.role.status === 'pending' ? 'Cancel request' : 'Step down',
          cancelLabel: 'Keep it',
          tone: 'danger',
        },
        approve: {
          title: 'Approve this request?',
          text: `${who(dialog.role)} will become ${
            roleName[dialog.role.role] || dialog.role.role
          } for ${scopeOf(dialog.role) || 'their college'}.`,
          noteLabel: 'Note for the student (optional)',
          confirmLabel: 'Approve',
        },
        reject: {
          title: 'Reject this request?',
          text: `${who(dialog.role)} will be told their request was rejected.`,
          noteLabel: 'Reason (optional)',
          notePlaceholder: 'For example: please ask your class teacher to confirm',
          confirmLabel: 'Reject',
          tone: 'danger',
        },
      }[dialog.kind];

  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({});
  const [groups, setGroups] = useState([]);
  const [newInitial, setNewInitial] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [existingId, setExistingId] = useState('');

  const openNew = () => {
    const base = approvedRoles.find((r) => r.role === 'cr') || approvedRoles[0] || {};
    const f = {
      college: base.college || user?.college || '',
      academicYear: '',
      semesterLabel: '',
      branch: pickOption(BRANCHES, base.branch || user?.branch),
      section: pickOption(SECTIONS, base.section || user?.section),
      semesterStart: '',
      semesterEnd: '',
    };
    setForm(f);
    setGroups([]);
    setNewInitial(JSON.stringify({ f, g: [] }));
    setErrors({});
    setFormError('');
    setExistingId('');
    setNewOpen(true);
  };

  const setF = (k) => (v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined }));
    setExistingId('');
  };

  const setStart = (v) => {
    setForm((f) => ({
      ...f,
      semesterStart: v,
      semesterEnd: f.semesterEnd && f.semesterEnd < v ? v : f.semesterEnd,
    }));
    setErrors((x) => ({ ...x, semesterStart: undefined, semesterEnd: undefined }));
  };

  const newDirty = newOpen && JSON.stringify({ f: form, g: groups }) !== newInitial;

  const duplicate = useMemo(() => {
    if (!newOpen || !form.academicYear || !form.semesterLabel || !form.branch || !form.section) {
      return null;
    }
    const sem = semesterNumberOf({ semesterLabel: form.semesterLabel });
    return (
      schedules.find(
        (s) =>
          s.status !== 'archived' &&
          norm(s.academicYear) === norm(form.academicYear) &&
          semesterNumberOf(s) === sem &&
          norm(s.branch) === norm(form.branch) &&
          norm(s.section) === norm(form.section)
      ) || null
    );
  }, [newOpen, form.academicYear, form.semesterLabel, form.branch, form.section, schedules]);

  const createSchedule = async () => {
    if (saving) return;
    const errs = {};
    const labels = {
      college: 'college',
      academicYear: 'academic year',
      semesterLabel: 'semester',
      branch: 'branch',
      section: 'section',
    };
    Object.entries(labels).forEach(([k, l]) => {
      if (!(form[k] || '').trim()) errs[k] = `${k === 'college' ? 'Enter' : 'Choose'} the ${l}.`;
    });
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
    if (duplicate) {
      setFormError(
        'This class already has a schedule for that semester. Open it instead of creating a second one.'
      );
      return;
    }

    const { groups: cleaned, error: groupError } = cleanGroups(groups);
    if (groupError) return setFormError(groupError);

    setSaving(true);
    setFormError('');
    setExistingId('');
    try {
      await officialSchedulesApi.create({
        ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])),
        groups: cleaned,
      });
      setNewOpen(false);
      await load();
    } catch (err) {
      const details = Array.isArray(err?.response?.data?.errors) ? err.response.data.errors : [];
      const found = details.find((d) => typeof d === 'string' && d.startsWith(EXISTING_PREFIX));
      if (found) {
        setExistingId(found.slice(EXISTING_PREFIX.length));
        setFormError(err.response.data.message || 'This class already has a schedule.');
      } else {
        setFormError(
          errMsg(err, "We couldn't create the schedule. Please check the details and try again.")
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const live = schedules.filter((s) => s.status === 'published').length;
  const drafts = schedules.filter((s) => s.status === 'draft').length;
  const archivedCount = schedules.filter((s) => s.status === 'archived').length;
  const notArchived = schedules.length - archivedCount;

  const semesterOptions = useMemo(() => {
    const nums = new Set();
    (schedules || []).forEach((s) => {
      const n = semesterNumberOf(s);
      if (n !== null) nums.add(n);
    });
    return [...nums].sort((a, b) => b - a);
  }, [schedules]);

  const view = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = schedules.filter((s) => {
      if (statusFilter === 'archived' ? s.status !== 'archived' : s.status === 'archived') {
        return false;
      }
      if (statusFilter !== 'all' && statusFilter !== 'archived' && s.status !== statusFilter) {
        return false;
      }
      if (ownerFilter === 'mine' && !s.mine) return false;
      if (ownerFilter === 'others' && s.mine) return false;
      if (semFilter !== 'all' && semesterNumberOf(s) !== Number(semFilter)) return false;
      if (needle) {
        const hay = [s.branch, s.section, s.semesterLabel, s.academicYear, s.college, s.createdByName]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    const byUpdated = (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
    const sorters = {
      updated: byUpdated,
      semester: (a, b) =>
        (semesterNumberOf(b) ?? -1) - (semesterNumberOf(a) ?? -1) || byUpdated(a, b),
      students: (a, b) => (b.students || 0) - (a.students || 0) || byUpdated(a, b),
      name: (a, b) =>
        `${a.branch} ${a.section}`.localeCompare(`${b.branch} ${b.section}`) || byUpdated(a, b),
    };
    return [...list].sort(sorters[sort] || byUpdated);
  }, [schedules, q, statusFilter, ownerFilter, semFilter, sort]);

  const filtersActive =
    q.trim() || statusFilter !== 'all' || ownerFilter !== 'all' || semFilter !== 'all';
  const clearFilters = () => {
    setQ('');
    setStatusFilter('all');
    setOwnerFilter('all');
    setSemFilter('all');
  };

  const statusCount = (key) => {
    if (key === 'all') return notArchived;
    if (key === 'published') return live;
    if (key === 'draft') return drafts;
    return archivedCount;
  };

  if (loading) {
    return <PageSpinner label="Opening CR Studio" sub="Loading your roles and official schedules…" />;
  }

  const requestsCard = isAdmin ? (
    <Card style={styles.card}>
      <SectionTitle
        icon={Inbox}
        title="Role requests"
        text="Approve only people you know."
        colors={colors}
        action={
          <Button size="sm" variant="glass" onPress={load}>
            Refresh
          </Button>
        }
      />
      {reqLoadError ? <Alert type="error" style={{ marginBottom: 10 }}>{reqLoadError}</Alert> : null}
      {requests.length === 0 ? (
        !reqLoadError ? (
          <View style={[styles.emptyReqBox, { backgroundColor: colors.inset }]}>
            <Text style={{ color: colors.muted, fontSize: 13.5 }}>
              No requests are waiting for review.
            </Text>
          </View>
        ) : null
      ) : (
        <View style={{ gap: 10 }}>
          {requests.map((r) => (
            <View key={idOf(r)} style={[styles.reqRow, { backgroundColor: colors.inset }]}>
              <Text style={[styles.reqTitle, { color: colors.ink }]}>
                {who(r)}{' '}
                <Text style={{ fontWeight: '400', color: colors.muted }}>wants to be</Text>{' '}
                {roleName[r.role] || r.role}
              </Text>
              <Text style={[styles.reqScope, { color: colors.muted }]}>{scopeOf(r)}</Text>
              {r.requestNote ? (
                <View
                  style={[
                    styles.reqNoteBox,
                    { backgroundColor: colors.surface, borderColor: colors.lineSoft },
                  ]}
                >
                  <Text style={[styles.reqNoteText, { color: colors.body }]}>
                    “{r.requestNote}”
                  </Text>
                </View>
              ) : null}
              <View style={styles.reqActions}>
                <Button size="sm" onPress={() => openDialog('approve', r)} style={{ flex: 1 }}>
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="glass"
                  onPress={() => openDialog('reject', r)}
                  style={{ flex: 1 }}
                >
                  Reject
                </Button>
              </View>
            </View>
          ))}
        </View>
      )}
    </Card>
  ) : null;

  return (
    <View style={styles.page}>
      <View style={styles.header}>
        <View style={styles.hdrLeft}>
          <Text style={[styles.title, { color: colors.ink }]}>CR Studio</Text>
          {canManage ? (
            <View style={styles.chipsWrap}>
              <StatChip dotColor={colors.okSolid} value={live} label="Live" colors={colors} />
              <StatChip dotColor={colors.warnSolid} value={drafts} label="Drafts" colors={colors} />
              {isAdmin ? (
                <StatChip
                  dotColor={colors.accent}
                  value={requests.length}
                  label="Requests"
                  colors={colors}
                />
              ) : (
                <StatChip
                  dotColor={colors.faint}
                  value={archivedCount}
                  label="Archived"
                  colors={colors}
                />
              )}
            </View>
          ) : null}
        </View>
        {canManage ? (
          <View style={styles.hdrActions}>
            <Button variant="glass" size="sm" onPress={refresh} disabled={refreshing}>
              <RefreshCw size={15} color={colors.ink} />
            </Button>
            <Button size="sm" onPress={openNew}>
              <Plus size={15} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>New schedule</Text>
            </Button>
          </View>
        ) : null}
      </View>

      {error ? <Alert type="error" style={{ marginBottom: 12 }}>{error}</Alert> : null}

      <View style={{ gap: 14 }}>
        {(requests.length > 0 || Boolean(reqLoadError)) ? requestsCard : null}

        {canManage ? (
          schedules.length === 0 ? (
            error ? (
              <Button variant="glass" onPress={refresh} disabled={refreshing}>
                <RefreshCw size={15} color={colors.ink} />
                <Text style={{ color: colors.ink, fontWeight: '600' }}>Try again</Text>
              </Button>
            ) : (
              <EmptyState
                title="No official schedules yet"
                text="Create a draft, add your subjects and weekly classes, then publish it so your class can join."
                action={
                  <Button onPress={openNew}>
                    <Plus size={15} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>New schedule</Text>
                  </Button>
                }
              />
            )
          ) : (
            <View style={{ gap: 12 }}>
              <Card style={styles.filterCard}>
                <View
                  style={[
                    styles.searchBox,
                    { backgroundColor: colors.surface, borderColor: colors.line },
                  ]}
                >
                  <Search size={16} color={colors.faint} />
                  <TextInput
                    value={q}
                    onChangeText={setQ}
                    placeholder="Search branch, section, semester or creator"
                    placeholderTextColor={colors.faint}
                    style={[styles.searchInput, { color: colors.ink }]}
                  />
                </View>

                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Field as="select" value={semFilter} onChangeText={setSemFilter}>
                      <option value="all">All semesters</option>
                      {semesterOptions.map((n) => (
                        <option key={n} value={String(n)}>
                          Semester {n}
                        </option>
                      ))}
                    </Field>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field as="select" value={sort} onChangeText={setSort}>
                      {SORTS.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </Field>
                  </View>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsScroll}
                >
                  {STATUS_FILTERS.map((f) => (
                    <FilterChip
                      key={f.key}
                      active={statusFilter === f.key}
                      onPress={() => setStatusFilter(f.key)}
                      count={statusCount(f.key)}
                      colors={colors}
                    >
                      {f.label}
                    </FilterChip>
                  ))}
                  <View style={[styles.vDivider, { backgroundColor: colors.line }]} />
                  {OWNER_FILTERS.map((f) => (
                    <FilterChip
                      key={f.key}
                      active={ownerFilter === f.key}
                      onPress={() => setOwnerFilter(f.key)}
                      colors={colors}
                    >
                      {f.label}
                    </FilterChip>
                  ))}
                </ScrollView>
              </Card>

              <View style={styles.showingRow}>
                <Text style={[styles.showingText, { color: colors.muted }]}>
                  Showing {view.length} of {statusFilter === 'archived' ? archivedCount : notArchived}
                </Text>
                {filtersActive ? (
                  <TouchableOpacity onPress={clearFilters} style={styles.clearBtn}>
                    <X size={13} color={colors.accent} />
                    <Text style={[styles.clearText, { color: colors.accent }]}>Clear filters</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {view.length === 0 ? (
                <View style={[styles.emptyReqBox, { backgroundColor: colors.inset }]}>
                  <Text style={{ color: colors.muted, fontSize: 13.5 }}>
                    No schedules match these filters.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 12 }}>
                  {view.map((s) => {
                    const sid = idOf(s);
                    const counts = s.counts || {};
                    const barColor =
                      s.status === 'published'
                        ? colors.okSolid
                        : s.status === 'draft'
                        ? colors.warnSolid
                        : colors.lineStrong;
                    return (
                      <Link key={sid} to={`/cr-studio/${sid}`}>
                        <Card style={styles.schedCard}>
                          <View style={[styles.schedBar, { backgroundColor: barColor }]} />
                          <View style={styles.schedInner}>
                            <View style={styles.schedTop}>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={[styles.schedName, { color: colors.ink }]}>
                                  {[s.branch, s.section && `Section ${s.section}`]
                                    .filter(Boolean)
                                    .join(' ') || 'Schedule'}
                                </Text>
                                <Text style={[styles.schedSub, { color: colors.body }]}>
                                  {[s.semesterLabel, s.academicYear].filter(Boolean).join(' · ')}
                                </Text>
                                <Text style={[styles.schedCollege, { color: colors.muted }]}>
                                  {s.college}
                                </Text>
                              </View>
                              <Badge tone={schedTone[s.status] || 'neutral'}>
                                {schedLabel[s.status] || s.status}
                              </Badge>
                            </View>

                            <View style={styles.creatorRow}>
                              <User size={13} color={colors.muted} />
                              {s.mine ? (
                                <Text style={[styles.creatorMine, { color: colors.accent }]}>
                                  Created by you
                                </Text>
                              ) : (
                                <Text style={[styles.creatorOther, { color: colors.muted }]} numberOfLines={1}>
                                  Created by {s.createdByName || 'a classmate CR'}
                                </Text>
                              )}
                            </View>

                            <View style={[styles.countsGrid, { backgroundColor: colors.inset }]}>
                              <Count icon={BookOpen} value={counts.subjects ?? 0} label="subjects" colors={colors} />
                              <Count icon={CalendarClock} value={counts.rules ?? 0} label="weekly classes" colors={colors} />
                              <Count icon={CalendarRange} value={counts.items ?? 0} label="calendar items" colors={colors} />
                              <Count icon={Users} value={s.students ?? 0} label="students joined" colors={colors} />
                            </View>

                            <View style={styles.dateRow}>
                              <CalendarRange size={14} color={colors.muted} />
                              <Text style={[styles.dateText, { color: colors.muted }]}>
                                {fmtDate(s.semesterStart)} to {fmtDate(s.semesterEnd)}
                              </Text>
                            </View>

                            <View style={{ marginTop: 10 }}>
                              <SemesterMeter start={s.semesterStart} end={s.semesterEnd} />
                            </View>

                            <View style={styles.openRow}>
                              <Text style={[styles.openText, { color: colors.accent }]}>
                                Open schedule
                              </Text>
                              <ChevronRight size={15} color={colors.accent} />
                            </View>
                          </View>
                        </Card>
                      </Link>
                    );
                  })}
                </View>
              )}
            </View>
          )
        ) : null}

        {!canManage ? (
          <Card style={styles.card}>
            <SectionTitle
              title="How it works"
              text="Three steps to publish a schedule for your class."
              colors={colors}
              action={
                !hasPending ? (
                  <Button size="sm" onPress={openReq}>
                    <Sparkles size={14} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>
                      Request a role
                    </Text>
                  </Button>
                ) : null
              }
            />
            <View style={{ gap: 10 }}>
              {STEPS.map(({ icon: Icon, title, text }, i) => (
                <View key={title} style={[styles.howStep, { backgroundColor: colors.inset }]}>
                  <View style={styles.howStepTop}>
                    <View style={[styles.howNum, { backgroundColor: colors.accent }]}>
                      <Text style={styles.howNumText}>{i + 1}</Text>
                    </View>
                    <Icon size={17} color={colors.accent} />
                  </View>
                  <Text style={[styles.howTitle, { color: colors.ink }]}>{title}</Text>
                  <Text style={[styles.howText, { color: colors.muted }]}>{text}</Text>
                </View>
              ))}
            </View>
            {hasPending ? (
              <Alert type="info" style={{ marginTop: 12 }}>
                Your request is with a college admin. You can create schedules as soon as it is approved.
              </Alert>
            ) : null}
          </Card>
        ) : null}

        <Card style={styles.card}>
          <SectionTitle
            icon={ShieldCheck}
            title="Your roles"
            colors={colors}
            action={
              canManage ? (
                <Button size="sm" variant="glass" onPress={openReq}>
                  Request another role
                </Button>
              ) : null
            }
          />
          {roles.length === 0 ? (
            <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>
              You are a regular student right now. Use “Request a role” if you are your class's CR.
            </Text>
          ) : (
            <View style={{ gap: 10 }}>
              {roles.map((r) => {
                const RoleIcon = r.role === 'admin' ? ShieldCheck : Users;
                return (
                  <View key={idOf(r)} style={[styles.roleRow, { backgroundColor: colors.inset }]}>
                    <View style={[styles.roleIconBox, { backgroundColor: colors.brandBg }]}>
                      <RoleIcon size={18} color={colors.accent} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.roleBadges}>
                        <Text style={[styles.roleTitle, { color: colors.ink }]}>
                          {roleName[r.role] || r.role}
                        </Text>
                        <Badge tone={roleTone[r.status] || 'neutral'}>
                          {statusLabel[r.status] || r.status}
                        </Badge>
                      </View>
                      <Text style={[styles.roleScope, { color: colors.muted }]}>{scopeOf(r)}</Text>
                    </View>
                    {(r.status === 'pending' || isApproved(r)) ? (
                      <Button size="sm" variant="ghost" onPress={() => openDialog('withdraw', r)}>
                        {r.status === 'pending' ? 'Cancel request' : 'Step down'}
                      </Button>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
        </Card>

        {requests.length === 0 && !reqLoadError ? requestsCard : null}
      </View>

      <FormModal
        open={reqOpen}
        onClose={() => setReqOpen(false)}
        title="Request a role"
        onSubmit={submitReq}
        submitLabel="Send request"
        saving={reqBusy}
        dirty={reqOpen && JSON.stringify(req) !== reqInitial}
        error={reqError}
      >
        <Field as="select" label="Role" value={req.role} onChangeText={setR('role')}>
          <option value="cr">Class Representative (one branch and section)</option>
          <option value="admin">College Admin (whole college)</option>
        </Field>
        <Field
          label="College"
          value={req.college}
          onChangeText={setR('college')}
          error={reqErrors.college}
        />
        {req.role === 'cr' ? (
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Choice
                label="Branch"
                value={req.branch}
                options={withCurrent(BRANCHES, req.branch)}
                onChange={setR('branch')}
                error={reqErrors.branch}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Choice
                label="Section"
                value={req.section}
                options={withCurrent(SECTIONS, req.section)}
                onChange={setR('section')}
                error={reqErrors.section}
              />
            </View>
          </View>
        ) : null}
        <Field
          label="Note for the reviewer (optional)"
          hint="Helps the admin trust your request, for example who elected you."
          value={req.requestNote}
          onChangeText={setR('requestNote')}
          placeholder="Elected CR for CSE-A"
        />
      </FormModal>

      <FormModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="New official schedule"
        onSubmit={createSchedule}
        submitLabel="Create draft"
        saving={saving}
        dirty={newDirty}
        error={formError}
      >
        <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.muted }}>
          This creates a draft. Students can't see it until you add your classes and publish.
        </Text>

        {duplicate || existingId ? (
          <Alert type="warning">
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.warnFg, fontSize: 13, lineHeight: 18 }}>
                This class already has a schedule for that semester
                {duplicate && !existingId && duplicate.createdByName && !duplicate.mine
                  ? `, created by ${duplicate.createdByName}`
                  : ''}
                . Open it and add your changes there instead of creating a second one.
              </Text>
              <Link
                to={`/cr-studio/${existingId || idOf(duplicate)}`}
                onPress={() => setNewOpen(false)}
              >
                <Text
                  style={{
                    color: colors.accent,
                    fontSize: 13.5,
                    fontWeight: '700',
                    textDecorationLine: 'underline',
                  }}
                >
                  Open existing schedule
                </Text>
              </Link>
            </View>
          </Alert>
        ) : null}

        <Field
          label="College"
          value={form.college || ''}
          onChangeText={setF('college')}
          error={errors.college}
        />

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Choice
              label="Academic year"
              value={form.academicYear || ''}
              options={withCurrent(academicYearOptions(), form.academicYear)}
              onChange={setF('academicYear')}
              error={errors.academicYear}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Choice
              label="Semester"
              value={form.semesterLabel || ''}
              options={withCurrent(SEMESTERS, form.semesterLabel)}
              onChange={setF('semesterLabel')}
              error={errors.semesterLabel}
            />
          </View>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Choice
              label="Branch"
              value={form.branch || ''}
              options={withCurrent(BRANCHES, form.branch)}
              onChange={setF('branch')}
              error={errors.branch}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Choice
              label="Section"
              value={form.section || ''}
              options={withCurrent(SECTIONS, form.section)}
              onChange={setF('section')}
              error={errors.section}
            />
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

        <Text style={{ fontSize: 12.5, color: colors.muted }}>
          Students find your schedule by matching these four values, so they must be the same ones they choose in their setup.
        </Text>

        <GroupsEditor groups={groups} setGroups={setGroups} />
      </FormModal>

      <ActionDialog
        open={Boolean(dialog)}
        title={dialogCfg.title}
        noteLabel={dialogCfg.noteLabel}
        notePlaceholder={dialogCfg.notePlaceholder}
        confirmLabel={dialogCfg.confirmLabel}
        cancelLabel={dialogCfg.cancelLabel}
        tone={dialogCfg.tone}
        busy={dialogBusy}
        error={dialogError}
        onConfirm={runDialog}
        onClose={() => setDialog(null)}
      >
        {dialogCfg.text}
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
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  hdrLeft: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  chipNum: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  chipLbl: {
    fontSize: 12.5,
  },
  hdrActions: {
    flexDirection: 'row',
    gap: 8,
  },
  card: {
    padding: 16,
  },
  secHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  secTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  secTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  secSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  emptyReqBox: {
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  reqRow: {
    borderRadius: 12,
    padding: 14,
  },
  reqTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  reqScope: {
    fontSize: 12.5,
    marginTop: 2,
  },
  reqNoteBox: {
    marginTop: 8,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  reqNoteText: {
    fontSize: 13,
  },
  reqActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  filterCard: {
    padding: 12,
    gap: 10,
  },
  searchBox: {
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  chipsScroll: {
    gap: 8,
    alignItems: 'center',
    paddingVertical: 2,
  },
  filterChip: {
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  vDivider: {
    width: 1,
    height: 20,
  },
  showingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
  },
  showingText: {
    fontSize: 12.5,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  clearText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  schedCard: {
    padding: 0,
    overflow: 'hidden',
  },
  schedBar: {
    height: 4,
    width: '100%',
  },
  schedInner: {
    padding: 16,
  },
  schedTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  schedName: {
    fontSize: 17,
    fontWeight: '700',
  },
  schedSub: {
    fontSize: 13.5,
    marginTop: 2,
  },
  schedCollege: {
    fontSize: 12.5,
    marginTop: 2,
  },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  creatorMine: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  creatorOther: {
    fontSize: 12.5,
    flex: 1,
  },
  countsGrid: {
    marginTop: 12,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  countCell: {
    width: '47%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  countVal: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  countLbl: {
    fontSize: 12,
    flexShrink: 1,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  dateText: {
    fontSize: 12.5,
  },
  openRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 12,
  },
  openText: {
    fontSize: 13,
    fontWeight: '600',
  },
  howStep: {
    borderRadius: 12,
    padding: 14,
  },
  howStepTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  howNum: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  howNumText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  howTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    marginTop: 10,
  },
  howText: {
    fontSize: 13,
    marginTop: 3,
    lineHeight: 18,
  },
  roleRow: {
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  roleIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  roleTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  roleScope: {
    fontSize: 12.5,
    marginTop: 2,
  },
});

export default CRStudio;
