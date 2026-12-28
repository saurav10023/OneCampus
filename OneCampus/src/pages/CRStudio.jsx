import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { ChevronDown, ChevronRight, Layers, Plus, RefreshCw, Search, ShieldCheck, SlidersHorizontal, Sparkles, Users, X } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, useNavigate, useSearchParams } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { officialSchedulesApi, scheduleRolesApi, errMsg } from '@/api/endpoints';
import { getCached, hydratePersistedValue, isSameSnapshot, setCached } from '@/lib/appCache';
import { isNetworkOfflineError } from '@/lib/offlineQueue';
import { isScheduleEnded } from '@/lib/dates';
import { cleanGroups } from '@/lib/groups';
import { Alert, Badge, Button, EmptyState, Field, PageSpinner, fmtDate } from '@/components/Ui';
import SyncStatusPill from '@/components/SyncStatusPill';
import { FormModal } from '@/components/FormKit';
import ActionDialog from '@/components/ActionDialog';
import GroupsEditor from '@/components/GroupsEditor';
import OfficialScheduleEndedPrompt from '@/components/OfficialScheduleEndedPrompt';
import SemesterMeter from '@/components/SemesterMeter';
import Choice from '@/components/Choice';
import { BRANCHES, SECTIONS, SECTION_HINT, SEMESTERS, academicYearOptions, pickOption, withCurrent } from '@/lib/academic';
import { useThemeTokens } from '@/styles/darkTheme';

/* ───── Liquid Glass ───── */
const HAIR = StyleSheet.hairlineWidth;
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';
const rgba = (c, a, fb) => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fb;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const surface = (colors, dark, pressed) => ({
  borderWidth: 1,
  backgroundColor: dark ? (pressed ? colors?.hover || '#141A28' : colors?.inset || '#0C1018') : pressed ? colors.inset : colors.surface,
  borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.line,
  ...(dark ? { borderTopColor: 'rgba(255,255,255,0.16)' } : {}),
});
// Selected state: neutral in dark mode, soft accent in light mode.
const tint = (c, dark, pressed) =>
  dark
    ? { ...surface(null, true, pressed), backgroundColor: pressed ? '#1B2336' : '#141A28', borderTopColor: 'rgba(255,255,255,0.28)' }
    : { borderWidth: HAIR, backgroundColor: rgba(c, pressed ? 0.15 : 0.08, '#F1F5F9'), borderColor: rgba(c, 0.24, '#CBD5E1') };
const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View
      style={[
        {
          borderWidth: dark ? 1 : HAIR,
          backgroundColor: dark ? colors.cardSurface || '#0D1017' : colors.surface,
          borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.line,
        },
        dark && { borderTopColor: 'rgba(255,255,255,0.18)' },
        style,
        { borderRadius: 22, overflow: 'hidden' },
      ]}
    >
      {children}
    </View>
  );
};

/* ───── constants & helpers ───── */
const roleTone = { approved: 'green', active: 'green', pending: 'amber', rejected: 'red', revoked: 'red', withdrawn: 'neutral' };
const statusLabel = { approved: 'Approved', active: 'Approved', pending: 'Awaiting review', rejected: 'Rejected', revoked: 'Removed', withdrawn: 'Withdrawn' };
const roleName = { cr: 'Class Representative', admin: 'College Admin' };
const schedTone = { published: 'green', draft: 'amber', archived: 'neutral' };
const schedLabel = { published: 'Live', draft: 'Draft', archived: 'Archived' };
const isApproved = (r) => r.status === 'approved' || r.status === 'active';
const idOf = (x) => x?._id || x?.id;
const scopeOf = (r) => [r.college, r.branch, r.section && `Section ${r.section}`].filter(Boolean).join(' · ');
const asList = (d) => (Array.isArray(d) ? d : d?.requests || d?.items || d?.roles || []);
const norm = (v) => String(v || '').trim().toLowerCase();
const semOf = (s) => {
  if (Number.isFinite(s?.semesterNumber)) return s.semesterNumber;
  const m = String(s?.semesterLabel || '').match(/\d+/);
  return m ? Number(m[0]) : null;
};
const EXISTING = 'existingScheduleId:';
const STEPS = ['Request your role with college, branch and section.', "An admin checks that you are your class's CR.", 'Publish your schedule so students stay in sync.'];
const OWNERS = [['all', 'Everyone'], ['mine', 'Mine'], ['others', 'Classmates']];
const SORTS = [['updated', 'Recent'], ['semester', 'Semester'], ['students', 'Students'], ['name', 'Branch']];
const GROUP_BYS = [['semester', 'By semester'], ['branch', 'By branch'], ['none', 'Flat list']];
const VALID_STATUSES = new Set(['all', 'published', 'draft', 'archived']);
const CR_BUNDLE_CACHE_KEY = 'crStudio:bundle';
const blankReq = { college: '', role: 'cr', branch: '', section: '', requestNote: '' };

