import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Archive, ArrowLeft, BookOpen, CalendarClock, CalendarRange, ChevronDown, ChevronRight, History, ImagePlus, Layers, Pencil, RefreshCw, Rocket, Undo2, User, Users } from "lucide-react";
import { officialSchedulesApi, scheduleRolesApi, errMsg, toDateInput } from "../api/endpoints";
import { useAuth } from "../context/AuthContext";
import { getCached, isSameSnapshot, setCached } from "../lib/appCache";
import { isNetworkOfflineError } from "../lib/offlineQueue";
import { fromApiGroups, cleanGroups } from "../lib/groups";
import { Alert, Badge, Button, Field, PageSpinner, cx, fmtDate } from "../components/Ui";
import { FormModal, focusFirstInvalid } from "../components/FormKit";
import ActionDialog from "../components/ActionDialog";
import GroupsEditor from "../components/GroupsEditor";
import SemesterMeter from "../components/SemesterMeter";
import ImportFromImages from "../components/ImportFromImages";
import OfficialScheduleEndedPrompt from "../components/OfficialScheduleEndedPrompt";
import SyncStatusPill from "../components/SyncStatusPill";
import { BetaBadge, ImportBetaModal } from "../components/ImportBetaWarning";
import SubjectsPanel from "./cr/SubjectsPanel";
import OfficialRules from "./cr/OfficialRules";
import ItemsPanel from "./cr/ItemsPanel";
import StudentsPanel from "./cr/StudentsPanel";
import HistoryPanel from "./cr/HistoryPanel";

// `short` is the label below xl, `label` from xl up. `hint` explains the open section.
const TABS = [
  { key: "subjects", label: "Subjects", short: "Subjects", hint: "Subjects taught in this class.", icon: BookOpen },
  { key: "rules", label: "Weekly and makeup classes", short: "Weekly", hint: "Weekly timetable and makeup classes.", icon: CalendarClock },
  { key: "items", label: "Exams, holidays and cancellations", short: "Calendar", hint: "Exams, holidays and cancelled classes.", icon: CalendarRange },
  { key: "students", label: "Joined students", short: "Students", hint: "Students following this official schedule.", icon: Users },
  { key: "history", label: "History", short: "History", hint: "Changes made to this schedule.", icon: History },
];
const TAB_KEYS = new Set(TABS.map((t) => t.key));
const tone = { published: "green", draft: "amber", archived: "neutral" };
const statusText = { published: "Live", draft: "Draft", archived: "Archived" };
const statusHint = {
  published: "Students can join. Saved changes sync to them automatically.",
  draft: "Students can't see this schedule until you publish it.",
};

const LIFECYCLE = {
  publish: {
    title: "Publish this schedule?",
    text: "Students in this class will be able to find and join it. After that, every change you save syncs to them automatically.",
    confirmLabel: "Publish",
    tone: "primary",
  },
  unpublish: {
    title: "Move back to draft?",
    text: "Students won't see this schedule until you publish it again.",
    confirmLabel: "Move to draft",
    tone: "primary",
  },
  archive: {
    title: "Archive this schedule?",
    text: "Use this at the end of the semester. An archived schedule becomes read-only.",
    confirmLabel: "Archive",
    tone: "danger",
  },
};

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1";
const PANEL = "oc-card";
// Phones: four equal tiles, icon over label, so actions never wrap unevenly. From sm: a normal button row.
const ACTION = "relative w-full !h-12 flex-col !gap-0.5 !px-1 !text-[11px] leading-tight sm:w-auto sm:!h-10 sm:flex-row sm:!gap-2 sm:!px-3.5 sm:!text-[13px]";

// Inset block: grey, no border. Used in the edit dialog.
const Fact = ({ icon: Icon, label, children, className }) => (
  <div className={cx("rounded-xl bg-[color:var(--inset)] px-3 py-2.5 min-w-0", className)}>
    <p className="flex items-center gap-1.5 text-[12px] text-[color:var(--muted)]">
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {label}
    </p>
    <div className="text-[13.5px] sm:text-[14px] font-semibold text-[color:var(--ink)] mt-1 break-words">{children}</div>
  </div>
);

// Compact one-line detail for the overview. The label is read by screen readers only.
const Meta = ({ icon: Icon, label, children }) => (
  <li className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-[color:var(--inset)] px-2.5 py-1.5 text-[12.5px] font-medium text-[color:var(--ink)]">
    <Icon className="w-3.5 h-3.5 shrink-0 text-[color:var(--muted)]" aria-hidden="true" />
    <span className="sr-only">{label}: </span>
    <span className="min-w-0 break-words">{children}</span>
  </li>
);

