import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  Target,
  ImagePlus,
  Link2,
  Settings,
  Share2,
  Timer,
  UserPen,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { setupsApi, errMsg } from "../api/endpoints";
import { getCached, isSameSnapshot, setCached } from "../lib/appCache";
import { isNetworkOfflineError } from "../lib/offlineQueue";
import { Alert, Button, Card, cx, fmtDate } from "../components/Ui";
import SyncStatusPill from "../components/SyncStatusPill";
import SubjectsTab from "./setup/SubjectsTab";
import ClassesTab from "./setup/ClassesTab";
import CalendarTab from "./setup/CalendarTab";
import SettingsTab from "./setup/SettingsTab";
import OfficialJoin from "../components/OfficialJoin";
import OfficialConnectPrompt from "../components/OfficialConnectPrompt";
import SetupEndedPrompt from "../components/SetupEndedPrompt";
import ImportToSetup from "../components/ImportToSetup";
import { BetaBadge, ImportBetaModal } from "../components/ImportBetaWarning";
import { FadeIn, Flash, SemesterBar, Skeleton, useFlash } from "../components/Ux";
import "../styles/tones";

// `short` is the label under the icon on phones, `label` shows from sm up.
const TABS = [
  { key: "subjects", label: "Subjects", short: "Subjects", icon: BookOpen },
  { key: "classes", label: "Classes", short: "Classes", icon: CalendarClock },
  { key: "calendar", label: "Calendar", short: "Calendar", icon: CalendarRange },
  { key: "official", label: "Official schedule", short: "Official", icon: Link2 },
  { key: "settings", label: "Settings", short: "Settings", icon: Settings },
];

const FOCUS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--surface)]";