/* ───── small pieces ───── */
const IconBtn = ({ icon: Icon, label, onPress, active, disabled }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [st.iconBtn, active ? tint(colors.accent, dark, pressed) : surface(colors, dark, pressed), disabled && st.dim]}>
      <Icon size={16} color={active && !dark ? colors.accent : colors.ink} />
    </Pressable>
  );
};
const Chips = ({ items, value, onChange }) => {
  const { colors, dark } = useThemeTokens();
  const solid = dark ? SOLID : colors.accent;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
      {items.map(([key, label]) => {
        const on = value === key;
        return (
          <Pressable key={key} onPress={() => onChange(key)} hitSlop={4} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={[st.chip, surface(colors, dark), on && { backgroundColor: solid, borderColor: solid, borderTopColor: solid }]}>
            <Text style={[st.chipText, { color: on ? (dark ? ON_SOLID : '#FFFFFF') : colors.body }]}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
};
const Primary = ({ icon: Icon, label, onPress, style }) => {
  const { colors, dark } = useThemeTokens();
  const fg = dark ? ON_SOLID : '#FFFFFF';
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => [st.primary, { backgroundColor: dark ? SOLID : colors.accent, opacity: pressed ? 0.85 : 1 }, style]}>
      {Icon ? <Icon size={14} color={fg} /> : null}
      <Text style={[st.link, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

/* ───── screen ───── */
const CRStudio = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const wantedStatus = searchParams.get('status');
  const wantedAction = searchParams.get('action');
  const { colors, dark } = useThemeTokens();

  const cachedBundle = useMemo(() => getCached(CR_BUNDLE_CACHE_KEY)?.value || null, []);
  const [roles, setRoles] = useState(() => cachedBundle?.roles || []);
  const [schedules, setSchedules] = useState(() => cachedBundle?.schedules || []);
  const [requests, setRequests] = useState(() => cachedBundle?.requests || []);
  const hasBundleRef = useRef(Boolean(cachedBundle));
  hasBundleRef.current = Boolean(cachedBundle || roles.length || schedules.length);
  const [reqLoadError, setReqLoadError] = useState('');
  const [loading, setLoading] = useState(() => !cachedBundle);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [archivedLoaded, setArchivedLoaded] = useState(false);
  const [archivedLoading, setArchivedLoading] = useState(false);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState(VALID_STATUSES.has(wantedStatus) ? wantedStatus : 'all');
  const [owner, setOwner] = useState('all');
  const [sem, setSem] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [groupBy, setGroupBy] = useState('semester');
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [sort, setSort] = useState('updated');
  const [showFilters, setShowFilters] = useState(false);
  const [showRoles, setShowRoles] = useState(false);
  const archivedLoadedRef = useRef(false);

  const approved = roles.filter(isApproved);
  const isAdmin = approved.some((r) => r.role === 'admin') || user?.role === 'admin';
  const hasAccountCr = user?.role === 'cr' && Boolean(user?.branch && user?.section);
  const canManage = approved.length > 0 || isAdmin || hasAccountCr;
  const hasPending = roles.some((r) => r.status === 'pending');

  const mergeSchedules = useCallback((prev, incoming, replaceActive = false) => {
    const base = replaceActive ? prev.filter((s) => s.status === 'archived') : prev;
    const map = new Map(base.map((s) => [String(idOf(s)), s]));
    (incoming || []).forEach((s) => map.set(String(idOf(s)), s));
    return [...map.values()];
  }, []);

  const loadArchived = useCallback(async (force = false) => {
    if (!force && archivedLoadedRef.current) return;
    setArchivedLoading(true);
    try {
      const arc = await officialSchedulesApi.list({ status: 'archived' });
      archivedLoadedRef.current = true;
      setArchivedLoaded(true);
      setSchedules((prev) => mergeSchedules(prev, arc, false));
    } catch {
      setError("Archived schedules couldn't be loaded. Your live and draft schedules are shown.");
    } finally {
      setArchivedLoading(false);
    }
  }, [mergeSchedules]);

  const load = useCallback(async (includeArchived = false) => {
    setError('');
    let hydrated = hasBundleRef.current;
    if (!hydrated) {
      const persisted = await hydratePersistedValue(CR_BUNDLE_CACHE_KEY);
      if (persisted) {
        hydrated = true;
        hasBundleRef.current = true;
        if (persisted.roles) setRoles((prev) => (isSameSnapshot(prev, persisted.roles) ? prev : persisted.roles));
        if (persisted.schedules) setSchedules((prev) => (isSameSnapshot(prev, persisted.schedules) ? prev : persisted.schedules));
        if (persisted.requests) setRequests((prev) => (isSameSnapshot(prev, persisted.requests) ? prev : persisted.requests));
        setLoading(false);
      }
    }
    setSyncing(true);
    try {
      const accountAdmin = user?.role === 'admin';
      const accountCr = user?.role === 'cr' && Boolean(user?.branch && user?.section);
      const rolesPromise = scheduleRolesApi.mine();
      const activePromise = accountAdmin || accountCr ? officialSchedulesApi.list() : null;
      const reqPromise = accountAdmin ? scheduleRolesApi.requests({ status: 'pending' }).catch((e) => ({ __err: e })) : null;

      const r = await rolesPromise;
      setOffline(false);
      setRoles((prev) => (isSameSnapshot(prev, r) ? prev : r));
      const ok = r.filter(isApproved);
      const admin = ok.some((x) => x.role === 'admin') || accountAdmin;
      const crOrAdmin = ok.length > 0 || admin || accountCr;

      let activeList = [];
      if (crOrAdmin) {
        try {
          activeList = activePromise ? await activePromise : await officialSchedulesApi.list();
        } catch (e) {
          if (isNetworkOfflineError(e)) setOffline(true);
          if (!hasBundleRef.current) {
            setSchedules([]);
            setError(errMsg(e, "We couldn't load your schedules. Please refresh and try again."));
          }
          activeList = null;
        }
      }

      let nextSchedules = [];
      if (Array.isArray(activeList)) {
        setSchedules((prev) => {
          nextSchedules = mergeSchedules(prev, activeList, true);
          return isSameSnapshot(prev, nextSchedules) ? prev : nextSchedules;
        });
      }

      let list = [];
      let listError = '';
      if (admin) {
        try {
          const rawReq = reqPromise ? await reqPromise : await scheduleRolesApi.requests({ status: 'pending' });
          if (rawReq?.__err) throw rawReq.__err;
          list = asList(rawReq);
        } catch (e) {
          if (!hasBundleRef.current) listError = errMsg(e, 'Could not load role requests.');
        }
      }
      setRequests((prev) => (isSameSnapshot(prev, list) ? prev : list));
      setReqLoadError(listError);

      if (Array.isArray(activeList)) {
        hasBundleRef.current = true;
        setCached(CR_BUNDLE_CACHE_KEY, { roles: r, schedules: activeList, requests: list }, { persist: true });
      }
      if (includeArchived || archivedLoadedRef.current) {
        await loadArchived(true);
      }
    } catch (e) {
      if (isNetworkOfflineError(e)) setOffline(true);
      if (!hydrated && !hasBundleRef.current) {
        setError(errMsg(e, "We couldn't load your roles. Please refresh and try again."));
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [user?.branch, user?.role, user?.section, mergeSchedules, loadArchived]);

  useFocusEffect(
    useCallback(() => {
      const id = requestAnimationFrame(() => load(statusFilter === 'archived'));
      return () => cancelAnimationFrame(id);
    }, [load, statusFilter])
  );
  usePullToRefresh(() => load(statusFilter === 'archived'));
  const refresh = async () => {
    setRefreshing(true);
    await load(statusFilter === 'archived');
    setRefreshing(false);
  };

  useEffect(() => {
    if (VALID_STATUSES.has(wantedStatus)) {
      setStatusFilter(wantedStatus);
      if (wantedStatus === 'archived' && canManage && !archivedLoaded) {
        loadArchived(false);
      }
    }
  }, [wantedStatus, canManage, archivedLoaded, loadArchived]);

  const selectStatus = (next) => {
    setStatusFilter(next);
    if (next === 'archived' && canManage && !archivedLoaded) {
      loadArchived(false);
    }
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      if (next === 'all') p.delete('status');
      else p.set('status', next);
      return p;
    }, { replace: true });
  };

  /* role request */
  const [reqOpen, setReqOpen] = useState(false);
  const [req, setReq] = useState(blankReq);
  const [reqInitial, setReqInitial] = useState('');
  const [reqErrors, setReqErrors] = useState({});
  const [reqBusy, setReqBusy] = useState(false);
  const [reqError, setReqError] = useState('');

  const openReq = () => {
    const f = { ...blankReq, college: user?.college || '', branch: pickOption(BRANCHES, user?.branch), section: pickOption(SECTIONS, user?.section) };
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
    const cr = req.role === 'cr';
    if (!req.college.trim()) errs.college = 'Enter your college name.';
    if (cr && !req.branch.trim()) errs.branch = 'Choose your branch.';
    if (cr && !req.section.trim()) errs.section = 'Choose your section.';
    setReqErrors(errs);
    if (Object.keys(errs).length) return;
    setReqBusy(true);
    setReqError('');
    try {
      await scheduleRolesApi.request({
        college: req.college.trim().replace(/\s+/g, ' '),
        role: req.role,
        ...(cr ? { branch: req.branch.trim(), section: req.section.trim() } : {}),
        ...(req.requestNote.trim() ? { requestNote: req.requestNote.trim() } : {}),
      });
      setReqOpen(false);
      await load();
    } catch (e) {
      setReqError(errMsg(e, "We couldn't send your request. Please try again."));
    } finally {
      setReqBusy(false);
    }
  };

  /* approve / reject / withdraw */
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
      else await scheduleRolesApi[kind](idOf(role), note);
      setDialog(null);
      await load();
    } catch (e) {
      setDialogError(errMsg(e, "That didn't work. Please try again."));
    } finally {
      setDialogBusy(false);
    }
  };
  const who = (r) => r.userId?.fullName || r.user?.fullName || r.username || 'this student';
  const dialogCfg = () => {
    if (!dialog) return {};
    const { kind, role } = dialog;
    const pending = role.status === 'pending';
    if (kind === 'withdraw')
      return {
        title: pending ? 'Cancel this request?' : 'Step down from this role?',
        text: pending
          ? 'Your request will be withdrawn. You can send a new one any time.'
          : 'You will lose access to create and publish schedules for this role. You can request it again later.',
        confirmLabel: pending ? 'Cancel request' : 'Step down',
        cancelLabel: 'Keep it',
        tone: 'danger',
      };
    if (kind === 'approve')
      return {
        title: 'Approve this request?',
        text: `${who(role)} will become ${roleName[role.role] || role.role} for ${scopeOf(role) || 'their college'}.`,
        noteLabel: 'Note for the student (optional)',
        confirmLabel: 'Approve',
      };
    return {
      title: 'Reject this request?',
      text: `${who(role)} will be told their request was rejected.`,
      noteLabel: 'Reason (optional)',
      notePlaceholder: 'For example: please ask your class teacher to confirm',
      confirmLabel: 'Reject',
      tone: 'danger',
    };
  };
  const cfg = dialogCfg();

  /* new schedule */
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({});
  const [groups, setGroups] = useState([]);
  const [newInitial, setNewInitial] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [existingId, setExistingId] = useState('');

  const openNew = () => {
    const base = approved.find((r) => r.role === 'cr') || approved[0] || {};
    const f = {
      college: base.college || user?.college || '', academicYear: '', semesterLabel: '',
      branch: pickOption(BRANCHES, base.branch || user?.branch), section: pickOption(SECTIONS, base.section || user?.section),
      semesterStart: '', semesterEnd: '',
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
    setForm((f) => ({ ...f, semesterStart: v, semesterEnd: f.semesterEnd && f.semesterEnd < v ? v : f.semesterEnd }));
    setErrors((x) => ({ ...x, semesterStart: undefined, semesterEnd: undefined }));
  };

  const duplicate = useMemo(() => {
    if (!newOpen || !form.academicYear || !form.semesterLabel || !form.branch || !form.section) return null;
    return schedules.find((s) => s.status !== 'archived' && semOf(s) === semOf({ semesterLabel: form.semesterLabel }) &&
      ['academicYear', 'branch', 'section'].every((k) => norm(s[k]) === norm(form[k])));
  }, [newOpen, form, schedules]);

  const createSchedule = async () => {
    if (saving) return;
    const errs = {};
    [['college', 'college'], ['academicYear', 'academic year'], ['semesterLabel', 'semester'], ['branch', 'branch'], ['section', 'section']]
      .forEach(([k, l]) => { if (!(form[k] || '').trim()) errs[k] = `${k === 'college' ? 'Enter' : 'Choose'} the ${l}.`; });
    if (!form.semesterStart) errs.semesterStart = 'Pick the start date.';
    if (!form.semesterEnd) errs.semesterEnd = 'Pick the end date.';
    else if (form.semesterStart && form.semesterEnd < form.semesterStart) errs.semesterEnd = 'Must be on or after the start date.';
    setErrors(errs);
    if (Object.keys(errs).length) return setFormError('Check the highlighted fields.');
    if (duplicate) return setFormError('This class already has a schedule for that semester. Open it instead of creating a second one.');
    const { groups: cleaned, error: groupError } = cleanGroups(groups);
    if (groupError) return setFormError(groupError);
    setSaving(true);
    setFormError('');
    setExistingId('');
    try {
      await officialSchedulesApi.create({ ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])), groups: cleaned });
      setNewOpen(false);
      await load();
    } catch (e) {
      const list = Array.isArray(e?.response?.data?.errors) ? e.response.data.errors : [];
      const found = list.find((d) => typeof d === 'string' && d.startsWith(EXISTING));
      if (found) {
        setExistingId(found.slice(EXISTING.length));
        setFormError(e.response.data.message || 'This class already has a schedule.');
      } else setFormError(errMsg(e, "We couldn't create the schedule. Please check the details and try again."));
    } finally {
      setSaving(false);
    }
  };

  /* quick-archive for ended schedule prompt */
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const openArchivePrompt = (sched) => {
    setArchiveError('');
    setArchiveTarget(sched);
  };
  const runArchivePrompt = async (note) => {
    if (!archiveTarget) return;
    setArchiveBusy(true);
    setArchiveError('');
    try {
      await officialSchedulesApi.archive(idOf(archiveTarget), note);
      setArchiveTarget(null);
      await load(statusFilter === 'archived');
    } catch (e) {
      setArchiveError(errMsg(e, "We couldn't archive this schedule. Please try again."));
    } finally {
      setArchiveBusy(false);
    }
  };

  /* URL ?action=new|request handler */
  useEffect(() => {
    if (loading || !wantedAction) return;
    if (wantedAction === 'new' && canManage) {
      openNew();
    } else if (wantedAction === 'request' && !canManage && !hasPending) {
      openReq();
    } else {
      return;
    }
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.delete('action');
      return p;
    }, { replace: true });
  }, [loading, wantedAction, canManage, hasPending]); // eslint-disable-line react-hooks/exhaustive-deps

  /* derived list */
  const count = (k) => schedules.filter((s) => (k === 'all' ? s.status !== 'archived' : s.status === k)).length;
  const activeSchedules = useMemo(() => schedules.filter((s) => s.status !== 'archived'), [schedules]);
  const totalJoinedStudents = useMemo(
    () => activeSchedules.reduce((sum, s) => sum + (Number(s.students ?? s.counts?.students) || 0), 0),
    [activeSchedules],
  );
  const endedSchedules = useMemo(
    () =>
      activeSchedules.filter((s) =>
        isScheduleEnded({ endDate: s.semesterEnd, timezone: s.timezone, status: s.status }),
      ),
    [activeSchedules],
  );
  const sems = useMemo(() => [...new Set(schedules.map(semOf).filter((n) => n !== null))].sort((a, b) => b - a), [schedules]);
  const branches = useMemo(
    () => [...new Set(schedules.map((s) => String(s.branch || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [schedules],
  );
  const view = useMemo(() => {
    const needle = norm(q);
    const recent = (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
    const sorters = {
      updated: recent,
      semester: (a, b) => (semOf(b) ?? -1) - (semOf(a) ?? -1) || recent(a, b),
      students: (a, b) => ((b.students ?? b.counts?.students ?? 0) - (a.students ?? a.counts?.students ?? 0)) || recent(a, b),
      name: (a, b) => `${a.branch} ${a.section}`.localeCompare(`${b.branch} ${b.section}`) || recent(a, b),
    };
    return schedules
      .filter((s) =>
        (statusFilter === 'all' ? s.status !== 'archived' : s.status === statusFilter) &&
        (owner === 'all' || (owner === 'mine') === Boolean(s.mine)) &&
        (sem === 'all' || semOf(s) === Number(sem)) &&
        (branchFilter === 'all' || String(s.branch || '').trim() === branchFilter) &&
        (!needle || [s.branch, s.section, s.semesterLabel, s.academicYear, s.college, s.createdByName].join(' ').toLowerCase().includes(needle)))
      .sort(sorters[sort] || recent);
  }, [schedules, q, statusFilter, owner, sem, branchFilter, sort]);

  const groupedSections = useMemo(() => {
    if (groupBy === 'none') return [{ key: 'all', title: null, items: view }];
    const map = new Map();
    view.forEach((s) => {
      const key =
        groupBy === 'branch'
          ? String(s.branch || 'Other').trim()
          : [s.semesterLabel, s.academicYear].filter(Boolean).join(' · ') || 'Unspecified semester';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(s);
    });
    const list = [...map.entries()].map(([title, items]) => ({ key: title, title, items }));
    if (groupBy === 'branch') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      list.sort((a, b) => (semOf(b.items[0]) ?? -1) - (semOf(a.items[0]) ?? -1));
    }
    return list;
  }, [view, groupBy]);

  const advanced = [owner !== 'all', sem !== 'all', branchFilter !== 'all', groupBy !== 'semester', sort !== 'updated'].filter(Boolean).length;
  const filtered = q.trim() || statusFilter !== 'all' || owner !== 'all' || sem !== 'all' || branchFilter !== 'all';
  const clearFilters = () => {
    setQ('');
    selectStatus('all');
    setOwner('all');
    setSem('all');
    setBranchFilter('all');
  };
  const toggleGroup = (k) => setCollapsedGroups((prev) => ({ ...prev, [k]: !prev[k] }));
  const expandAll = () => setCollapsedGroups({});
  const collapseAll = () => {
    const next = {};
    groupedSections.forEach((g) => { if (g.title) next[g.key] = true; });
    setCollapsedGroups(next);
  };

  if (loading) return <PageSpinner label="Opening CR Studio" sub="Loading your roles and official schedules…" />;

  const ink = { color: colors.ink };
  const muted = { color: colors.muted };
  const hi = dark ? colors.ink : colors.accent;
  const hasList = canManage && (schedules.length > 0 || statusFilter === 'archived');

  const requestsCard = isAdmin ? (
    <Panel style={st.card}>
      <View style={st.row}>
        <Text style={[st.head, st.flex, ink]}>Role requests {requests.length || ''}</Text>
        <Text style={[st.meta, muted]}>Approve only people you know</Text>
      </View>
      {reqLoadError ? <Alert type="error">{reqLoadError}</Alert> : null}
      {!requests.length && !reqLoadError ? <Text style={[st.meta, muted]}>No requests waiting for review.</Text> : null}
      {requests.map((r) => (
        <View key={idOf(r)} style={[st.item, surface(colors, dark)]}>
          <Text style={[st.name, ink]}>{who(r)}</Text>
          <Text style={[st.meta, muted]}>{roleName[r.role] || r.role} · {scopeOf(r)}</Text>
          {r.requestNote ? <Text style={[st.meta, st.italic, { color: colors.body }]}>“{r.requestNote}”</Text> : null}
          <View style={st.row}>
            <Primary label="Approve" onPress={() => openDialog('approve', r)} style={st.flex} />
            <Button size="sm" variant="glass" onPress={() => openDialog('reject', r)} style={st.flex}>Reject</Button>
          </View>
        </View>
      ))}
    </Panel>
  ) : null;

  const renderSchedule = (s) => {
    const sid = idOf(s);
    const c = s.counts || {};
    const studCount = s.students ?? c.students ?? 0;
    const bar = s.status === 'published' ? colors.okSolid : s.status === 'draft' ? colors.warnSolid : colors.lineStrong;
    return (
      <View key={sid} style={[st.sched, surface(colors, dark)]}>
        <View style={[st.edge, { backgroundColor: bar }]} />
        <Link to={`/cr-studio/${sid}`}>
          <View style={st.schedTop}>
            <View style={st.row}>
              <Text style={[st.name, st.flex, ink]} numberOfLines={1}>
                {[s.branch, s.section && `Section ${s.section}`].filter(Boolean).join(' ') || 'Schedule'}
              </Text>
              <Badge tone={schedTone[s.status] || 'neutral'}>{schedLabel[s.status] || s.status}</Badge>
              <ChevronRight size={15} color={colors.faint} />
            </View>
            <Text style={[st.meta, { color: colors.body }]} numberOfLines={1}>
              {[s.semesterLabel, s.academicYear, s.college].filter(Boolean).join(' · ')}
            </Text>
            <SemesterMeter start={s.semesterStart} end={s.semesterEnd} />
          </View>
        </Link>

        <View style={st.schedFoot}>
          <Text style={[st.meta, muted, st.flex]} numberOfLines={1}>
            {c.subjects ?? 0} subj · {c.rules ?? 0} classes · {fmtDate(s.semesterStart)} – {fmtDate(s.semesterEnd)}
          </Text>
          <Pressable
            onPress={() => navigate(`/cr-studio/${sid}?tab=students`)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`View ${studCount} joined students`}
            style={({ pressed }) => [
              st.studentsPill,
              surface(colors, dark, pressed),
            ]}
          >
            <Users size={11} color={hi} />
            <Text style={[st.small, { color: hi }]}>{studCount} students</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  const half = (child) => <View style={st.flex}>{child}</View>;
  const choice = (label, key, options, values, set, errs) =>
    half(<Choice label={label} value={values[key] || ''} options={withCurrent(options, values[key])} onChange={set(key)} error={errs[key]} />);

  return (
    <View style={st.page}>
      {endedSchedules.length > 0 ? (
        <OfficialScheduleEndedPrompt
          schedule={endedSchedules[0]}
          extraEndedCount={endedSchedules.length - 1}
          onArchive={() => openArchivePrompt(endedSchedules[0])}
          onEdit={() => navigate(`/cr-studio/${idOf(endedSchedules[0])}`)}
        />
      ) : null}

      <Panel style={st.card}>
        <View style={st.row}>
          <View style={st.titleWrap}>
            <Text style={[st.title, ink]}>CR Studio</Text>
            <SyncStatusPill syncing={syncing} offline={offline} onRetry={refresh} />
          </View>
          {canManage ? (
            <>
              <IconBtn icon={RefreshCw} label="Refresh" onPress={refresh} disabled={refreshing} />
              <Primary icon={Plus} label="New" onPress={openNew} />
            </>
          ) : null}
        </View>
        {canManage && activeSchedules.length > 0 ? (
          <View style={st.summaryTiles}>
            <Pressable onPress={() => selectStatus(statusFilter === 'published' ? 'all' : 'published')}
              style={[st.summaryTile, surface(colors, dark), statusFilter === 'published' && tint(colors.okSolid, dark)]}>
              <Text style={[st.statVal, { color: colors.okFg }]}>{count('published')}</Text>
              <Text style={[st.small, muted]} numberOfLines={1}>Live schedules</Text>
            </Pressable>
            <Pressable onPress={() => selectStatus(statusFilter === 'draft' ? 'all' : 'draft')}
              style={[st.summaryTile, surface(colors, dark), statusFilter === 'draft' && tint(colors.warnSolid, dark)]}>
              <Text style={[st.statVal, { color: colors.warnFg }]}>{count('draft')}</Text>
              <Text style={[st.small, muted]} numberOfLines={1}>Drafts</Text>
            </Pressable>
            <View style={[st.summaryTile, surface(colors, dark)]}>
              <Text style={[st.statVal, ink]}>{totalJoinedStudents}</Text>
              <Text style={[st.small, muted]} numberOfLines={1}>Joined students</Text>
            </View>
          </View>
        ) : null}
        {hasList ? (
          <>
            <View style={st.row}>
              <View style={[st.search, surface(colors, dark)]}>
                <Search size={14} color={colors.faint} />
                <TextInput value={q} onChangeText={setQ} placeholder="Search schedules" placeholderTextColor={colors.faint} style={[st.input, ink]} />
                {q ? <Pressable onPress={() => setQ('')} hitSlop={10}><X size={14} color={colors.muted} /></Pressable> : null}
              </View>
              <IconBtn icon={SlidersHorizontal} label={`Filters, ${advanced} active`} active={showFilters || advanced > 0} onPress={() => setShowFilters((v) => !v)} />
            </View>
            <View style={st.stats}>
              {[['all', 'All', count('all')], ['published', 'Live', count('published')], ['draft', 'Drafts', count('draft')], ['archived', 'Archived', archivedLoaded ? count('archived') : '·']].map(([key, label, val]) => (
                <Pressable key={key} onPress={() => selectStatus(key)} accessibilityState={{ selected: statusFilter === key }}
                  style={[st.stat, statusFilter === key ? tint(colors.accent, dark) : surface(colors, dark)]}>
                  <Text style={[st.statVal, ink]}>{val}</Text>
                  <Text style={[st.small, muted]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {showFilters ? (
              <>
                <Chips items={OWNERS} value={owner} onChange={setOwner} />
                {branches.length > 1 ? <Chips items={[['all', 'All branches'], ...branches.map((b) => [b, b])]} value={branchFilter} onChange={setBranchFilter} /> : null}
                {sems.length > 1 ? <Chips items={[['all', 'All semesters'], ...sems.map((n) => [String(n), `Sem ${n}`])]} value={sem} onChange={setSem} /> : null}
                <Chips items={GROUP_BYS} value={groupBy} onChange={setGroupBy} />
                <Chips items={SORTS} value={sort} onChange={setSort} />
              </>
            ) : null}
          </>
        ) : null}
      </Panel>

      {error ? <Alert type="error">{error}</Alert> : null}
      {requests.length || reqLoadError ? requestsCard : null}

      {canManage && !schedules.length ? (
        error ? (
          <Button variant="glass" onPress={refresh} disabled={refreshing}>Try again</Button>
        ) : (
          <EmptyState title="No schedules yet" text="Create a draft, add subjects and weekly classes, then publish it so your class can join."
            action={<Primary label="New schedule" onPress={openNew} />} />
        )
      ) : null}

      {hasList ? (
        <View style={st.list}>
          {(filtered || (groupBy !== 'none' && groupedSections.length > 1)) ? (
            <View style={st.row}>
              <Text style={[st.meta, st.flex, muted]}>
                {view.length} {view.length === 1 ? 'schedule' : 'schedules'}
                {archivedLoading ? ' · Loading archived…' : ''}
              </Text>
              {groupBy !== 'none' && groupedSections.length > 1 ? (
                <>
                  <Pressable onPress={expandAll} hitSlop={6}>
                    <Text style={[st.small, { color: hi }]}>Expand all</Text>
                  </Pressable>
                  <Text style={[st.small, muted]}>·</Text>
                  <Pressable onPress={collapseAll} hitSlop={6}>
                    <Text style={[st.small, { color: hi }]}>Collapse all</Text>
                  </Pressable>
                </>
              ) : null}
              {filtered ? (
                <Pressable onPress={clearFilters} hitSlop={8}>
                  <Text style={[st.link, { color: hi }]}>Clear</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {archivedLoading && statusFilter === 'archived' && !view.length ? (
            <Text style={[st.meta, st.none, muted]}>Loading archived schedules…</Text>
          ) : view.length ? (
            groupedSections.map((group) => {
              if (!group.title) return group.items.map(renderSchedule);
              const isCollapsed = Boolean(collapsedGroups[group.key]);
              return (
                <View key={group.key} style={st.groupBlock}>
                  <Pressable
                    onPress={() => toggleGroup(group.key)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: !isCollapsed }}
                    style={[st.groupHeader, surface(colors, dark)]}
                  >
                    <Layers size={13} color={hi} />
                    <Text style={[st.head, st.flex, ink]} numberOfLines={1}>{group.title}</Text>
                    <Badge tone="neutral">{group.items.length}</Badge>
                    <ChevronDown
                      size={14}
                      color={colors.muted}
                      style={{ transform: [{ rotate: isCollapsed ? '-90deg' : '0deg' }] }}
                    />
                  </Pressable>
                  {!isCollapsed ? <View style={st.list}>{group.items.map(renderSchedule)}</View> : null}
                </View>
              );
            })
          ) : (
            <Text style={[st.meta, st.none, muted]}>No schedules match these filters.</Text>
          )}
        </View>
      ) : null}

      {!canManage ? (
        <Panel style={st.card}>
          <Text style={[st.head, ink]}>Publish a schedule for your class</Text>
          {STEPS.map((text, i) => (
            <View key={text} style={st.row}>
              <View style={[st.num, tint(colors.accent, dark)]}><Text style={[st.link, { color: hi }]}>{i + 1}</Text></View>
              <Text style={[st.meta, st.flex, { color: colors.body }]}>{text}</Text>
            </View>
          ))}
          {hasPending ? (
            <Alert type="info">Your request is with a college admin. You can create schedules once it is approved.</Alert>
          ) : (
            <Primary icon={Sparkles} label="Request a role" onPress={openReq} />
          )}
        </Panel>
      ) : null}

      <Panel style={st.card}>
        <Pressable disabled={!canManage} onPress={() => setShowRoles((v) => !v)} hitSlop={8} style={st.row}>
          <ShieldCheck size={15} color={hi} />
          <Text style={[st.head, st.flex, ink]}>Your roles {roles.length || ''}</Text>
          {canManage ? <ChevronDown size={15} color={colors.muted} style={{ transform: [{ rotate: showRoles ? '180deg' : '0deg' }] }} /> : null}
        </Pressable>
        {!canManage || showRoles ? (
          <>
            {!roles.length ? <Text style={[st.meta, muted]}>You are a regular student right now. Request a role if you are your class's CR.</Text> : null}
            {roles.map((r) => (
              <View key={idOf(r)} style={[st.item, st.roleRow, surface(colors, dark)]}>
                <View style={st.flex}>
                  <Text style={[st.name, ink]}>{roleName[r.role] || r.role}</Text>
                  <Text style={[st.meta, muted]} numberOfLines={2}>{scopeOf(r)}</Text>
                </View>
                <Badge tone={roleTone[r.status] || 'neutral'}>{statusLabel[r.status] || r.status}</Badge>
                {r.status === 'pending' || isApproved(r) ? (
                  <Button size="sm" variant="ghost" onPress={() => openDialog('withdraw', r)}>{r.status === 'pending' ? 'Cancel' : 'Step down'}</Button>
                ) : null}
              </View>
            ))}
            {canManage && roles.length ? <Button size="sm" variant="glass" onPress={openReq}>Request another role</Button> : null}
          </>
        ) : null}
      </Panel>

      {!requests.length && !reqLoadError ? requestsCard : null}

      <FormModal open={reqOpen} onClose={() => setReqOpen(false)} title="Request a role" onSubmit={submitReq} submitLabel="Send request"
        saving={reqBusy} dirty={reqOpen && JSON.stringify(req) !== reqInitial} error={reqError}>
        <Field as="select" label="Role" value={req.role} onChangeText={setR('role')}>
          <option value="cr">Class Representative (one branch and section)</option>
          <option value="admin">College Admin (whole college)</option>
        </Field>
        <Field label="College" value={req.college} onChangeText={setR('college')} error={reqErrors.college} />
        {req.role === 'cr' ? (
          <>
            <View style={st.row}>
              {choice('Branch', 'branch', BRANCHES, req, setR, reqErrors)}
              {choice('Section', 'section', SECTIONS, req, setR, reqErrors)}
            </View>
            <Text style={[st.meta, muted]}>{SECTION_HINT}</Text>
          </>
        ) : null}
        <Field label="Note for the reviewer (optional)" hint="Helps the admin trust your request, for example who elected you."
          value={req.requestNote} onChangeText={setR('requestNote')} placeholder="Elected CR for CSE-A" />
      </FormModal>

      <FormModal open={newOpen} onClose={() => setNewOpen(false)} title="New official schedule" onSubmit={createSchedule} submitLabel="Create draft"
        saving={saving} dirty={newOpen && JSON.stringify({ f: form, g: groups }) !== newInitial} error={formError}>
        <Text style={[st.meta, muted]}>This creates a draft. Students can't see it until you add your classes and publish.</Text>
        {duplicate || existingId ? (
          <Alert type="warning">
            <View style={st.list}>
              <Text style={[st.meta, { color: colors.warnFg }]}>
                This class already has a schedule for that semester
                {duplicate && !existingId && duplicate.createdByName && !duplicate.mine ? `, created by ${duplicate.createdByName}` : ''}
                . Open it and add your changes there instead of creating a second one.
              </Text>
              <Link to={`/cr-studio/${existingId || idOf(duplicate)}`} onPress={() => setNewOpen(false)}>
                <Text style={[st.link, { color: hi }]}>Open existing schedule</Text>
              </Link>
            </View>
          </Alert>
        ) : null}
        <Field label="College" value={form.college || ''} onChangeText={setF('college')} error={errors.college} />
        <View style={st.row}>
          {choice('Academic year', 'academicYear', academicYearOptions(), form, setF, errors)}
          {choice('Semester', 'semesterLabel', SEMESTERS, form, setF, errors)}
        </View>
        <View style={st.row}>
          {choice('Branch', 'branch', BRANCHES, form, setF, errors)}
          {choice('Section', 'section', SECTIONS, form, setF, errors)}
        </View>
        <Text style={[st.meta, muted]}>{SECTION_HINT}</Text>
        <View style={st.row}>
          {half(<Field label="Semester start" type="date" value={form.semesterStart || ''} onChangeText={setStart} error={errors.semesterStart} />)}
          {half(<Field label="Semester end" type="date" value={form.semesterEnd || ''} onChangeText={setF('semesterEnd')} error={errors.semesterEnd} />)}
        </View>
        <Text style={[st.meta, muted]}>Students find your schedule by matching these four values, so they must be the same ones they choose in their setup.</Text>
        <GroupsEditor groups={groups} setGroups={setGroups} />
      </FormModal>

      <ActionDialog open={Boolean(dialog)} title={cfg.title} noteLabel={cfg.noteLabel} notePlaceholder={cfg.notePlaceholder}
        confirmLabel={cfg.confirmLabel} cancelLabel={cfg.cancelLabel} tone={cfg.tone} busy={dialogBusy} error={dialogError}
        onConfirm={runDialog} onClose={() => setDialog(null)}>
        {cfg.text}
      </ActionDialog>

      <ActionDialog
        open={Boolean(archiveTarget)}
        title="Archive this ended schedule?"
        noteLabel="Note for your history (optional)"
        notePlaceholder="For example: end of semester archive"
        confirmLabel="Archive"
        tone="danger"
        busy={archiveBusy}
        error={archiveError}
        onConfirm={runArchivePrompt}
        onClose={() => setArchiveTarget(null)}
      >
        Archiving makes {[archiveTarget?.branch, archiveTarget?.section && `Section ${archiveTarget.section}`].filter(Boolean).join(' ') || 'this schedule'} read-only for both CRs and students.
      </ActionDialog>
    </View>
  );
};

const st = StyleSheet.create({
  page: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  titleWrap: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  flex: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.4 },
  card: { padding: 14, gap: 8 },
  list: { gap: 6 },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4, marginLeft: 2 },
  head: { fontSize: 14, fontWeight: '700' },
  name: { fontSize: 13.5, fontWeight: '700' },
  meta: { fontSize: 11.5, lineHeight: 16 },
  small: { fontSize: 10.5, fontWeight: '600' },
  link: { fontSize: 12, fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  none: { textAlign: 'center', paddingVertical: 16 },
  iconBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, height: 36, borderRadius: 12, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { flex: 1, fontSize: 12.5, paddingVertical: 0 },
  summaryTiles: { flexDirection: 'row', gap: 6 },
  summaryTile: { flex: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8, alignItems: 'flex-start', gap: 2 },
  stats: { flexDirection: 'row', gap: 5 },
  stat: { flex: 1, borderRadius: 14, paddingVertical: 6, alignItems: 'center' },
  statVal: { fontSize: 15, fontWeight: '800' },
  chips: { gap: 6 },
  chip: { height: 32, paddingHorizontal: 12, borderRadius: 12, justifyContent: 'center' },
  chipText: { fontSize: 12, fontWeight: '600' },
  primary: { minHeight: 36, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  item: { borderRadius: 16, padding: 10, gap: 4 },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sched: { width: '100%', borderRadius: 16, overflow: 'hidden', paddingLeft: 14, paddingRight: 10, paddingVertical: 10, gap: 6 },
  schedTop: { gap: 4 },
  schedFoot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  studentsPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, minHeight: 28 },
  groupBlock: { gap: 6 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  edge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  num: { width: 22, height: 22, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});

export default CRStudio;