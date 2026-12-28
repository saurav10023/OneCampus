import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FolderArchive,
  Inbox,
  Layers,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { officialSchedulesApi, scheduleRolesApi, errMsg } from "../api/endpoints";
import { getCached, isSameSnapshot, setCached } from "../lib/appCache";
import { isNetworkOfflineError } from "../lib/offlineQueue";
import { prefetchRoute } from "../lib/routeChunks";
import { cleanGroups } from "../lib/groups";
import { isScheduleEnded } from "../lib/dates";
import { Alert, Badge, Button, Card, EmptyState, Field, PageSpinner, cx, fmtDate } from "../components/Ui";
import { FormModal, focusFirstInvalid } from "../components/FormKit";
import ActionDialog from "../components/ActionDialog";
import OfficialScheduleEndedPrompt from "../components/OfficialScheduleEndedPrompt";
import SyncStatusPill from "../components/SyncStatusPill";
import GroupsEditor from "../components/GroupsEditor";
import SemesterMeter from "../components/SemesterMeter";
import Choice from "../components/Choice";
import { BRANCHES, SECTIONS, SECTION_HINT, SEMESTERS, academicYearOptions, pickOption, withCurrent } from "../lib/academic";

const CACHE_KEY = "crStudio:bundle";
const CACHE_MAX_AGE_MS = 180_000;

const roleTone = { approved: "green", active: "green", pending: "amber", rejected: "red", revoked: "red", withdrawn: "neutral" };
const statusLabel = { approved: "Approved", active: "Approved", pending: "Awaiting review", rejected: "Rejected", revoked: "Removed", withdrawn: "Withdrawn" };
const roleName = { cr: "Class Representative", admin: "College Admin" };
const schedTone = { published: "green", draft: "amber", archived: "neutral" };
const schedLabel = { published: "Live", draft: "Draft", archived: "Archived" };
const schedAccent = {
  published: "bg-emerald-500",
  draft: "bg-amber-500",
  archived: "bg-[color:var(--line-strong)]",
};
const isApproved = (r) => r.status === "approved" || r.status === "active";

const idOf = (x) => x?._id || x?.id;
const scopeOf = (r) => [r.college, r.branch, r.section && `Section ${r.section}`].filter(Boolean).join(" · ");
const asList = (data) => (Array.isArray(data) ? data : data?.requests || data?.items || data?.roles || []);

const norm = (v) => String(v || "").trim().toLowerCase();
const semesterNumberOf = (s) => {
  if (Number.isFinite(s?.semesterNumber)) return s.semesterNumber;
  const m = String(s?.semesterLabel || "").match(/\d+/);
  return m ? Number(m[0]) : null;
};
const yearRankOf = (y) => {
  const m = String(y || "").match(/^(\d{4})/);
  return m ? Number(m[1]) : 0;
};

const EXISTING_PREFIX = "existingScheduleId:";

const STEPS = [
  { icon: ShieldCheck, title: "Request your role", text: "Tell us your college, branch and section." },
  { icon: Users, title: "A college admin approves", text: "They check that you are your class's CR." },
  { icon: Rocket, title: "Publish your schedule", text: "Students join it and stay in sync with you." },
];

const STATUS_FILTERS = [
  { key: "published", label: "Live" },
  { key: "draft", label: "Drafts" },
  { key: "all", label: "Live & Drafts" },
  { key: "archived", label: "Archived" },
];

const OWNER_FILTERS = [
  { key: "all", label: "Everyone" },
  { key: "mine", label: "Mine" },
  { key: "others", label: "Classmates" },
];

const GROUP_MODES = [
  { key: "semester", label: "Group: Semester" },
  { key: "branch", label: "Group: Branch" },
  { key: "none", label: "Flat grid" },
];

const SORTS = [
  { key: "updated", label: "Recently updated" },
  { key: "semester", label: "Semester, newest first" },
  { key: "students", label: "Most students" },
  { key: "name", label: "Branch and section" },
];

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1";

const selectCls =
  "h-10 min-w-0 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] px-3 text-[16px] sm:text-[13.5px] text-[color:var(--ink)] outline-none transition-colors " +
  "hover:border-[color:var(--line-strong)] focus:border-[color:var(--ring)] focus:ring-2 focus:ring-[color:var(--accent-tint)]";

const PANEL = "p-3 sm:p-4 mb-2.5";

const Count = ({ value, label }) => (
  <div className="min-w-0 py-1 text-center">
    <dd className="text-[13.5px] font-semibold leading-tight text-[color:var(--ink)] tabular-nums">{value}</dd>
    <dt className="truncate text-[10.5px] leading-tight text-[color:var(--muted)]">{label}</dt>
  </div>
);

const blankReq = { college: "", role: "cr", branch: "", section: "", requestNote: "" };

