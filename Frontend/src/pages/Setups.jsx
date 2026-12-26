import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Archive, ArrowRight, CalendarDays, CheckCircle2, ChevronRight, ClipboardCheck, Layers, Link2, Plus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getCachedSetupsList, setupsApi, errMsg } from "../api/endpoints";
import { isSameSnapshot } from "../lib/appCache";
import { isNetworkOfflineError } from "../lib/offlineQueue";
import { isScheduleEnded } from "../lib/dates";
import { Alert, Badge, Button, Card, PageHeader, cx, fmtDate } from "../components/Ui";
import OfficialConnectPrompt from "../components/OfficialConnectPrompt";
import SetupEndedPrompt from "../components/SetupEndedPrompt";
import SyncStatusPill from "../components/SyncStatusPill";
import { ConfirmDialog, FadeIn, Flash, SemesterBar, SkeletonCards, Tabs, useFlash } from "../components/Ux";
import "../styles/tones";

/* Creating a setup always happens in the onboarding flow (create, then join the class schedule).
   Change this if your onboarding route is different. */
const NEW_SETUP_PATH = "/onboarding/setup";

const FOCUS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--surface)]";

const BTN = "inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors active:scale-[0.98]";
const PRIMARY = cx("ac-btn", BTN, FOCUS);
const SECONDARY = cx(BTN, "border border-[color:var(--line)] bg-[color:var(--surface)] text-[color:var(--ink)] hover:bg-[color:var(--inset)]", FOCUS);

const scopeOf = (s) => [s.branch, s.section && `Section ${s.section}`, s.semesterLabel, s.academicYear].filter(Boolean).join(" · ");

const STEPS = [
  { icon: Layers, title: "Create a setup", text: "Name your semester and set its start and end dates." },
  { icon: Link2, title: "Join your class schedule", text: "Follow your CR's official timetable, or add subjects yourself." },
  { icon: ClipboardCheck, title: "Mark attendance", text: "Tap present or absent each day and watch your percentage." },
];

const Dates = ({ setup }) => (
  <p className="flex items-center gap-1.5 text-[12px] text-[color:var(--muted)] tabular-nums">
    <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
    {fmtDate(setup.startDate)} → {fmtDate(setup.endDate)}
  </p>
);

