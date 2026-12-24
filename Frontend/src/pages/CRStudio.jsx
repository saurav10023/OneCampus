import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  CalendarClock,
  ChevronRight,
  Inbox,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  SlidersHorizontal,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { officialSchedulesApi, scheduleRolesApi, errMsg } from "../api/endpoints";
import { cleanGroups } from "../lib/groups";
import { isScheduleEnded } from "../lib/dates";
import { Alert, Badge, Button, Card, EmptyState, Field, PageSpinner, cx, fmtDate } from "../components/Ui";
import { FormModal, focusFirstInvalid } from "../components/FormKit";
import ActionDialog from "../components/ActionDialog";
import OfficialScheduleEndedPrompt from "../components/OfficialScheduleEndedPrompt";
import GroupsEditor from "../components/GroupsEditor";
import SemesterMeter from "../components/SemesterMeter";
import Choice from "../components/Choice";
import { BRANCHES, SECTIONS, SEMESTERS, academicYearOptions, pickOption, withCurrent } from "../lib/academic";

const roleTone = { approved: "green", active: "green", pending: "amber", rejected: "red", revoked: "red", withdrawn: "neutral" };
const statusLabel = { approved: "Approved", active: "Approved", pending: "Awaiting review", rejected: "Rejected", revoked: "Removed", withdrawn: "Withdrawn" };
const roleName = { cr: "Class Representative", admin: "College Admin" };
const schedTone = { published: "green", draft: "amber", archived: "neutral" };
const schedLabel = { published: "Live", draft: "Draft", archived: "Archived" };
// Thin solid status bar on top of a schedule card (colour always paired with the status badge).
const schedAccent = {
  published: "bg-emerald-500",
  draft: "bg-amber-500",
  archived: "bg-[color:var(--line-strong)]",
};
const isApproved = (r) => r.status === "approved" || r.status === "active";

const idOf = (x) => x?._id || x?.id; // works whether the backend returns `_id` or `id`
const scopeOf = (r) => [r.college, r.branch, r.section && `Section ${r.section}`].filter(Boolean).join(" · ");

// The requests endpoint may answer with a bare list or wrap it in an object.
const asList = (data) => (Array.isArray(data) ? data : data?.requests || data?.items || data?.roles || []);

const norm = (v) => String(v || "").trim().toLowerCase();
const semesterNumberOf = (s) => {
  if (Number.isFinite(s?.semesterNumber)) return s.semesterNumber;
  const m = String(s?.semesterLabel || "").match(/\d+/);
  return m ? Number(m[0]) : null;
};

const EXISTING_PREFIX = "existingScheduleId:";

const STEPS = [
  { icon: ShieldCheck, title: "Request your role", text: "Tell us your college, branch and section." },
  { icon: Users, title: "A college admin approves", text: "They check that you are your class's CR." },
  { icon: Rocket, title: "Publish your schedule", text: "Students join it and stay in sync with you." },
];

const STATUS_FILTERS = [
  { key: "all", label: "All" },
  { key: "published", label: "Live" },
  { key: "draft", label: "Drafts" },
  { key: "archived", label: "Archived" },
];

const OWNER_FILTERS = [
  { key: "all", label: "Everyone" },
  { key: "mine", label: "Mine" },
  { key: "others", label: "Classmates" },
];

const SORTS = [
  { key: "updated", label: "Recently updated" },
  { key: "semester", label: "Semester, newest first" },
  { key: "students", label: "Most students" },
  { key: "name", label: "Branch and section" },
];

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1";

// 16px text on phones stops iOS zooming into the field.
const selectCls =
  "h-10 min-w-0 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] px-3 text-[16px] sm:text-[13.5px] text-[color:var(--ink)] outline-none transition-colors " +
  "hover:border-[color:var(--line-strong)] focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/25";

const PANEL = "p-3 sm:p-4 mb-2.5";

// One figure on a schedule card.
const Count = ({ value, label }) => (
  <div className="min-w-0 py-1 text-center">
    <dd className="text-[13.5px] font-semibold leading-tight text-[color:var(--ink)] tabular-nums">{value}</dd>
    <dt className="truncate text-[10.5px] leading-tight text-[color:var(--muted)]">{label}</dt>
  </div>
);

const blankReq = { college: "", role: "cr", branch: "", section: "", requestNote: "" };