/* Days between today and a date (negative once it has passed). */
const daysUntil = (d) => {
  if (!d) return null;
  const end = new Date(String(d).slice(0, 10) + "T00:00:00");
  if (Number.isNaN(end.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((end - today) / 86400000);
};

const semesterNote = (setup) => {
  const toEnd = daysUntil(setup.endDate);
  const toStart = daysUntil(setup.startDate);
  if (toStart != null && toStart > 0) return `Starts in ${toStart} day${toStart === 1 ? "" : "s"}`;
  if (toEnd == null) return null;
  if (toEnd < 0) return "Semester ended";
  if (toEnd === 0) return "Last day today";
  return `${toEnd} day${toEnd === 1 ? "" : "s"} left`;
};

// Small inline fact: tinted icon + text.
const Fact = ({ icon: Icon, label, children }) => (
  <li className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-[color:var(--line-soft)] bg-[color:var(--inset)] px-2 py-1">
    <Icon className="ac-tx h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    <span className="sr-only">{label}: </span>
    <span className="min-w-0 text-[12px] font-medium tabular-nums text-[color:var(--body)]">{children}</span>
  </li>
);

/* Equal-width icon tabs on phones, a pill row from sm up.
   Arrow keys, Home and End move between tabs. */
const SectionTabs = ({ tabs, value, onChange }) => {
  const refs = useRef({});

  const onKeyDown = (e) => {
    const i = tabs.findIndex((t) => t.key === value);
    let n = null;
    if (e.key === "ArrowRight") n = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = tabs.length - 1;
    if (n === null) return;
    e.preventDefault();
    onChange(tabs[n].key);
    refs.current[tabs[n].key]?.focus();
  };

  return (
    <div className="mb-3 sm:overflow-x-auto sm:[scrollbar-width:none] sm:[&::-webkit-scrollbar]:hidden">
      <div
        role="tablist"
        aria-label="Setup sections"
        onKeyDown={onKeyDown}
        className={cx(
          "grid gap-0.5 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] p-0.5 sm:inline-flex sm:max-w-full",
          tabs.length === 4 ? "grid-cols-4" : "grid-cols-5"
        )}
      >
        {tabs.map(({ key, label, short, icon: Icon }) => {
          const on = value === key;
          return (
            <button
              key={key}
              ref={(el) => {
                refs.current[key] = el;
              }}
              id={`setup-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls="setup-panel"
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(key)}
              className={cx(
                "flex h-11 min-w-0 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-[10px] px-0.5 text-[10.5px] font-semibold transition-colors sm:h-8 sm:flex-row sm:gap-1.5 sm:px-3 sm:text-[13px]",
                FOCUS,
                on ? "ac-bg text-white shadow-sm" : "text-[color:var(--body)] hover:bg-[color:var(--surface)]"
              )}
            >
              <Icon className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span className="max-w-full truncate sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// Soft tag. Brand for neutral facts, warn for the archived notice.
const Chip = ({ children, tone = "brand" }) => (
  <span className={cx("tn tn-soft inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", tone === "amber" ? "tn-warn" : "tn-brand")}>
    {children}
  </span>
);

const SetupDetail = () => {
  const { setupId } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [params, setParams] = useSearchParams();

  const cachedDetail = getCached(`setup:${setupId}:detail`)?.value || null;
  const [setup, setSetup] = useState(() => cachedDetail);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(() => !cachedDetail);
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [activating, setActivating] = useState(false);
  const [flashMsg, flash] = useFlash();

  // import from images
  const [importBetaOpen, setImportBetaOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importKey, setImportKey] = useState(0); // remounts the open tab so imported rows show up

  // The open tab lives in the URL (?tab=classes) so a refresh or shared link keeps it.
  const visibleTabs = user?.campusMode === "general" ? TABS.filter((t) => t.key !== "official") : TABS;
  const wanted = params.get("tab");
  const tab = visibleTabs.some((t) => t.key === wanted) ? wanted : "subjects";
  const setTab = (key) => setParams({ tab: key }, { replace: true });

  useEffect(() => {
    let alive = true;
    const cached = getCached(`setup:${setupId}:detail`)?.value || null;
    if (cached) setSetup(cached);
    setLoading(!cached);
    setSyncing(true);
    setupsApi
      .get(setupId)
      .then((s) => {
        if (!alive) return;
        setSetup((prev) => (isSameSnapshot(prev, s) ? prev : s));
        if (s && s.status !== "archived") {
          setCached(`setup:${setupId}:detail`, s, { persist: true });
        }
        setOffline(false);
      })
      .catch((e) => {
        if (!alive) return;
        const offlineHit = isNetworkOfflineError(e);
        setOffline(offlineHit);
        if (!cached || !offlineHit) {
          setError(errMsg(e, "Could not load this setup"));
        }
      })
      .finally(() => {
        if (alive) {
          setLoading(false);
          setSyncing(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [setupId]);

  const makeCurrent = async () => {
    setActivating(true);
    setError("");
    try {
      await setupsApi.activate(setupId);
      await refreshUser();
      flash("This is now your current setup");
    } catch (e) {
      setError(errMsg(e, "Could not make this setup current"));
    } finally {
      setActivating(false);
    }
  };

  const readOnlySetup = setup?.status === "archived";
  useEffect(() => {
    if (!setup || readOnlySetup || params.get("action") !== "import") return;
    setImportBetaOpen(true);
    const next = new URLSearchParams(params);
    next.delete("action");
    setParams(next, { replace: true });
  }, [setup, readOnlySetup, params, setParams]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-3 min-[380px]:px-3.5 sm:px-6 py-3 sm:py-6 space-y-3" aria-busy="true" aria-label="Loading setup">
        <Skeleton className="h-8 w-24 rounded-lg" />
        <Skeleton className="h-44 md:h-32 rounded-2xl" />
        <Skeleton className="h-12 sm:h-9 w-full sm:w-[30rem] rounded-xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }

  if (error && !setup) {
    return (
      <div className="max-w-xl mx-auto px-3 sm:px-6 py-14 space-y-4">
        <Alert type="error">{error || "Setup not found."}</Alert>
        <Link to="/setups" className={cx("ac-tx inline-flex items-center gap-1.5 h-9 text-[14px] font-medium hover:underline rounded", FOCUS)}>
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />Back to setups
        </Link>
      </div>
    );
  }

  if (!setup) {
    return (
      <div className="max-w-xl mx-auto px-3 sm:px-6 py-14 space-y-4">
        <Alert type="warning">This setup was deleted or is no longer available.</Alert>
        <Link to="/setups" className={cx("ac-tx inline-flex items-center gap-1.5 h-9 text-[14px] font-medium hover:underline rounded", FOCUS)}>
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />Back to all setups
        </Link>
      </div>
    );
  }

  const readOnly = setup.status === "archived";
  const isCurrent = setup._id === user?.activeSetupId && !readOnly;
  const scope = [setup.branch, setup.section && `Section ${setup.section}`, setup.semesterLabel, setup.academicYear].filter(Boolean).join(" · ");
  const note = semesterNote(setup);
  const facts = (
    <>
      <Fact icon={Timer} label="Semester">
        {fmtDate(setup.startDate)} → {fmtDate(setup.endDate)}
        {note && <span className="text-[color:var(--muted)]"> · {note}</span>}
      </Fact>
      <Fact icon={Target} label="Attendance target">
        {setup.targetPercentage != null ? `${setup.targetPercentage}% target` : "No target"}
      </Fact>
      <Fact icon={setup.officialScheduleId ? Link2 : UserPen} label="Source">
        {setup.officialScheduleId ? "CR's schedule" : "Added by you"}
      </Fact>
    </>
  );

  return (
    <div className="max-w-5xl mx-auto px-3 min-[380px]:px-3.5 sm:px-6 py-3 sm:py-6">
      <Link
        to="/setups"
        className={cx("inline-flex items-center gap-1 h-8 mb-1.5 text-[12.5px] font-medium text-[color:var(--muted)] hover:text-[color:var(--ink)] rounded-lg transition-colors", FOCUS)}
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />All setups
      </Link>

      <FadeIn>
        <Card className="relative overflow-hidden p-3 sm:p-4 mb-3">
          {/* 3px bar: indigo for the current setup, grey otherwise */}
          <span aria-hidden="true" className={cx("absolute left-0 top-0 bottom-0 w-[3px]", isCurrent ? "ac-bg" : "bg-[color:var(--line-strong)]")} />

          <div className="flex flex-col gap-2.5 md:flex-row md:items-start md:justify-between md:gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h1 className="min-w-0 text-[19px] sm:text-[22px] font-semibold tracking-tight leading-tight text-[color:var(--ink)] break-words">{setup.name}</h1>
                <SyncStatusPill syncing={syncing} offline={offline} />
                {isCurrent && (
                  <Chip>
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />Current
                  </Chip>
                )}
                {readOnly && <Chip tone="amber">Archived</Chip>}
              </div>
              {scope && <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5 break-words">{scope}</p>}
            </div>

            {/* actions: one equal-width row on phones, top right from md up */}
            <div className="order-last flex flex-wrap gap-2 md:order-none md:shrink-0">
              {!readOnly && !setup.sourcePublicationId && (
                <Button
                  size="sm"
                  variant="glass"
                  className="flex-1 md:flex-none"
                  onClick={() => setParams({ tab: "settings", section: "share" }, { replace: true })}
                >
                  <Share2 className="w-4 h-4" />
                  <span>{setup.publishedAs ? "Shared" : "Share"}</span>
                </Button>
              )}
              {!readOnly && (
                <Button size="sm" variant="glass" className="flex-1 md:flex-none" onClick={() => setImportBetaOpen(true)}>
                  <ImagePlus className="w-4 h-4" />
                  <span>Import<span className="hidden sm:inline"> images</span></span>
                  <BetaBadge className="ml-0.5" />
                </Button>
              )}
              {isCurrent ? (
                <Link
                  to="/dashboard"
                  className={cx("ac-btn inline-flex flex-1 md:flex-none items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-[13px] font-medium whitespace-nowrap transition-colors active:scale-[0.98]", FOCUS)}
                >
                  Today&apos;s classes <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              ) : (
                !readOnly && (
                  <Button size="sm" variant="glass" className="flex-1 md:flex-none" loading={activating} onClick={makeCurrent}>
                    <CheckCircle2 className="w-4 h-4" />Make current
                  </Button>
                )
              )}
            </div>

            {/* on phones the facts sit above the action row */}
            <ul className="flex flex-wrap gap-1.5 md:hidden">{facts}</ul>
          </div>

          <ul className="mt-2.5 hidden flex-wrap gap-1.5 md:flex">{facts}</ul>

          {!readOnly && (
            <div className="mt-2.5">
              <SemesterBar start={setup.startDate} end={setup.endDate} />
            </div>
          )}
        </Card>
      </FadeIn>

      {(error || flashMsg || readOnly) && (
        <div className="space-y-2.5 mb-3" aria-live="polite">
          <Alert type="error">{error}</Alert>
          <Flash message={flashMsg} />
          {readOnly && <Alert type="warning">This setup is archived and read-only. You can look around, but changes are turned off.</Alert>}
        </div>
      )}

      <OfficialConnectPrompt
        setup={setup}
        className="mb-3"
        onJoined={() => {
          setImportKey((k) => k + 1);
          setupsApi.get(setupId).then(setSetup).catch(() => {});
          refreshUser();
        }}
      />

      <SetupEndedPrompt
        setup={setup}
        className="mb-3"
        onExtend={() => setTab("settings")}
        onArchived={() => {
          setupsApi.get(setupId).then(setSetup).catch(() => {});
          flash("Setup archived");
        }}
        onDeleted={() => navigate("/setups", { replace: true })}
      />

      <SectionTabs tabs={visibleTabs} value={tab} onChange={setTab} />

      {/* key includes importKey so the open tab reloads its data after an import */}
      <div role="tabpanel" id="setup-panel" aria-labelledby={`setup-tab-${tab}`} tabIndex={-1} className="focus:outline-none">
        <FadeIn key={`${tab}-${importKey}`}>
          {tab === "subjects" && <SubjectsTab setupId={setupId} readOnly={readOnly} />}
          {tab === "classes" && <ClassesTab setupId={setupId} setup={setup} readOnly={readOnly} />}
          {tab === "calendar" && <CalendarTab setupId={setupId} readOnly={readOnly} onImport={!readOnly ? () => setImportBetaOpen(true) : undefined} />}
          {tab === "official" && (
            <OfficialJoin
              setupId={setupId}
              readOnly={readOnly}
              autoOpenChangeGroups={params.get("changeGroups") === "1"}
              onAutoOpenHandled={() => {
                const next = new URLSearchParams(params);
                next.delete("changeGroups");
                setParams(next, { replace: true });
              }}
              onJoined={() => {
                setImportKey((k) => k + 1);
                setupsApi.get(setupId).then(setSetup).catch(() => {});
                refreshUser();
              }}
            />
          )}
          {tab === "settings" && <SettingsTab setup={setup} onUpdated={setSetup} readOnly={readOnly} />}
        </FadeIn>
      </div>

      <ImportBetaModal
        open={importBetaOpen}
        onClose={() => setImportBetaOpen(false)}
        onProceed={() => {
          setImportBetaOpen(false);
          setImportOpen(true);
        }}
        subjectLabel="this setup"
      />

      <ImportToSetup
        open={importOpen}
        onClose={() => setImportOpen(false)}
        setup={setup}
        onDone={() => {
          setImportKey((k) => k + 1);
          flash("Import finished");
        }}
      />
    </div>
  );
};

export default SetupDetail;