const Setups = () => {
  const { user, refreshUser } = useAuth();
  const [searchParams] = useSearchParams();

  const [all, setAll] = useState(() => getCachedSetupsList("") || []);
  const [filter, setFilter] = useState(() => {
    const f = searchParams.get("filter");
    return ["all", "active", "archived"].includes(f) ? f : "all";
  });

  useEffect(() => {
    const f = searchParams.get("filter");
    if (["all", "active", "archived"].includes(f)) setFilter(f);
  }, [searchParams]);
  const [loading, setLoading] = useState(() => !getCachedSetupsList(""));
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [flashMsg, flash] = useFlash();

  const [toArchive, setToArchive] = useState(null);

  const load = useCallback(async () => {
    setError("");
    setSyncing(true);
    try {
      const next = await setupsApi.list();
      setAll((prev) => (isSameSnapshot(prev, next) ? prev : next));
      setOffline(false);
    } catch (e) {
      const offlineHit = isNetworkOfflineError(e);
      setOffline(offlineHit);
      if (!getCachedSetupsList("") || !offlineHit) {
        setError(errMsg(e, "Could not load setups"));
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const current = useMemo(() => all.find((s) => s._id === user?.activeSetupId && s.status !== "archived"), [all, user]);
  const endedSetups = useMemo(() => {
    const list = all.filter((s) => isScheduleEnded({ endDate: s.endDate, timezone: s.timezone, status: s.status }));
    return current ? [...list.filter((s) => s._id === current._id), ...list.filter((s) => s._id !== current._id)] : list;
  }, [all, current]);
  const counts = useMemo(
    () => ({
      all: all.length,
      active: all.filter((s) => s.status !== "archived").length,
      archived: all.filter((s) => s.status === "archived").length,
    }),
    [all]
  );

  const showHero = Boolean(current) && filter !== "archived";
  const visible = all
    .filter((s) => (filter === "all" ? true : filter === "archived" ? s.status === "archived" : s.status !== "archived"))
    .filter((s) => !(showHero && s._id === current._id));

  const act = async (id, fn, failText, okText) => {
    setBusyId(id);
    setError("");
    try {
      await fn(id);
      await Promise.all([load(), refreshUser()]);
      if (okText) flash(okText);
    } catch (e) {
      setError(errMsg(e, failText));
    } finally {
      setBusyId(null);
    }
  };

  const confirmArchive = async () => {
    const s = toArchive;
    await act(s._id, setupsApi.archive, "Could not archive", `"${s.name}" archived`);
    setToArchive(null);
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 pb-24 sm:py-8">
      <PageHeader
        title="Your setups"
        subtitle="One setup is one semester."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SyncStatusPill syncing={syncing} offline={offline} onRetry={load} />
            <Link to={NEW_SETUP_PATH} className={PRIMARY}>
              <Plus className="w-4 h-4" aria-hidden="true" />New setup
            </Link>
          </div>
        }
      />

      <div className="space-y-3">
        <Alert type="error">{error}</Alert>
        <Flash message={flashMsg} />

        {loading ? (
          <SkeletonCards count={3} />
        ) : all.length === 0 ? (
          /* ---------- first-time journey ---------- */
          <FadeIn>
            <Card className="p-4 sm:p-5">
              <h2 className="text-[18px] font-semibold tracking-tight text-[color:var(--ink)]">Let&apos;s get your semester started</h2>
              <ol className="grid md:grid-cols-3 gap-2 mt-3">
                {STEPS.map(({ icon: Icon, title, text }, i) => (
                  <li key={title} className="flex gap-3 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] p-3">
                    <span className="tn tn-brand tn-soft w-9 h-9 shrink-0 rounded-lg flex items-center justify-center">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-[13.5px] font-semibold text-[color:var(--ink)]">{i + 1}. {title}</h3>
                      <p className="text-[12.5px] leading-snug text-[color:var(--muted)] mt-0.5">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <Link to={NEW_SETUP_PATH} className={cx(PRIMARY, "mt-3 w-full sm:w-auto")}>
                <Plus className="w-4 h-4" aria-hidden="true" />Create my first setup
              </Link>
            </Card>
          </FadeIn>
        ) : (
          <>
            {current && <OfficialConnectPrompt setup={current} onJoined={load} />}
            {endedSetups[0] && (
              <SetupEndedPrompt
                setup={endedSetups[0]}
                extraEndedCount={Math.max(0, endedSetups.length - 1)}
                onArchived={async (s) => {
                  await load();
                  flash(`"${s.name}" archived`);
                }}
                onDeleted={async (s) => {
                  await load();
                  flash(`"${s.name}" deleted`);
                }}
              />
            )}

            {/* ---------- current setup ---------- */}
            {showHero && (
              <FadeIn>
                <Card className="relative overflow-hidden p-3.5 sm:p-4">
                  <span aria-hidden="true" className="absolute left-0 top-0 bottom-0 w-[3px] ac-bg" />

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="tn tn-brand tn-soft inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />Current
                      </span>
                      <h2 className="text-[19px] font-semibold tracking-tight leading-snug text-[color:var(--ink)] mt-1.5 break-words">{current.name}</h2>
                      <p className="text-[12.5px] text-[color:var(--muted)]">{scopeOf(current)}</p>
                    </div>
                    <Button size="sm" variant="ghost" aria-label={`Archive ${current.name}`} title="Archive current setup" onClick={() => setToArchive(current)}>
                      <Archive className="w-4 h-4" aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="mt-2.5 space-y-1">
                    <SemesterBar start={current.startDate} end={current.endDate} />
                    <Dates setup={current} />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
                    <Link to="/dashboard" className={PRIMARY}>
                      Today&apos;s classes <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                    <Link to={`/setups/${current._id}`} className={SECONDARY}>Manage</Link>
                  </div>
                </Card>
              </FadeIn>
            )}

            {!current && (
              <Card className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-semibold text-[color:var(--ink)]">
                    {counts.active === 0 && counts.archived > 0 ? "Previous semester archived" : "No current setup"}
                  </h2>
                  <p className="text-[13px] text-[color:var(--muted)] mt-0.5">
                    {counts.active === 0 && counts.archived > 0
                      ? "All your previous setups are archived read-only. Create a new setup to start tracking a new semester."
                      : "Make one of your active setups current to open Today, Timetable, Attendance and Calendar."}
                  </p>
                </div>
                <Link to={NEW_SETUP_PATH} className={cx(PRIMARY, "shrink-0")}>
                  <Plus className="w-4 h-4" aria-hidden="true" />Create new setup
                </Link>
              </Card>
            )}

            <Tabs
              size="sm"
              value={filter}
              onChange={setFilter}
              items={[
                { key: "all", label: "All", count: counts.all },
                { key: "active", label: "Active", count: counts.active },
                { key: "archived", label: "Archived", count: counts.archived },
              ]}
            />

            {/* ---------- the rest ---------- */}
            {visible.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[color:var(--line-strong)] px-4 py-5 text-center text-[13px] text-[color:var(--muted)]">
                {filter === "archived"
                  ? "No archived setups yet. Old semesters appear here when you archive them."
                  : showHero
                    ? "That's your only active setup."
                    : counts.archived > 0
                      ? "No active setups yet. Your previous semesters are archived — create a new setup whenever a new semester begins."
                      : "Nothing here."}
              </p>
            ) : (
              <div className="grid md:grid-cols-2 gap-2.5">
                {visible.map((s, i) => {
                  const archived = s.status === "archived";
                  const busy = busyId === s._id;
                  return (
                    <FadeIn key={s._id} delay={i * 40} className="h-full">
                      <Card className="p-3.5 h-full flex flex-col gap-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-[15px] font-semibold text-[color:var(--ink)] truncate">{s.name}</h3>
                            <p className="text-[12px] text-[color:var(--muted)] truncate">{scopeOf(s)}</p>
                          </div>
                          {archived ? <Badge tone="amber">Archived</Badge> : s.officialScheduleId ? <Badge tone="green">Official</Badge> : null}
                        </div>

                        <div className="space-y-1">
                          {!archived && <SemesterBar start={s.startDate} end={s.endDate} />}
                          <Dates setup={s} />
                        </div>

                        <div className="flex items-center gap-1.5 mt-auto">
                          <Link to={`/setups/${s._id}`} className={SECONDARY}>
                            Open<ChevronRight className="w-4 h-4" aria-hidden="true" />
                          </Link>
                          {!archived && (
                            <>
                              <Button size="sm" variant="glass" loading={busy} onClick={() => act(s._id, setupsApi.activate, "Could not activate", `"${s.name}" is now your current setup`)}>
                                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />Make current
                              </Button>
                              <span className="ml-auto">
                                <Button size="sm" variant="ghost" disabled={busy} aria-label={`Archive ${s.name}`} title="Archive" onClick={() => setToArchive(s)}>
                                  <Archive className="w-4 h-4" aria-hidden="true" />
                                </Button>
                              </span>
                            </>
                          )}
                        </div>
                      </Card>
                    </FadeIn>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(toArchive)}
        title="Archive this setup?"
        confirmLabel="Archive setup"
        busy={busyId === toArchive?._id}
        onConfirm={confirmArchive}
        onClose={() => setToArchive(null)}
      >
        <p>
          <span className="font-semibold text-[color:var(--ink)]">{toArchive?.name}</span> becomes read-only: you can still look at it, but you can no longer
          change its classes or attendance.
        </p>
        {toArchive?._id === user?.activeSetupId && (
          <p className="mt-2">It is your current setup, so you will need to make another one current afterwards.</p>
        )}
      </ConfirmDialog>
    </div>
  );
};

export default Setups;