// Removes repeated schedules (same id) while keeping the first one seen.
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
  const [roles, setRoles] = useState([]);
  const [schedules, setSchedules] = useState([]); // live + draft + archived, every creator
  const [requests, setRequests] = useState([]);
  const [reqLoadError, setReqLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  /* ---- list filters ---- */
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("published"); // opens on Live
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [semFilter, setSemFilter] = useState("all");
  const [sort, setSort] = useState("updated");
  const [showFilters, setShowFilters] = useState(false); // phones only; always visible from sm

  const approvedRoles = roles.filter(isApproved);
  // A college admin is either approved through a schedule role, or has the account-level admin role.
  const isAdmin = approvedRoles.some((r) => r.role === "admin") || user?.role === "admin";
  const hasAccountCr = user?.role === "cr" && Boolean(user?.branch && user?.section);
  const canManage = approvedRoles.length > 0 || isAdmin || hasAccountCr;
  const hasPending = roles.some((r) => r.status === "pending");

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await scheduleRolesApi.mine();
      setRoles(r);
      const ok = r.filter(isApproved);
      const admin = ok.some((x) => x.role === "admin") || user?.role === "admin";
      const crAccount = user?.role === "cr" && Boolean(user?.branch && user?.section);

      if (ok.length || admin || crAccount) {
        // The backend hides archived schedules unless asked, so fetch them separately.
        // The list holds every schedule of the CR's class or all schedules for an admin, whoever created it.
        // allSettled: one failing request must not hide the other, and must never look like "no schedules".
        const [activeRes, archivedRes] = await Promise.allSettled([
          officialSchedulesApi.list(),
          officialSchedulesApi.list({ status: "archived" }),
        ]);

        if (activeRes.status === "rejected") {
          console.error(
            "Schedule list failed:",
            activeRes.reason?.response?.status,
            activeRes.reason?.response?.data || activeRes.reason
          );
          setSchedules([]);
          setError(errMsg(activeRes.reason, "We couldn't load your schedules. Please refresh and try again."));
        } else {
          let archived = [];
          if (archivedRes.status === "fulfilled") {
            archived = archivedRes.value;
          } else {
            console.error(
              "Archived schedule list failed:",
              archivedRes.reason?.response?.status,
              archivedRes.reason?.response?.data || archivedRes.reason
            );
            setError("Archived schedules couldn't be loaded. Your live and draft schedules are shown.");
          }
          setSchedules(dedupeById([...activeRes.value, ...archived]));
        }
      } else {
        setSchedules([]);
      }

      // Admins load the waiting requests. This does not depend on the admin also being a CR,
      // and a failure is shown instead of looking like an empty list.
      if (admin) {
        try {
          setRequests(asList(await scheduleRolesApi.requests({ status: "pending" })));
          setReqLoadError("");
        } catch (e) {
          console.error("Role requests failed:", e?.response?.status, e?.response?.data || e);
          setRequests([]);
          setReqLoadError(errMsg(e, "Could not load role requests."));
        }
      } else {
        setRequests([]);
        setReqLoadError("");
      }
    } catch (e) {
      setError(errMsg(e, "We couldn't load your roles. Please refresh and try again."));
    } finally {
      setLoading(false);
    }
  }, [user?.branch, user?.role, user?.section]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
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
    // Single spaces and trimmed, so "ABC  College " and "ABC College" are the same college.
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

  /* ---- withdraw / approve / reject, all through one dialog ---- */
  const [dialog, setDialog] = useState(null); // { kind, role }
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
  const [existingId, setExistingId] = useState(""); // set when the server says the class already has a schedule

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

  // Moving the start date past the end date drags the end date along.
  const setStart = (e) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, semesterStart: v, semesterEnd: f.semesterEnd && f.semesterEnd < v ? v : f.semesterEnd }));
    setErrors((x) => ({ ...x, semesterStart: undefined, semesterEnd: undefined }));
  };

  const newDirty = newOpen && JSON.stringify({ f: form, g: groups }) !== newInitial;

  // A schedule for the same year, semester, branch and section that is not archived. Checked while
  // the CR fills the form, so they find a classmate's schedule before trying to create a second one.
  const duplicate = useMemo(() => {
    if (!newOpen || !form.academicYear || !form.semesterLabel || !form.branch || !form.section) return null;
    const sem = semesterNumberOf({ semesterLabel: form.semesterLabel });
    return (
      schedules.find(
        (s) =>
          s.status !== "archived" &&
          norm(s.academicYear) === norm(form.academicYear) &&
          semesterNumberOf(s) === sem &&
          norm(s.branch) === norm(form.branch) &&
          norm(s.section) === norm(form.section)
      ) || null
    );
  }, [newOpen, form.academicYear, form.semesterLabel, form.branch, form.section, schedules]);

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
      await load();
    } catch (err) {
      // 409: the server names the schedule that is already there, so offer a link to it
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
      await load();
    } catch (e) {
      setArchiveError(errMsg(e, "We couldn't archive this schedule. Please try again."));
    } finally {
      setArchiveBusy(false);
    }
  };

  /* ---- list: counts, semester options, filtered and sorted view ---- */
  const endedSchedules = useMemo(
    () => schedules.filter((s) => isScheduleEnded({ endDate: s.semesterEnd, status: s.status })),
    [schedules]
  );
  const live = schedules.filter((s) => s.status === "published").length;
  const drafts = schedules.filter((s) => s.status === "draft").length;
  const archivedCount = schedules.filter((s) => s.status === "archived").length;
  const notArchived = schedules.length - archivedCount;

  const semesterOptions = useMemo(() => {
    const nums = new Set();
    schedules.forEach((s) => {
      const n = semesterNumberOf(s);
      if (n !== null) nums.add(n);
    });
    return [...nums].sort((a, b) => b - a);
  }, [schedules]);

  const view = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = schedules.filter((s) => {
      // Archived schedules only show under the Archived filter, like the backend default
      if (statusFilter === "archived" ? s.status !== "archived" : s.status === "archived") return false;
      if (statusFilter !== "all" && statusFilter !== "archived" && s.status !== statusFilter) return false;
      if (ownerFilter === "mine" && !s.mine) return false;
      if (ownerFilter === "others" && s.mine) return false;
      if (semFilter !== "all" && semesterNumberOf(s) !== Number(semFilter)) return false;
      if (needle) {
        const hay = [s.branch, s.section, s.semesterLabel, s.academicYear, s.college, s.createdByName].join(" ").toLowerCase();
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
  }, [schedules, q, statusFilter, ownerFilter, semFilter, sort]);

  const filtersActive = q.trim() || ownerFilter !== "all" || semFilter !== "all";
  const clearFilters = () => {
    setQ("");
    setOwnerFilter("all");
    setSemFilter("all");
  };

  const statusCount = (key) => {
    if (key === "all") return notArchived;
    if (key === "published") return live;
    if (key === "draft") return drafts;
    return archivedCount;
  };

  const extraFilters = [ownerFilter, semFilter].filter((v) => v !== "all").length;

  if (loading) return <PageSpinner message="Loading CR Studio..." />;

  const requestsCard = isAdmin && (
    <Card className={PANEL}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold text-[color:var(--ink)]">
          <Inbox className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
          Role requests
          {requests.length > 0 && <Badge tone="amber">{requests.length}</Badge>}
        </h2>
        <Button size="sm" variant="ghost" onClick={load}>Refresh</Button>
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
        <h1 className="min-w-0 truncate text-[21px] sm:text-[24px] font-semibold tracking-tight text-[color:var(--ink)]">CR Studio</h1>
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

      {/* admins see waiting requests (or a load error) first: it is the thing that needs action */}
      {(requests.length > 0 || reqLoadError) && requestsCard}

      {canManage &&
        (schedules.length === 0 ? (
          // When loading failed, the error alert above explains it. Never claim "no schedules" then.
          error ? (
            <div className="mb-2.5">
              <Button variant="glass" onClick={refresh} disabled={refreshing}>
                <RefreshCw className={cx("w-4 h-4", refreshing && "animate-spin motion-reduce:animate-none")} />
                Try again
              </Button>
            </div>
          ) : (
            <div className="mb-2.5">
              <EmptyState
                title="No official schedules yet"
                text="Create a draft, add your subjects and weekly classes, then publish it so your class can join."
                action={<Button onClick={openNew}><Plus className="w-4 h-4" />New schedule</Button>}
              />
            </div>
          )
        ) : (
          <section className="mb-2.5">
            {/* search, then status tabs; the rest is tucked behind the filter button on phones */}
            <div className="mb-2.5 space-y-2">
              <div className="flex flex-wrap gap-2">
                <label className="relative flex-1 min-w-0">
                  <span className="sr-only">Search schedules</span>
                  <Search className="w-4 h-4 text-[color:var(--faint)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search schedules"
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
                  {extraFilters > 0 && <span aria-hidden="true" className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#4F46E5]" />}
                </button>
                <div className={cx("w-full grid-cols-2 gap-2 sm:flex sm:w-auto", showFilters ? "grid" : "hidden")}>
                  <select value={semFilter} onChange={(e) => setSemFilter(e.target.value)} className={selectCls} aria-label="Filter by semester">
                    <option value="all">All semesters</option>
                    {semesterOptions.map((n) => (
                      <option key={n} value={n}>Semester {n}</option>
                    ))}
                  </select>
                  <select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} className={selectCls} aria-label="Filter by creator">
                    {OWNER_FILTERS.map((f) => (
                      <option key={f.key} value={f.key}>{f.label}</option>
                    ))}
                  </select>
                  <select value={sort} onChange={(e) => setSort(e.target.value)} className={cx(selectCls, "col-span-2")} aria-label="Sort schedules">
                    {SORTS.map((s) => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 min-[420px]:grid-cols-4 gap-1 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] p-1 sm:max-w-md" role="group" aria-label="Status">
                {STATUS_FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={statusFilter === f.key}
                    onClick={() => setStatusFilter(f.key)}
                    className={cx(
                      "h-9 min-w-0 rounded-lg text-[12.5px] font-semibold whitespace-nowrap transition-colors",
                      FOCUS,
                      statusFilter === f.key ? "bg-[#4F46E5] text-white" : "text-[color:var(--body)] hover:bg-[color:var(--surface)]"
                    )}
                  >
                    {f.label}
                    <span className="ml-1 text-[11px] opacity-70 tabular-nums">{statusCount(f.key)}</span>
                  </button>
                ))}
              </div>
            </div>

            {filtersActive && (
              <div className="flex items-center justify-between gap-2 mb-2 px-1 text-[12.5px] text-[color:var(--muted)]" aria-live="polite">
                <span className="tabular-nums">Showing {view.length} of {statusCount(statusFilter)}</span>
                <button type="button" onClick={clearFilters} className={cx("inline-flex items-center gap-1 rounded font-medium text-[#4F46E5] hover:underline", FOCUS)}>
                  <X className="w-3 h-3" aria-hidden="true" />Clear filters
                </button>
              </div>
            )}

            {view.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[color:var(--line-strong)] px-4 py-6 text-center text-[13px] text-[color:var(--muted)]">
                {filtersActive
                  ? "No schedules match these filters."
                  : { published: "No live schedules yet. Check Drafts to publish one.", draft: "No drafts.", archived: "No archived schedules." }[statusFilter] || "No schedules here."}
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {view.map((s) => {
                  const sid = idOf(s);
                  const counts = s.counts || {};
                  return (
                    <Card key={sid} className="group relative h-full overflow-hidden p-3 flex flex-col gap-2 transition-colors hover:border-[color:var(--line-strong)]">
                      <span aria-hidden="true" className={cx("absolute inset-y-0 left-0 w-[3px]", schedAccent[s.status] || schedAccent.archived)} />

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-[14.5px] font-semibold leading-snug text-[color:var(--ink)] break-words">
                            <Link
                              to={`/cr-studio/${sid}`}
                              className={cx("after:absolute after:inset-0 rounded-md", FOCUS)}
                            >
                              {[s.branch, s.section && `Section ${s.section}`].filter(Boolean).join(" ") || "Schedule"}
                            </Link>
                          </h3>
                          <p className="truncate text-[11.5px] text-[color:var(--muted)]">{[s.semesterLabel, s.academicYear, s.college].filter(Boolean).join(" · ")}</p>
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
                        <span className="flex shrink-0 items-center text-[12px] font-semibold text-[#4F46E5]">
                          Open<ChevronRight className="w-4 h-4" aria-hidden="true" />
                        </span>
                      </div>
                    </Card>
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
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex min-w-0 gap-3 rounded-xl bg-[color:var(--inset)] p-3">
                <Icon className="mt-0.5 w-[18px] h-[18px] shrink-0 text-[#4F46E5]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[color:var(--ink)]">{i + 1}. {title}</p>
                  <p className="text-[12.5px] leading-snug text-[color:var(--muted)]">{text}</p>
                </div>
              </li>
            ))}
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
            <ShieldCheck className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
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
        {/* @container: grids follow the dialog width, so fields never overlap */}
        <div className="@container space-y-4 min-w-0">
          <Field as="select" label="Role" value={req.role} onChange={setR("role")}>
            <option value="cr">Class Representative (one branch and section)</option>
            <option value="admin">College Admin (whole college)</option>
          </Field>
          <Field label="College" value={req.college} onChange={setR("college")} error={reqErrors.college} autoCapitalize="words" maxLength={120} />
          {req.role === "cr" && (
            <div className="grid grid-cols-1 @sm:grid-cols-2 gap-3 @sm:gap-4 min-w-0">
              <Choice label="Branch" value={req.branch} options={withCurrent(BRANCHES, req.branch)} onChange={setR("branch")} error={reqErrors.branch} />
              <Choice label="Section" value={req.section} options={withCurrent(SECTIONS, req.section)} onChange={setR("section")} error={reqErrors.section} />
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
                className="font-semibold text-[#4F46E5] underline underline-offset-2"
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
            Students find your schedule by matching these four values, so they must be the same ones they choose in their setup.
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