// Normal in-flow tab bar (not sticky). Five equal tabs, icon over label on phones.
// Long labels only from xl, so they never run out of room. Arrow keys, Home and End move between tabs.
const SectionTabs = ({ value, onChange, studentsCount }) => {
  const refs = useRef({});
  const onKeyDown = (e) => {
    const i = TABS.findIndex((t) => t.key === value);
    let n = null;
    if (e.key === "ArrowRight") n = (i + 1) % TABS.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = TABS.length - 1;
    if (n === null) return;
    e.preventDefault();
    onChange(TABS[n].key);
    refs.current[TABS[n].key]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Schedule sections"
      onKeyDown={onKeyDown}
      className="grid grid-cols-5 gap-1 sm:gap-1.5 p-1 sm:p-1.5 rounded-2xl bg-[color:var(--surface)] border border-[color:var(--line)] shadow-sm"
    >
      {TABS.map(({ key, label, short, icon: Icon }) => {
        const on = value === key;
        const showCount = key === "students" && typeof studentsCount === "number" && studentsCount > 0;
        return (
          <button
            key={key}
            ref={(el) => (refs.current[key] = el)}
            id={`tab-${key}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls="schedule-panel"
            aria-label={showCount ? `${label} (${studentsCount})` : label}
            title={label}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(key)}
            className={cx(
              "relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 h-14 sm:h-11 min-w-0 px-0.5 sm:px-2.5 rounded-xl text-[10.5px] min-[380px]:text-[11.5px] sm:text-[13px] font-semibold transition-colors motion-reduce:transition-none whitespace-nowrap",
              FOCUS,
              on
                ? "bg-[#4F46E5] text-white shadow-md"
                : "bg-[color:var(--inset)] text-[color:var(--body)] hover:bg-[color:var(--hover)] hover:text-[color:var(--ink)]"
            )}
          >
            <Icon className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate xl:hidden">{short}</span>
            <span className="hidden xl:inline truncate">{label}</span>
            {showCount && (
              <span
                className={cx(
                  // Phones: small corner badge. From md: sits beside the label.
                  "absolute top-0.5 right-0.5 md:static inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] md:text-[10.5px] font-semibold leading-none tabular-nums",
                  on ? "bg-white/25 text-white" : "bg-[color:var(--surface)] text-[color:var(--muted)] border border-[color:var(--line)]"
                )}
              >
                {studentsCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

const CRSchedule = () => {
  const { scheduleId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const cachedSched = getCached(`crSchedule:${scheduleId}`)?.value || null;
  const [schedule, setSchedule] = useState(() => cachedSched?.schedule || null);
  const [isAdmin, setIsAdmin] = useState(() => Boolean(cachedSched?.isAdmin));
  const [loading, setLoading] = useState(() => !cachedSched?.schedule);
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const rawTab = searchParams.get("tab");
  const tab = TAB_KEYS.has(rawTab) ? rawTab : "subjects";
  const tabsRef = useRef(null);
  const setTab = useCallback(
    (next) => {
      const key = TAB_KEYS.has(next) ? next : "subjects";
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (key === "subjects") p.delete("tab");
          else p.set("tab", key);
          return p;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );
  const [version, setVersion] = useState(0); // bump to refresh History after changes
  const [showGroups, setShowGroups] = useState(false);

  /* ---- import from images ---- */
  const [importBetaOpen, setImportBetaOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importKey, setImportKey] = useState(0); // remounts the tab panels so imported rows show up

  /* ---- publish / back to draft / archive ---- */
  const [life, setLife] = useState(null);
  const [lifeBusy, setLifeBusy] = useState(false);
  const [lifeError, setLifeError] = useState("");

  /* ---- edit schedule ---- */
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({});
  const [groups, setGroups] = useState([]);
  const [initial, setInitial] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    if (!scheduleId || scheduleId === "undefined") {
      setError("This schedule link isn't valid.");
      setLoading(false);
      return;
    }
    const cached = getCached(`crSchedule:${scheduleId}`)?.value || null;
    setSyncing(true);
    try {
      const [s, roles] = await Promise.all([officialSchedulesApi.get(scheduleId), scheduleRolesApi.mine().catch(() => [])]);
      // Expose both `_id` and `id` so child panels reading either one work.
      const sid = s?._id || s?.id || scheduleId;
      const nextSchedule = { ...s, _id: sid, id: sid };
      const nextAdmin =
        roles.some((r) => r.role === "admin" && (r.status === "approved" || r.status === "active")) ||
        user?.role === "admin";
      setSchedule((prev) => (isSameSnapshot(prev, nextSchedule) ? prev : nextSchedule));
      setIsAdmin(nextAdmin);
      setCached(`crSchedule:${scheduleId}`, { schedule: nextSchedule, isAdmin: nextAdmin }, { persist: true });
      setOffline(false);
      setError("");
    } catch (e) {
      const offlineHit = isNetworkOfflineError(e);
      setOffline(offlineHit);
      if (!cached?.schedule || !offlineHit) {
        setError(errMsg(e, "We couldn't load this schedule. Please refresh and try again."));
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [scheduleId, user?.role]);

  useEffect(() => {
    load();
  }, [load]);

  const changed = () => setVersion((v) => v + 1);
  const handleStudentsCountLoaded = useCallback((count) => {
    setSchedule((prev) => (prev ? { ...prev, counts: { ...(prev.counts || {}), students: count } } : prev));
  }, []);
  const jumpToStudents = () => {
    setTab("students");
    tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openLife = (kind) => {
    setLifeError("");
    setLife(kind);
  };

  const runLife = async (note) => {
    setLifeBusy(true);
    setLifeError("");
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

  /* ---- edit handlers ----
     The backend only changes the semester dates and the groups of an existing schedule.
     College, academic year, semester, branch and section decide which CRs and students can see
     the schedule, so they are shown read-only and never sent. */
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
    setFormError("");
    setEditOpen(true);
  };

  const setF = (k) => (e) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  // Moving the start date past the end date drags the end date along.
  const setStart = (e) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, semesterStart: v, semesterEnd: f.semesterEnd && f.semesterEnd < v ? v : f.semesterEnd }));
    setErrors((x) => ({ ...x, semesterStart: undefined, semesterEnd: undefined }));
  };

  const dirty = editOpen && JSON.stringify({ f: form, g: groups }) !== initial;

  const saveEdit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const errs = {};
    if (!form.semesterStart) errs.semesterStart = "Pick the start date.";
    if (!form.semesterEnd) errs.semesterEnd = "Pick the end date.";
    else if (form.semesterStart && form.semesterEnd < form.semesterStart) errs.semesterEnd = "Must be on or after the start date.";
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError("Check the highlighted fields.");
      return focusFirstInvalid();
    }

    const { groups: cleaned, error: groupError } = cleanGroups(groups);
    if (groupError) return setFormError(groupError);

    const body = { semesterStart: form.semesterStart, semesterEnd: form.semesterEnd, groups: cleaned };

    setSaving(true);
    setFormError("");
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

  if (loading) return <PageSpinner message="Loading CR schedule..." />;

  if (!schedule) {
    return (
      <div className="max-w-xl mx-auto px-3 sm:px-6 py-14 space-y-4">
        <Alert type="error">{error || "We couldn't find this schedule."}</Alert>
        <Button variant="glass" size="sm" onClick={() => { setLoading(true); load(); }}>
          <RefreshCw className="w-4 h-4" />
          Try again
        </Button>
        <Link to="/cr-studio" className={cx("inline-flex items-center gap-1.5 text-[#4F46E5] text-[14px] font-medium hover:underline rounded", FOCUS)}>
          <ArrowLeft className="w-4 h-4" />
          Back to CR Studio
        </Link>
      </div>
    );
  }

  const archived = schedule.status === "archived";
  const published = schedule.status === "published";
  const lifeCfg = life ? LIFECYCLE[life] : {};
  const groupList = Array.isArray(schedule.groups) ? schedule.groups : [];
  const semesterText = [schedule.semesterLabel, schedule.academicYear].filter(Boolean).join(" · ");
  const activeTab = TABS.find((x) => x.key === tab) || TABS[0];
  const studentCount = schedule.counts?.students ?? 0;

  return (
    // Extra bottom space below lg keeps the last row clear of the bottom navbar.
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-2 pb-24 sm:pt-4 lg:pb-8">
      <Link to="/cr-studio" className={cx("inline-flex items-center gap-1.5 min-h-10 text-[13px] text-[color:var(--muted)] hover:text-[color:var(--ink)] rounded-lg", FOCUS)}>
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        CR Studio
      </Link>

      <OfficialScheduleEndedPrompt
        schedule={schedule}
        className="mb-3"
        onArchive={() => openLife("archive")}
        onEdit={openEdit}
      />

      {/* ---------------- overview ---------------- */}
      <section className={cx(PANEL, "overflow-hidden mb-4")} aria-labelledby="schedule-title">
        <div className="p-3.5 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="hidden sm:flex w-11 h-11 shrink-0 items-center justify-center rounded-xl bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--accent-soft)]" aria-hidden="true">
              <Layers className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 id="schedule-title" className="text-[20px] sm:text-[23px] font-semibold tracking-tight leading-snug text-[color:var(--ink)] break-words">
                  {[schedule.branch, schedule.section && `Section ${schedule.section}`].filter(Boolean).join(" ") || "Schedule"}
                </h1>
                <SyncStatusPill syncing={syncing} offline={offline} onRetry={load} />
              </div>
              {schedule.college && <p className="text-[12.5px] text-[color:var(--muted)] break-words">{schedule.college}</p>}
            </div>

            {/* status and students button: stacked on phones, side by side from sm */}
            <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center sm:gap-3">
              <Badge tone={tone[schedule.status] || "neutral"}>{statusText[schedule.status] || schedule.status}</Badge>
              <button
                type="button"
                onClick={jumpToStudents}
                aria-label={archived ? "View joined students" : `View joined students (${studentCount})`}
                className={cx(
                  "inline-flex h-10 items-center gap-1.5 rounded-full border border-[color:var(--brand-line)] bg-[color:var(--brand-bg)] pl-3 pr-2 text-[13px] font-semibold text-[color:var(--accent-soft)] transition-shadow hover:shadow-md motion-reduce:transition-none",
                  FOCUS
                )}
              >
                <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!archived && <span className="tabular-nums">{studentCount}</span>}
                <span className={archived ? "" : "hidden sm:inline"}>{archived ? "Students" : "joined"}</span>
                <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* details on the left, semester progress on the right on wide screens */}
          <div className="mt-3 grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)] lg:gap-5">
            <div className="min-w-0 space-y-2">
              <ul className="flex flex-wrap gap-1.5">
                <Meta icon={BookOpen} label="Semester">{semesterText || "-"}</Meta>
                <Meta icon={CalendarRange} label="Dates">
                  <span className="tabular-nums">{fmtDate(schedule.semesterStart)} to {fmtDate(schedule.semesterEnd)}</span>
                </Meta>
                {schedule.createdByName && (
                  <Meta icon={User} label="Created by">By {schedule.mine ? "you" : schedule.createdByName}</Meta>
                )}
              </ul>

              {groupList.length > 0 && (
                <div className="rounded-xl border border-[color:var(--line)]">
                  <button
                    type="button"
                    onClick={() => setShowGroups((v) => !v)}
                    aria-expanded={showGroups}
                    aria-controls="schedule-groups"
                    className={cx("flex w-full min-h-11 items-center gap-2 rounded-xl px-3 text-left transition-colors hover:bg-[color:var(--inset)] motion-reduce:transition-none", FOCUS)}
                  >
                    <Users className="w-4 h-4 shrink-0 text-[color:var(--muted)]" aria-hidden="true" />
                    <span className="shrink-0 text-[13px] font-semibold text-[color:var(--ink)]">Groups ({groupList.length})</span>
                    <span className="min-w-0 flex-1 truncate text-right text-[12px] text-[color:var(--muted)]">
                      {!showGroups && groupList.map((g) => g.label || g.key).join(", ")}
                    </span>
                    <ChevronDown className={cx("w-4 h-4 shrink-0 text-[color:var(--muted)] transition-transform motion-reduce:transition-none", showGroups && "rotate-180")} aria-hidden="true" />
                  </button>
                  <div id="schedule-groups" hidden={!showGroups} className="border-t border-[color:var(--line-soft)] p-3">
                    <ul className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                      {groupList.map((g, i) => (
                        <li key={g.key || i}>
                          <Badge tone="brand">{g.label || g.key}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>

            <SemesterMeter start={schedule.semesterStart} end={schedule.semesterEnd} className="min-w-0" />
          </div>

          {archived && <Alert type="warning" className="mt-3">This schedule is archived and read-only.</Alert>}
        </div>

        {/* action bar: status on the left, buttons on the right on wide screens */}
        {!archived && (
          <div className="flex flex-col gap-2.5 border-t border-[color:var(--line-soft)] bg-[color:var(--inset)] px-3.5 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
            <p className="text-[12.5px] text-[color:var(--body)]">{statusHint[schedule.status]}</p>
            <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:gap-2 lg:shrink-0">
              {published ? (
                <Button variant="glass" size="sm" className={ACTION} onClick={() => openLife("unpublish")}>
                  <Undo2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Unpublish
                </Button>
              ) : (
                <Button size="sm" className={ACTION} onClick={() => openLife("publish")}>
                  <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Publish
                </Button>
              )}
              <Button variant="glass" size="sm" className={ACTION} onClick={openEdit}>
                <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
                Edit
              </Button>
              <Button variant="glass" size="sm" className={ACTION} onClick={() => setImportBetaOpen(true)}>
                <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                Import
                <span className="absolute -top-1.5 right-0 sm:static">
                  <BetaBadge />
                </span>
              </Button>
              <Button variant="ghost" size="sm" className={ACTION} onClick={() => openLife("archive")}>
                <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
                Archive
              </Button>
            </div>
          </div>
        )}
      </section>

      <Alert type="error" className="mb-3 sm:mb-4">{error}</Alert>

      {/* ---------------- sections ---------------- */}
      <div ref={tabsRef} className="scroll-mt-20">
        <SectionTabs value={tab} onChange={setTab} studentsCount={schedule.counts?.students} />
      </div>
      <p className="mt-2 mb-3 px-1 text-[12.5px] text-[color:var(--muted)]">
        <span className="font-semibold text-[color:var(--ink)]">{activeTab.label}.</span> {activeTab.hint}
      </p>

      <div role="tabpanel" id="schedule-panel" aria-labelledby={`tab-${tab}`} className="min-w-0">
        {/* key={importKey} remounts the panel after an import so it reloads its data */}
        {tab === "subjects" && <SubjectsPanel key={importKey} scheduleId={scheduleId} readOnly={archived} onChanged={changed} />}
        {tab === "rules" && <OfficialRules key={importKey} schedule={schedule} scheduleId={scheduleId} readOnly={archived} onChanged={changed} />}
        {tab === "items" && <ItemsPanel key={importKey} schedule={schedule} scheduleId={scheduleId} readOnly={archived} onChanged={changed} onImport={!archived ? () => setImportBetaOpen(true) : undefined} />}
        {tab === "students" && <StudentsPanel schedule={schedule} scheduleId={scheduleId} version={version} onCountLoaded={handleStudentsCountLoaded} />}
        {tab === "history" && <HistoryPanel scheduleId={scheduleId} isAdmin={isAdmin} readOnly={archived} version={version} onChanged={changed} />}
      </div>

      {/* import from images */}
      <ImportBetaModal
        open={importBetaOpen}
        onClose={() => setImportBetaOpen(false)}
        onProceed={() => {
          setImportBetaOpen(false);
          setImportOpen(true);
        }}
        subjectLabel="this official schedule"
      />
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

      {/* edit schedule */}
      <FormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit schedule details"
        size="xl"
        onSubmit={saveEdit}
        submitLabel="Save changes"
        saving={saving}
        dirty={dirty}
        error={formError}
      >
        {/* @container: the grid follows the dialog width, so the read-only tiles and date fields never overlap */}
        <div className="@container space-y-4 min-w-0">
          <Alert type="info">
            The college, academic year, semester, branch and section decide which CRs and students can see this schedule, so they can't be changed here. You can change the semester dates and groups (date changes apply to future joins; already-joined students adjust their own setup dates in Settings). If the class details are wrong, archive this schedule and create a new one.
          </Alert>

          <div className="grid grid-cols-1 @sm:grid-cols-2 gap-3 @sm:gap-4 min-w-0">
            <Fact icon={BookOpen} label="Academic year">{schedule.academicYear || "-"}</Fact>
            <Fact icon={BookOpen} label="Semester">{schedule.semesterLabel || "-"}</Fact>
            <Fact icon={Layers} label="Branch">{schedule.branch || "-"}</Fact>
            <Fact icon={Layers} label="Section">{schedule.section || "-"}</Fact>
            <Field label="Semester start" type="date" value={form.semesterStart || ""} onChange={setStart} error={errors.semesterStart} />
            <Field label="Semester end" type="date" min={form.semesterStart || undefined} value={form.semesterEnd || ""} onChange={setF("semesterEnd")} error={errors.semesterEnd} />
          </div>

          <GroupsEditor groups={groups} setGroups={setGroups} lockExisting />
        </div>
      </FormModal>

      {/* publish / back to draft / archive */}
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
    </div>
  );
};

export default CRSchedule;