const dedupeById = (list) => {
  const seen = new Set();
  return list.filter((s) => {
    const id = String(idOf(s));
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

const ScheduleCard = memo(({ s }) => {
  const sid = idOf(s);
  const counts = s.counts || {};
  return (
    <Card
      onMouseEnter={() => prefetchRoute(`/cr-studio/${sid}`)}
      className="group relative h-full overflow-hidden p-3 flex flex-col gap-2 transition-colors hover:border-[color:var(--line-strong)]"
    >
      <span aria-hidden="true" className={cx("absolute inset-y-0 left-0 w-[3px]", schedAccent[s.status] || schedAccent.archived)} />

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[14.5px] font-semibold leading-snug text-[color:var(--ink)] break-words">
            <Link to={`/cr-studio/${sid}`} className={cx("after:absolute after:inset-0 rounded-md", FOCUS)}>
              {[s.branch, s.section && `Section ${s.section}`].filter(Boolean).join(" ") || "Schedule"}
            </Link>
          </h3>
          <p className="truncate text-[11.5px] text-[color:var(--muted)]">
            {[s.semesterLabel, s.academicYear, s.college].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Badge tone={schedTone[s.status] || "neutral"}>{schedLabel[s.status] || s.status}</Badge>
      </div>

      <dl className="grid grid-cols-4 rounded-lg bg-[color:var(--inset)]">
        <Count value={counts.subjects ?? 0} label="Subjects" />
        <Count value={counts.rules ?? 0} label="Classes" />
        <Count value={counts.items ?? 0} label="Calendar" />
        <div className="min-w-0">
          <Link
            to={`/cr-studio/${sid}?tab=students`}
            aria-label={`View ${s.students ?? 0} joined students`}
            className={cx(
              "relative z-10 block py-1 text-center rounded-lg hover:bg-[color:var(--surface)] transition-colors",
              FOCUS
            )}
          >
            <dd className="text-[13.5px] font-semibold leading-tight text-[color:var(--accent-soft)] tabular-nums">{s.students ?? 0}</dd>
            <dt className="truncate text-[10.5px] leading-tight text-[color:var(--accent-soft)]/85">Students</dt>
          </Link>
        </div>
      </dl>

      <SemesterMeter start={s.semesterStart} end={s.semesterEnd} />

      <div className="mt-auto flex items-center justify-between gap-2 text-[11.5px] text-[color:var(--muted)]">
        <div className="min-w-0">
          <p className="truncate tabular-nums">{fmtDate(s.semesterStart)} to {fmtDate(s.semesterEnd)}</p>
          <p className="truncate">{s.mine ? "Created by you" : `By ${s.createdByName || "a classmate CR"}`}</p>
        </div>
        <span className="flex shrink-0 items-center text-[12px] font-semibold text-[color:var(--accent-soft)]">
          Open<ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </div>
    </Card>
  );
});

const CRStudio = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialCache = useMemo(() => getCached(CACHE_KEY)?.value || null, []);

  const [roles, setRoles] = useState(() => initialCache?.roles || []);
  const [activeSchedules, setActiveSchedules] = useState(() => initialCache?.activeSchedules || []);
  const [archivedSchedules, setArchivedSchedules] = useState([]);
  const [archivedLoaded, setArchivedLoaded] = useState(false);
  const [archivedLoading, setArchivedLoading] = useState(false);
  const [requests, setRequests] = useState(() => initialCache?.requests || []);
  const [reqLoadError, setReqLoadError] = useState("");
  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");

  /* ---- list filters & grouping ---- */
  const [q, setQ] = useState("");
  const deferredQ = useDeferredValue(q);
  const [statusFilter, setStatusFilter] = useState(() => {
    const s = searchParams.get("status");
    return STATUS_FILTERS.some((f) => f.key === s) ? s : "published";
  });
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [semFilter, setSemFilter] = useState("all");
  const [sort, setSort] = useState("updated");
  const [groupBy, setGroupBy] = useState("semester");
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [showFilters, setShowFilters] = useState(false);

  const reqSeqRef = useRef(0);
  const archivedSeqRef = useRef(0);

  const approvedRoles = useMemo(() => roles.filter(isApproved), [roles]);
  const isAdmin = approvedRoles.some((r) => r.role === "admin") || user?.role === "admin";
  const hasAccountCr = user?.role === "cr" && Boolean(user?.branch && user?.section);
  const canManage = approvedRoles.length > 0 || isAdmin || hasAccountCr;
  const hasPending = roles.some((r) => r.status === "pending");

  const loadArchived = useCallback(async () => {
    const seq = ++archivedSeqRef.current;
    setArchivedLoading(true);
    try {
      const list = await officialSchedulesApi.list({ status: "archived" });
      if (seq !== archivedSeqRef.current) return;
      setArchivedSchedules(dedupeById(list));
      setArchivedLoaded(true);
    } catch (e) {
      if (seq !== archivedSeqRef.current) return;
      setError(errMsg(e, "Archived schedules couldn't be loaded."));
    } finally {
      if (seq === archivedSeqRef.current) setArchivedLoading(false);
    }
  }, []);

  const load = useCallback(
    async ({ includeArchived = false } = {}) => {
      const seq = ++reqSeqRef.current;
      setError("");

      const accountAdmin = user?.role === "admin";
      const accountCr = user?.role === "cr" && Boolean(user?.branch && user?.section);

      try {
        let nextRoles = [];
        let nextActive = [];
        let nextRequests = [];
        let nextReqErr = "";

        if (accountAdmin || accountCr) {
          // Parallelize everything on the first round-trip when user already holds account-level role
          const [rolesRes, activeRes, reqsRes] = await Promise.allSettled([
            scheduleRolesApi.mine(),
            officialSchedulesApi.list(),
            accountAdmin ? scheduleRolesApi.requests({ status: "pending" }) : Promise.resolve([]),
          ]);
          if (seq !== reqSeqRef.current) return;

          if (rolesRes.status === "fulfilled") nextRoles = rolesRes.value;
          else throw rolesRes.reason;

          if (activeRes.status === "fulfilled") {
            nextActive = dedupeById(activeRes.value);
          } else {
            setError(errMsg(activeRes.reason, "We couldn't load your schedules. Please refresh and try again."));
          }

          if (accountAdmin) {
            if (reqsRes.status === "fulfilled") nextRequests = asList(reqsRes.value);
            else nextReqErr = errMsg(reqsRes.reason, "Could not load role requests.");
          }
        } else {
          // Regular student account: check ScheduleRole first to avoid unnecessary 403 calls
          nextRoles = await scheduleRolesApi.mine();
          if (seq !== reqSeqRef.current) return;

          const ok = nextRoles.filter(isApproved);
          const roleAdmin = ok.some((x) => x.role === "admin");
          if (ok.length > 0) {
            const [activeRes, reqsRes] = await Promise.allSettled([
              officialSchedulesApi.list(),
              roleAdmin ? scheduleRolesApi.requests({ status: "pending" }) : Promise.resolve([]),
            ]);
            if (seq !== reqSeqRef.current) return;

            if (activeRes.status === "fulfilled") {
              nextActive = dedupeById(activeRes.value);
            } else {
              setError(errMsg(activeRes.reason, "We couldn't load your schedules. Please refresh and try again."));
            }

            if (roleAdmin) {
              if (reqsRes.status === "fulfilled") nextRequests = asList(reqsRes.value);
              else nextReqErr = errMsg(reqsRes.reason, "Could not load role requests.");
            }
          }
        }

        setRoles((prev) => (isSameSnapshot(prev, nextRoles) ? prev : nextRoles));
        setActiveSchedules((prev) => (isSameSnapshot(prev, nextActive) ? prev : nextActive));
        setRequests((prev) => (isSameSnapshot(prev, nextRequests) ? prev : nextRequests));
        setReqLoadError(nextReqErr);
        setCached(CACHE_KEY, { roles: nextRoles, activeSchedules: nextActive, requests: nextRequests }, { persist: true });
        setOffline(false);

        if (includeArchived) {
          await loadArchived();
        }
      } catch (e) {
        if (seq !== reqSeqRef.current) return;
        const offlineHit = isNetworkOfflineError(e);
        setOffline(offlineHit);
        if (!getCached(CACHE_KEY)?.value || !offlineHit) {
          setError(errMsg(e, "We couldn't load your roles. Please refresh and try again."));
        }
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [user?.branch, user?.role, user?.section, loadArchived]
  );

  useEffect(() => {
    load({ includeArchived: statusFilter === "archived" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.branch, user?.role, user?.section]);

  useEffect(() => {
    if (statusFilter === "archived" && canManage && !archivedLoaded && !archivedLoading) {
      loadArchived();
    }
  }, [statusFilter, canManage, archivedLoaded, archivedLoading, loadArchived]);

  useEffect(() => {
    const s = searchParams.get("status");
    if (s && STATUS_FILTERS.some((f) => f.key === s)) {
      setStatusFilter(s);
    }
    if (loading) return;
    const action = searchParams.get("action");
    if (action === "new" && canManage) {
      const base = approvedRoles.find((r) => r.role === "cr") || approvedRoles[0] || {};
      const f = {
        college: base.college || user?.college || "",
        academicYear: "",
        semesterLabel: "",
        branch: pickOption(BRANCHES, base.branch || user?.branch),
        section: pickOption(SECTIONS, base.section || user?.section),
        semesterStart: "",
        semesterEnd: "",
      };
      setForm(f);
      setGroups([]);
      setNewInitial(JSON.stringify({ f, g: [] }));
      setErrors({});
      setFormError("");
      setExistingId("");
      setNewOpen(true);
    } else if (action === "request" && !hasPending) {
      const f = {
        college: user?.college || "",
        role: "cr",
        branch: pickOption(BRANCHES, user?.branch),
        section: pickOption(SECTIONS, user?.section),
        requestNote: "",
      };
      setReq(f);
      setReqInitial(JSON.stringify(f));
      setReqErrors({});
      setReqError("");
      setReqOpen(true);
    } else {
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.delete("action");
    setSearchParams(next, { replace: true });
  }, [loading, canManage, hasPending, approvedRoles, user, searchParams, setSearchParams]);

  const refresh = async () => {
    setRefreshing(true);
    await load({ includeArchived: archivedLoaded || statusFilter === "archived" });
    setRefreshing(false);
  };

  /* ---- request a role ---- */
  const [reqOpen, setReqOpen] = useState(false);
  const [req, setReq] = useState(blankReq);
  const [reqInitial, setReqInitial] = useState("");
  const [reqErrors, setReqErrors] = useState({});
  const [reqBusy, setReqBusy] = useState(false);
  const [reqError, setReqError] = useState("");

  const openReq = () => {
    const f = {
      college: user?.college || "",
      role: "cr",
      branch: pickOption(BRANCHES, user?.branch),
      section: pickOption(SECTIONS, user?.section),
      requestNote: "",
    };
    setReq(f);
    setReqInitial(JSON.stringify(f));
    setReqErrors({});
    setReqError("");
    setReqOpen(true);
  };

  const setR = (k) => (e) => {
    const v = e.target.value;
    setReq((r) => ({ ...r, [k]: v }));
    setReqErrors((x) => ({ ...x, [k]: undefined }));
  };

  const submitReq = async (e) => {
    e.preventDefault();
    if (reqBusy) return;
    const errs = {};
    if (!req.college.trim()) errs.college = "Enter your college name.";
    if (req.role === "cr") {
      if (!req.branch.trim()) errs.branch = "Choose your branch.";
      if (!req.section.trim()) errs.section = "Choose your section.";
    }
    setReqErrors(errs);
    if (Object.keys(errs).length) return focusFirstInvalid();

    setReqBusy(true);
    setReqError("");
    const body = { college: req.college.trim().replace(/\s+/g, " "), role: req.role };
    if (req.role === "cr") {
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

  /* ---- withdraw / approve / reject ---- */
  const [dialog, setDialog] = useState(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");

  const openDialog = (kind, role) => {
    setDialogError("");
    setDialog({ kind, role });
  };

  const runDialog = async (note) => {
    const { kind, role } = dialog;
    setDialogBusy(true);
    setDialogError("");
    try {
      if (kind === "withdraw") await scheduleRolesApi.withdraw(idOf(role));
      else if (kind === "approve") await scheduleRolesApi.approve(idOf(role), note);
      else await scheduleRolesApi.reject(idOf(role), note);
      setDialog(null);
      await load();
    } catch (e) {
      setDialogError(errMsg(e, "That didn't work. Please try again."));
    } finally {
      setDialogBusy(false);
    }
  };

  const who = (r) => r.userId?.fullName || r.user?.fullName || r.username || "this student";
  const dialogCfg = !dialog
    ? {}
    : {
        withdraw: {
          title: dialog.role.status === "pending" ? "Cancel this request?" : "Step down from this role?",
          text:
            dialog.role.status === "pending"
              ? "Your request will be withdrawn. You can send a new one any time."
              : "You will lose access to create and publish schedules for this role. You can request it again later.",
          confirmLabel: dialog.role.status === "pending" ? "Cancel request" : "Step down",
          cancelLabel: "Keep it",
          tone: "danger",
        },
        approve: {
          title: "Approve this request?",
          text: `${who(dialog.role)} will become ${roleName[dialog.role.role] || dialog.role.role} for ${scopeOf(dialog.role) || "their college"}.`,
          noteLabel: "Note for the student (optional)",
          confirmLabel: "Approve",
        },
        reject: {
          title: "Reject this request?",
          text: `${who(dialog.role)} will be told their request was rejected.`,
          noteLabel: "Reason (optional)",
          notePlaceholder: "For example: please ask your class teacher to confirm",
          confirmLabel: "Reject",
          tone: "danger",
        },
      }[dialog.kind];

  /* ---- create schedule ---- */
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({});
  const [groups, setGroups] = useState([]);
  const [newInitial, setNewInitial] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [existingId, setExistingId] = useState("");

  const openNew = () => {
    const base = approvedRoles.find((r) => r.role === "cr") || approvedRoles[0] || {};
    const f = {
      college: base.college || user?.college || "",
      academicYear: "",
      semesterLabel: "",
      branch: pickOption(BRANCHES, base.branch || user?.branch),
      section: pickOption(SECTIONS, base.section || user?.section),
      semesterStart: "",
      semesterEnd: "",
    };
    setForm(f);
    setGroups([]);
    setNewInitial(JSON.stringify({ f, g: [] }));
    setErrors({});
    setFormError("");
    setExistingId("");
    setNewOpen(true);
  };

  const setF = (k) => (e) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined }));
    setExistingId("");
  };

  const setStart = (e) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, semesterStart: v, semesterEnd: f.semesterEnd && f.semesterEnd < v ? v : f.semesterEnd }));
    setErrors((x) => ({ ...x, semesterStart: undefined, semesterEnd: undefined }));
  };

  const newDirty = newOpen && JSON.stringify({ f: form, g: groups }) !== newInitial;

  const duplicate = useMemo(() => {
    if (!newOpen || !form.academicYear || !form.semesterLabel || !form.branch || !form.section) return null;
    const sem = semesterNumberOf({ semesterLabel: form.semesterLabel });
    return (
      activeSchedules.find(
        (s) =>
          norm(s.academicYear) === norm(form.academicYear) &&
          semesterNumberOf(s) === sem &&
          norm(s.branch) === norm(form.branch) &&
          norm(s.section) === norm(form.section)
      ) || null
    );
  }, [newOpen, form.academicYear, form.semesterLabel, form.branch, form.section, activeSchedules]);

  const createSchedule = async (e) => {
    e.preventDefault();
    if (saving) return;
    const errs = {};
    const labels = { college: "college", academicYear: "academic year", semesterLabel: "semester", branch: "branch", section: "section" };
    Object.entries(labels).forEach(([k, l]) => {
      if (!(form[k] || "").trim()) errs[k] = `${k === "college" ? "Enter" : "Choose"} the ${l}.`;
    });
    if (!form.semesterStart) errs.semesterStart = "Pick the start date.";
    if (!form.semesterEnd) errs.semesterEnd = "Pick the end date.";
    else if (form.semesterStart && form.semesterEnd < form.semesterStart) errs.semesterEnd = "Must be on or after the start date.";
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError("Check the highlighted fields.");
      return focusFirstInvalid();
    }
    if (duplicate) {
      setFormError("This class already has a schedule for that semester. Open it instead of creating a second one.");
      return;
    }

    const { groups: cleaned, error: groupError } = cleanGroups(groups);
    if (groupError) return setFormError(groupError);

    setSaving(true);
    setFormError("");
    setExistingId("");
    try {
      await officialSchedulesApi.create({
        ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])),
        groups: cleaned,
      });
      setNewOpen(false);
      await load({ includeArchived: archivedLoaded });
    } catch (err) {
      const details = Array.isArray(err?.response?.data?.errors) ? err.response.data.errors : [];
      const found = details.find((d) => typeof d === "string" && d.startsWith(EXISTING_PREFIX));
      if (found) {
        setExistingId(found.slice(EXISTING_PREFIX.length));
        setFormError(err.response.data.message || "This class already has a schedule.");
      } else {
        setFormError(errMsg(err, "We couldn't create the schedule. Please check the details and try again."));
      }
    } finally {
      setSaving(false);
    }
  };

  /* ---- archive ended schedule from prompt ---- */
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState("");

  const runArchive = async (note) => {
    if (!archiveTarget) return;
    setArchiveBusy(true);
    setArchiveError("");
    try {
      await officialSchedulesApi.archive(idOf(archiveTarget), note);
      setArchiveTarget(null);
      await load({ includeArchived: true });
    } catch (e) {
      setArchiveError(errMsg(e, "We couldn't archive this schedule. Please try again."));
    } finally {
      setArchiveBusy(false);
    }
  };

  /* ---- single-pass stats, options, filtered + grouped view ---- */
  const sourceList = useMemo(
    () => (statusFilter === "archived" ? archivedSchedules : activeSchedules),
    [statusFilter, archivedSchedules, activeSchedules]
  );

  const endedSchedules = useMemo(
    () => activeSchedules.filter((s) => isScheduleEnded({ endDate: s.semesterEnd, status: s.status })),
    [activeSchedules]
  );

  const stats = useMemo(() => {
    let live = 0;
    let drafts = 0;
    let totalStudents = 0;
    let mineCount = 0;
    const semNums = new Set();
    const branchesSet = new Set();

    for (const s of activeSchedules) {
      if (s.status === "published") {
        live += 1;
        totalStudents += s.students || 0;
      } else if (s.status === "draft") {
        drafts += 1;
      }
      if (s.mine) mineCount += 1;
    }

    for (const s of sourceList) {
      const n = semesterNumberOf(s);
      if (n !== null) semNums.add(n);
      if (s.branch) branchesSet.add(s.branch);
    }

    return {
      live,
      drafts,
      notArchived: activeSchedules.length,
      archivedCount: archivedSchedules.length,
      totalStudents,
      mineCount,
      semesterOptions: [...semNums].sort((a, b) => b - a),
      branchOptions: [...branchesSet].sort((a, b) => a.localeCompare(b)),
    };
  }, [activeSchedules, archivedSchedules.length, sourceList]);

  const view = useMemo(() => {
    const needle = deferredQ.trim().toLowerCase();
    const list = sourceList.filter((s) => {
      if (statusFilter === "published" && s.status !== "published") return false;
      if (statusFilter === "draft" && s.status !== "draft") return false;
      if (ownerFilter === "mine" && !s.mine) return false;
      if (ownerFilter === "others" && s.mine) return false;
      if (branchFilter !== "all" && norm(s.branch) !== norm(branchFilter)) return false;
      if (semFilter !== "all" && semesterNumberOf(s) !== Number(semFilter)) return false;
      if (needle) {
        const hay = [s.branch, s.section, s.semesterLabel, s.academicYear, s.college, s.createdByName]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    const byUpdated = (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
    const sorters = {
      updated: byUpdated,
      semester: (a, b) => (semesterNumberOf(b) ?? -1) - (semesterNumberOf(a) ?? -1) || byUpdated(a, b),
      students: (a, b) => (b.students || 0) - (a.students || 0) || byUpdated(a, b),
      name: (a, b) => `${a.branch} ${a.section}`.localeCompare(`${b.branch} ${b.section}`) || byUpdated(a, b),
    };
    return [...list].sort(sorters[sort] || byUpdated);
  }, [sourceList, statusFilter, deferredQ, ownerFilter, branchFilter, semFilter, sort]);

  const groupedView = useMemo(() => {
    if (groupBy === "none" || view.length === 0) {
      return view.length ? [{ key: "all", title: "", meta: "", items: view, students: 0 }] : [];
    }

    const map = new Map();
    for (const s of view) {
      if (groupBy === "branch") {
        const key = s.branch || "Other";
        if (!map.has(key)) {
          map.set(key, { key, title: key, items: [], students: 0, order: key });
        }
        const g = map.get(key);
        g.items.push(s);
        g.students += s.students || 0;
      } else {
        const semNum = semesterNumberOf(s);
        const year = s.academicYear || "";
        const semLabel = semNum != null ? `Semester ${semNum}` : s.semesterLabel || "Schedule";
        const key = `${year || "other"}::${semNum ?? semLabel}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            title: year ? `${semLabel} · ${year}` : semLabel,
            yearRank: yearRankOf(year),
            semRank: semNum ?? -1,
            items: [],
            students: 0,
          });
        }
        const g = map.get(key);
        g.items.push(s);
        g.students += s.students || 0;
      }
    }

    const groupsArr = [...map.values()];
    if (groupBy === "branch") {
      groupsArr.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      groupsArr.sort((a, b) => b.yearRank - a.yearRank || b.semRank - a.semRank || a.title.localeCompare(b.title));
    }
    return groupsArr;
  }, [view, groupBy]);

  const filtersActive = Boolean(deferredQ.trim() || ownerFilter !== "all" || branchFilter !== "all" || semFilter !== "all");
  const clearFilters = () => {
    setQ("");
    setOwnerFilter("all");
    setBranchFilter("all");
    setSemFilter("all");
  };

  const isGroupOpen = (key, idx) => {
    if (key in collapsedGroups) return !collapsedGroups[key];
    if (filtersActive || view.length <= 12) return true;
    return idx === 0;
  };

  const toggleGroup = (key, currentlyOpen) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: currentlyOpen }));
  };

  const allGroupsOpen = groupedView.length > 0 && groupedView.every((g, i) => isGroupOpen(g.key, i));
  const toggleAllGroups = () => {
    const nextCollapsed = {};
    groupedView.forEach((g) => {
      nextCollapsed[g.key] = allGroupsOpen;
    });
    setCollapsedGroups(nextCollapsed);
  };

  const statusCount = (key) => {
    if (key === "published") return stats.live;
    if (key === "draft") return stats.drafts;
    if (key === "all") return stats.notArchived;
    return archivedLoaded ? stats.archivedCount : null;
  };

  const extraFilters = [ownerFilter !== "all", branchFilter !== "all", semFilter !== "all", groupBy !== "semester"].filter(Boolean).length;

  if (loading) return <PageSpinner message="Loading CR Studio..." />;

  const requestsCard = isAdmin && (
    <Card className={PANEL}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold text-[color:var(--ink)]">
          <Inbox className="w-4 h-4 text-[color:var(--accent-soft)]" aria-hidden="true" />
          Role requests
          {requests.length > 0 && <Badge tone="amber">{requests.length}</Badge>}
        </h2>
        <Button size="sm" variant="ghost" onClick={() => load()}>Refresh</Button>
      </div>
      <Alert type="error" className="mt-2">{reqLoadError}</Alert>
      {requests.length === 0 ? (
        !reqLoadError && <p className="mt-1 text-[12.5px] text-[color:var(--muted)]">No requests are waiting for review.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {requests.map((r) => (
            <li key={idOf(r)} className="min-w-0 rounded-xl bg-[color:var(--inset)] p-3 sm:flex sm:items-center sm:justify-between sm:gap-3">
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[color:var(--ink)] break-words">
                  {who(r)} <span className="font-normal text-[color:var(--muted)]">· {roleName[r.role] || r.role}</span>
                </p>
                <p className="text-[12px] text-[color:var(--muted)] break-words">{scopeOf(r)}</p>
                {r.requestNote && <p className="mt-1 text-[12.5px] italic text-[color:var(--body)] break-words">“{r.requestNote}”</p>}
              </div>
              <div className="mt-2 sm:mt-0 grid grid-cols-2 gap-2 shrink-0">
                <Button size="sm" onClick={() => openDialog("approve", r)}>Approve</Button>
                <Button size="sm" variant="glass" onClick={() => openDialog("reject", r)}>Reject</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-24 sm:py-6">
      <header className="flex items-center justify-between gap-2 mb-3">
        <div className="min-w-0 flex flex-wrap items-center gap-2">
          <h1 className="text-[21px] sm:text-[24px] font-semibold tracking-tight text-[color:var(--ink)]">CR Studio</h1>
          <SyncStatusPill syncing={refreshing} offline={offline} onRetry={refresh} />
        </div>
        {canManage && (
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="glass" size="sm" onClick={refresh} disabled={refreshing} className="!h-10 !w-10 !px-0" aria-label="Refresh schedules">
              <RefreshCw className={cx("w-4 h-4", refreshing && "animate-spin motion-reduce:animate-none")} />
            </Button>
            <Button size="sm" onClick={openNew} className="!h-10 px-3.5">
              <Plus className="w-4 h-4" />New schedule
            </Button>
          </div>
        )}
      </header>

      <Alert type="error" className="mb-2.5">{error}</Alert>

      {canManage && endedSchedules[0] && (
        <OfficialScheduleEndedPrompt
          schedule={endedSchedules[0]}
          extraEndedCount={Math.max(0, endedSchedules.length - 1)}
          className="mb-2.5"
          onArchive={(s) => {
            setArchiveError("");
            setArchiveTarget(s);
          }}
        />
      )}

      {(requests.length > 0 || reqLoadError) && requestsCard}

      {canManage && activeSchedules.length > 0 && (
        <div className="grid grid-cols-3 gap-2 mb-3">
          <button
            type="button"
            onClick={() => setStatusFilter("published")}
            className={cx(
              "rounded-2xl border p-3 text-left transition-colors",
              FOCUS,
              statusFilter === "published"
                ? "bg-[color:var(--surface)] border-[color:var(--brand-line)] sh-card"
                : "bg-[color:var(--inset)] border-transparent hover:border-[color:var(--line)]"
            )}
          >
            <p className="text-[11.5px] font-medium text-[color:var(--muted)] truncate">Live schedules</p>
            <p className="mt-0.5 text-[19px] sm:text-[21px] font-bold text-[color:var(--ink)] tabular-nums leading-tight">{stats.live}</p>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("draft")}
            className={cx(
              "rounded-2xl border p-3 text-left transition-colors",
              FOCUS,
              statusFilter === "draft"
                ? "bg-[color:var(--surface)] border-[color:var(--brand-line)] sh-card"
                : "bg-[color:var(--inset)] border-transparent hover:border-[color:var(--line)]"
            )}
          >
            <p className="text-[11.5px] font-medium text-[color:var(--muted)] truncate">Drafts</p>
            <p className="mt-0.5 text-[19px] sm:text-[21px] font-bold text-[color:var(--ink)] tabular-nums leading-tight">{stats.drafts}</p>
          </button>
          <div className="rounded-2xl bg-[color:var(--inset)] px-3 py-3 min-w-0">
            <p className="text-[11.5px] font-medium text-[color:var(--muted)] truncate">Joined students</p>
            <p className="mt-0.5 text-[19px] sm:text-[21px] font-bold text-[color:var(--accent-soft)] tabular-nums leading-tight">{stats.totalStudents}</p>
          </div>
        </div>
      )}

      {canManage &&
        (activeSchedules.length === 0 && statusFilter !== "archived" ? (
          error ? (
            <div className="mb-2.5">
              <Button variant="glass" onClick={refresh} disabled={refreshing}>
                <RefreshCw className={cx("w-4 h-4", refreshing && "animate-spin motion-reduce:animate-none")} />
                Try again
              </Button>
            </div>
          ) : (
            <div className="mb-2.5 space-y-2.5">
              <EmptyState
                title="No active official schedules yet"
                text="Create a draft, add your subjects and weekly classes, then publish it so your class can join."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button onClick={openNew}><Plus className="w-4 h-4" />New schedule</Button>
                    <Button variant="glass" onClick={() => setStatusFilter("archived")}>
                      <FolderArchive className="w-4 h-4" />View archived
                    </Button>
                  </div>
                }
              />
            </div>
          )
        ) : (
          <section className="mb-3">
            {/* Search, grouping, filters, and status tabs */}
            <div className="mb-3 space-y-2">
              <div className="flex flex-wrap gap-2">
                <label className="relative flex-1 min-w-0">
                  <span className="sr-only">Search schedules</span>
                  <Search className="w-4 h-4 text-[color:var(--faint)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search branch, section, semester, or creator"
                    className={cx(selectCls, "w-full pl-9 placeholder:text-[color:var(--faint)]")}
                  />
                </label>
                <button
                  type="button"
                  aria-expanded={showFilters}
                  aria-label={`Filters${extraFilters ? `, ${extraFilters} applied` : ""}`}
                  onClick={() => setShowFilters((v) => !v)}
                  className={cx("relative sm:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] text-[color:var(--body)]", FOCUS)}
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                  {extraFilters > 0 && <span aria-hidden="true" className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[color:var(--accent)]" />}
                </button>
                <div className={cx("w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:w-auto", showFilters ? "grid" : "hidden")}>
                  <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} className={selectCls} aria-label="Group schedules">
                    {GROUP_MODES.map((g) => (
                      <option key={g.key} value={g.key}>{g.label}</option>
                    ))}
                  </select>
                  {stats.branchOptions.length > 1 && (
                    <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className={selectCls} aria-label="Filter by branch">
                      <option value="all">All branches</option>
                      {stats.branchOptions.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  )}
                  <select value={semFilter} onChange={(e) => setSemFilter(e.target.value)} className={selectCls} aria-label="Filter by semester">
                    <option value="all">All semesters</option>
                    {stats.semesterOptions.map((n) => (
                      <option key={n} value={n}>Semester {n}</option>
                    ))}
                  </select>
                  <select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} className={selectCls} aria-label="Filter by creator">
                    {OWNER_FILTERS.map((f) => (
                      <option key={f.key} value={f.key}>{f.label}</option>
                    ))}
                  </select>
                  <select value={sort} onChange={(e) => setSort(e.target.value)} className={cx(selectCls, "col-span-2 sm:col-span-1")} aria-label="Sort schedules">
                    {SORTS.map((s) => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="grid grid-cols-2 min-[460px]:grid-cols-4 gap-1 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] p-1 w-full sm:w-auto sm:min-w-[360px]" role="group" aria-label="Status">
                  {STATUS_FILTERS.map((f) => {
                    const cnt = statusCount(f.key);
                    return (
                      <button
                        key={f.key}
                        type="button"
                        aria-pressed={statusFilter === f.key}
                        onClick={() => setStatusFilter(f.key)}
                        className={cx(
                          "h-9 min-w-0 px-2 rounded-lg text-[12px] sm:text-[12.5px] font-semibold whitespace-nowrap transition-colors",
                          FOCUS,
                          statusFilter === f.key ? "bg-[color:var(--accent)] text-white" : "text-[color:var(--body)] hover:bg-[color:var(--surface)]"
                        )}
                      >
                        {f.label}
                        {cnt !== null && <span className="ml-1 text-[11px] opacity-75 tabular-nums">{cnt}</span>}
                      </button>
                    );
                  })}
                </div>

                {groupBy !== "none" && groupedView.length > 1 && (
                  <button
                    type="button"
                    onClick={toggleAllGroups}
                    className={cx("h-9 px-2.5 rounded-lg text-[12.5px] font-semibold text-[color:var(--accent-soft)] hover:bg-[color:var(--inset)] transition-colors ml-auto", FOCUS)}
                  >
                    {allGroupsOpen ? "Collapse all groups" : "Expand all groups"}
                  </button>
                )}
              </div>
            </div>

            {filtersActive && (
              <div className="flex items-center justify-between gap-2 mb-2.5 px-1 text-[12.5px] text-[color:var(--muted)]" aria-live="polite">
                <span className="tabular-nums">
                  Showing {view.length} schedule{view.length === 1 ? "" : "s"}
                </span>
                <button type="button" onClick={clearFilters} className={cx("inline-flex items-center gap-1 rounded font-medium text-[color:var(--accent-soft)] hover:underline", FOCUS)}>
                  <X className="w-3 h-3" aria-hidden="true" />Clear filters
                </button>
              </div>
            )}

            {statusFilter === "archived" && archivedLoading ? (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5" aria-busy="true" aria-label="Loading archived schedules">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-44 rounded-2xl bg-[color:var(--line-soft)] animate-pulse motion-reduce:animate-none" />
                ))}
              </div>
            ) : view.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[color:var(--line-strong)] px-4 py-7 text-center text-[13px] text-[color:var(--muted)]">
                {filtersActive
                  ? "No schedules match these filters."
                  : { published: "No live schedules yet. Check Drafts to publish one.", draft: "No drafts.", archived: "No archived schedules." }[statusFilter] || "No schedules here."}
              </p>
            ) : groupBy === "none" ? (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {view.map((s) => (
                  <ScheduleCard key={idOf(s)} s={s} />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {groupedView.map((group, idx) => {
                  const open = isGroupOpen(group.key, idx);
                  return (
                    <section
                      key={group.key}
                      aria-label={group.title}
                      className="rounded-[22px] border border-[color:var(--line)] bg-[color:var(--surface)]/65 overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => toggleGroup(group.key, open)}
                        className={cx(
                          "w-full flex items-center justify-between gap-3 px-3.5 sm:px-4 py-3 text-left hover:bg-[color:var(--inset)]/70 transition-colors",
                          FOCUS
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-xl bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--accent-soft)] flex items-center justify-center shrink-0">
                            {groupBy === "branch" ? <Layers className="w-4 h-4" aria-hidden="true" /> : <BookOpen className="w-4 h-4" aria-hidden="true" />}
                          </span>
                          <div className="min-w-0">
                            <h2 className="text-[14.5px] sm:text-[15.5px] font-semibold text-[color:var(--ink)] truncate">
                              {group.title}
                            </h2>
                            <p className="text-[11.5px] text-[color:var(--muted)] tabular-nums">
                              {group.items.length} schedule{group.items.length === 1 ? "" : "s"}
                              {statusFilter !== "archived" ? ` · ${group.students} student${group.students === 1 ? "" : "s"}` : ""}
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          className={cx(
                            "w-4 h-4 shrink-0 text-[color:var(--muted)] transition-transform duration-200 motion-reduce:transition-none",
                            open && "rotate-180"
                          )}
                          aria-hidden="true"
                        />
                      </button>

                      {open && (
                        <div className="border-t border-[color:var(--line-soft)] p-2.5 sm:p-3.5 grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                          {group.items.map((s) => (
                            <ScheduleCard key={idOf(s)} s={s} />
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </section>
        ))}

      {/* how it works, shown until a role is approved */}
      {!canManage && (
        <Card className={PANEL}>
          <h2 className="text-[15px] font-semibold text-[color:var(--ink)]">Publish your class schedule</h2>
          <ol className="mt-2.5 grid md:grid-cols-3 gap-2">
            {STEPS.map((step, i) => {
              const StepIcon = step.icon;
              return (
                <li key={step.title} className="flex min-w-0 gap-3 rounded-xl bg-[color:var(--inset)] p-3">
                  <StepIcon className="mt-0.5 w-[18px] h-[18px] shrink-0 text-[color:var(--accent-soft)]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">{i + 1}. {step.title}</p>
                    <p className="text-[12.5px] leading-snug text-[color:var(--muted)]">{step.text}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          {hasPending ? (
            <Alert type="info" className="mt-3">Your request is with a college admin. You can create schedules as soon as it is approved.</Alert>
          ) : (
            <Button onClick={openReq} className="mt-3 w-full sm:w-auto"><Sparkles className="w-4 h-4" />Request a role</Button>
          )}
        </Card>
      )}

      {/* roles: folded away once the CR is set up */}
      <Card className={PANEL}>
        <details className="group" open={!canManage || hasPending}>
          <summary className={cx("flex min-h-8 cursor-pointer list-none items-center gap-2 rounded-lg [&::-webkit-details-marker]:hidden", FOCUS)}>
            <ShieldCheck className="w-4 h-4 text-[color:var(--accent-soft)]" aria-hidden="true" />
            <h2 className="flex-1 text-[14px] font-semibold text-[color:var(--ink)]">Your roles</h2>
            <span className="text-[12px] text-[color:var(--muted)] tabular-nums">{roles.length}</span>
            <ChevronRight className="w-4 h-4 text-[color:var(--muted)] transition-transform group-open:rotate-90" aria-hidden="true" />
          </summary>

          {roles.length === 0 ? (
            <p className="mt-2 text-[13px] text-[color:var(--muted)]">You are a regular student right now. Use “Request a role” if you are your class's CR.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {roles.map((r) => (
                <li key={idOf(r)} className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-[color:var(--inset)] px-3 py-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[13.5px] font-semibold text-[color:var(--ink)]">{roleName[r.role] || r.role}</span>
                      <Badge tone={roleTone[r.status] || "neutral"}>{statusLabel[r.status] || r.status}</Badge>
                    </div>
                    <p className="text-[12px] text-[color:var(--muted)] break-words">{scopeOf(r)}</p>
                  </div>
                  {(r.status === "pending" || isApproved(r)) && (
                    <Button size="sm" variant="ghost" className="shrink-0" onClick={() => openDialog("withdraw", r)}>
                      {r.status === "pending" ? "Cancel" : "Step down"}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canManage && (
            <Button size="sm" variant="glass" className="mt-2" onClick={openReq}>Request another role</Button>
          )}
        </details>
      </Card>

      {requests.length === 0 && !reqLoadError && requestsCard}

      {/* request role */}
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
        <div className="@container space-y-4 min-w-0">
          <Field as="select" label="Role" value={req.role} onChange={setR("role")}>
            <option value="cr">Class Representative (one branch and section)</option>
            <option value="admin">College Admin (whole college)</option>
          </Field>
          <Field label="College" value={req.college} onChange={setR("college")} error={reqErrors.college} autoCapitalize="words" maxLength={120} />
          {req.role === "cr" && (
            <div className="space-y-1.5 min-w-0">
              <div className="grid grid-cols-1 @sm:grid-cols-2 gap-3 @sm:gap-4 min-w-0">
                <Choice label="Branch" value={req.branch} options={withCurrent(BRANCHES, req.branch)} onChange={setR("branch")} error={reqErrors.branch} />
                <Choice label="Section" value={req.section} options={withCurrent(SECTIONS, req.section)} onChange={setR("section")} error={reqErrors.section} />
              </div>
              <p className="text-[12px] text-[color:var(--muted)] px-0.5">{SECTION_HINT}</p>
            </div>
          )}
          <Field
            label="Note for the reviewer (optional)"
            hint="Helps the admin trust your request, for example who elected you."
            value={req.requestNote}
            onChange={setR("requestNote")}
            placeholder="Elected CR for CSE-A"
            maxLength={300}
          />
        </div>
      </FormModal>

      {/* new schedule */}
      <FormModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="New official schedule"
        size="xl"
        onSubmit={createSchedule}
        submitLabel="Create draft"
        saving={saving}
        dirty={newDirty}
        error={formError}
      >
        <div className="@container space-y-4 min-w-0">
          <p className="text-[13.5px] leading-relaxed text-[color:var(--muted)]">This creates a draft. Students can't see it until you add your classes and publish.</p>

          {(duplicate || existingId) && (
            <Alert type="warning">
              This class already has a schedule for that semester
              {duplicate && !existingId && duplicate.createdByName && !duplicate.mine ? `, created by ${duplicate.createdByName}` : ""}.{" "}
              <Link
                to={`/cr-studio/${existingId || idOf(duplicate)}`}
                onClick={() => setNewOpen(false)}
                className="font-semibold text-[color:var(--accent-soft)] underline underline-offset-2"
              >
                Open it
              </Link>{" "}
              and add your changes there instead of creating a second one.
            </Alert>
          )}

          <Field label="College" value={form.college || ""} onChange={setF("college")} error={errors.college} autoCapitalize="words" maxLength={120} />
          <div className="grid grid-cols-1 @md:grid-cols-2 gap-3 @md:gap-4 min-w-0">
            <Choice label="Academic year" value={form.academicYear || ""} options={withCurrent(academicYearOptions(), form.academicYear)} onChange={setF("academicYear")} error={errors.academicYear} />
            <Choice label="Semester" value={form.semesterLabel || ""} options={withCurrent(SEMESTERS, form.semesterLabel)} onChange={setF("semesterLabel")} error={errors.semesterLabel} />
            <Choice label="Branch" value={form.branch || ""} options={withCurrent(BRANCHES, form.branch)} onChange={setF("branch")} error={errors.branch} />
            <Choice label="Section" value={form.section || ""} options={withCurrent(SECTIONS, form.section)} onChange={setF("section")} error={errors.section} />
            <Field label="Semester start" type="date" value={form.semesterStart || ""} onChange={setStart} error={errors.semesterStart} />
            <Field label="Semester end" type="date" min={form.semesterStart || undefined} value={form.semesterEnd || ""} onChange={setF("semesterEnd")} error={errors.semesterEnd} />
          </div>
          <p className="text-[12.5px] text-[color:var(--muted)] px-1">
            {SECTION_HINT} Students find your schedule by matching these four values, so they must be the same ones they choose in their setup.
          </p>

          <GroupsEditor groups={groups} setGroups={setGroups} />
        </div>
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

      <ActionDialog
        open={Boolean(archiveTarget)}
        title="Archive this schedule?"
        noteLabel="Note for your history (optional)"
        notePlaceholder="For example: end of semester"
        confirmLabel="Archive"
        tone="danger"
        busy={archiveBusy}
        error={archiveError}
        onConfirm={runArchive}
        onClose={() => setArchiveTarget(null)}
      >
        Use this at the end of the semester. This schedule becomes read-only and attached students&apos; setups are automatically archived.
      </ActionDialog>
    </div>
  );
};

export default CRStudio;
