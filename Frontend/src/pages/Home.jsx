import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Layers, LayoutDashboard, Moon, RefreshCw, Sun, Sunrise, Sunset } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { hasSessionExpiredNotice } from "../api/axios";
import { Alert, Button, cx } from "../components/Ui";
import { useRemainingClasses } from "../lib/useRemainingClasses";
import { Card, ROUTES, fmtLong, greeting, toIso } from "../components/home/Shared";
import { useLive } from "../components/home/useHomeData";
import DashboardView from "../components/home/DashboardView";
import HomeLoader from "../components/home/HomeLoader";
import Landing from "../components/home/Landing";
import NoSetupNavigator from "../components/NoSetupNavigator";
import SetupEndedPrompt from "../components/SetupEndedPrompt";
import SyncStatusPill from "../components/SyncStatusPill";

const DayIcon = ({ className = "w-4 h-4" }) => {
  const h = new Date().getHours();
  if (h < 5 || h >= 20) return <Moon className={cx(className, "text-[color:var(--muted)]")} aria-hidden="true" />;
  if (h < 12) return <Sunrise className={cx(className, "text-[color:var(--warn-icon)]")} aria-hidden="true" />;
  if (h < 17) return <Sun className={cx(className, "text-[color:var(--warn-icon)]")} aria-hidden="true" />;
  return <Sunset className={cx(className, "text-orange-500")} aria-hidden="true" />;
};

const FOCUS_RING =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent-soft)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--inset)]";

const ICON_BUTTON = cx(
  "inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] text-[color:var(--ink)] transition-colors hover:bg-[color:var(--hover)]",
  FOCUS_RING
);

/* Red while classes are pending, green once all are marked, nothing on a day with no classes. */
const MarkBadge = ({ pending, total }) => {
  if (pending === 0 && total === 0) return null;
  const done = pending === 0;
  return (
    <span
      className={cx(
        "inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-[11px] font-bold tabular-nums text-white shadow-sm ring-1 ring-inset ring-white/20",
        done ? "bg-emerald-700" : "bg-red-600"
      )}
    >
      {done && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
      {done ? "Done" : `${pending} left`}
    </span>
  );
};

const LiveDashboard = ({ vm, ...rest }) => {
  const remaining = useRemainingClasses(vm.setup, {
    subjects: vm.att?.subjects,
    enabled: Boolean(vm.setup?._id && !vm.demo),
  });
  return <DashboardView vm={vm} remaining={remaining} {...rest} />;
};

const LiveHome = ({ user }) => {
  const live = useLive(true);
  const vm = live.vm;
  const first = (user.fullName || user.username || "there").split(/\s+/)[0];
  const { reload } = live;
  const forceReload = useCallback(() => reload({ force: true }), [reload]);

  const scheduleSectionRef = useRef(null);
  const highlightTimerRef = useRef(null);
  const [markFocusSignal, setMarkFocusSignal] = useState(0);
  const [markHighlighted, setMarkHighlighted] = useState(false);

  useEffect(
    () => () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    },
    []
  );

  const todayClasses = vm?.today?.classes;
  const todayStats = useMemo(() => {
    const classes = Array.isArray(todayClasses) ? todayClasses : [];
    const active = classes.filter(
      (c) => c && c.lock !== "official_cancellation" && c.lock !== "outside_range"
    );
    const pending = active.filter((c) => !c.status || c.status === "pending").length;
    return { total: active.length, pending };
  }, [todayClasses]);

  const handleMarkClass = useCallback(() => {
    setMarkFocusSignal((n) => n + 1);
    setMarkHighlighted(true);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setMarkHighlighted(false), 1800);
    const hasPending = Array.isArray(todayClasses) && todayClasses.some(
      (c) => c && !c.lock && (!c.status || c.status === "pending")
    );
    if (!hasPending) {
      scheduleSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
  }, [todayClasses]);

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-3 p-3 sm:p-4 md:flex md:gap-x-3">
          {/* Who and when */}
          <div className="flex min-w-0 items-center gap-3 md:flex-1">
            <div
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--accent)] text-base font-bold text-white shadow-sm dark:bg-[#F4F4F5] dark:text-[#111113] sm:h-11 sm:w-11"
            >
              {first.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h1 className="line-clamp-2 break-words text-lg font-bold leading-tight tracking-tight text-[color:var(--ink)] sm:text-[22px]">
                {greeting()}, {first}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--muted)]">
                  <DayIcon className="h-3.5 w-3.5" />
                  <span>{fmtLong(vm?.today?.date || toIso(new Date()))}</span>
                </p>
                <SyncStatusPill
                  syncing={live.syncing}
                  offline={live.offline}
                  queuedCount={live.queuedCount}
                  flushing={live.flushing}
                  onRetry={forceReload}
                />
              </div>
            </div>
          </div>

          {/* Refresh sits beside the greeting on phones and at the far right on wider screens */}
          <button
            type="button"
            onClick={forceReload}
            aria-label="Refresh home"
            title="Refresh"
            className={cx(ICON_BUTTON, "w-11 self-start md:order-last md:self-center")}
          >
            <RefreshCw className={cx("h-4 w-4", live.loading && "animate-spin")} aria-hidden="true" />
          </button>

          {vm ? (
            <div className="col-span-2 flex items-center gap-2">
              <Link to={ROUTES.dashboard} aria-label="Dashboard" title="Dashboard" className={cx(ICON_BUTTON, "min-w-11 gap-2 px-3")}>
                <LayoutDashboard className="h-4 w-4 text-[color:var(--accent-soft)]" aria-hidden="true" />
                <span className="hidden text-[13.5px] font-semibold min-[400px]:inline">Dashboard</span>
              </Link>
              <button
                type="button"
                onClick={handleMarkClass}
                aria-label={
                  todayStats.pending > 0
                    ? `Mark class, ${todayStats.pending} left today`
                    : todayStats.total > 0
                      ? "Mark class, all done today"
                      : "Mark class"
                }
                className={cx(
                  "inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[color:var(--accent)] px-3 text-[13.5px] font-bold text-white shadow-sm transition-all hover:brightness-95 active:scale-[0.985] dark:bg-[#F4F4F5] dark:text-[#111113] md:flex-initial md:px-4",
                  FOCUS_RING
                )}
              >
                <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Mark class</span>
                <MarkBadge pending={todayStats.pending} total={todayStats.total} />
              </button>
            </div>
          ) : !live.noSetup ? (
            <Link to={ROUTES.setups} className={cx(ICON_BUTTON, "col-span-2 gap-2 px-4 text-[13.5px] font-semibold")}>
              <Layers className="h-4 w-4 text-[color:var(--accent-soft)]" aria-hidden="true" />
              Open setups
            </Link>
          ) : null}
        </div>

        {vm && (
          <div className="flex items-center justify-between gap-3 border-t border-[color:var(--line-soft)] bg-[color:var(--inset)] px-3 py-2 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[color:var(--ok-solid)]" aria-hidden="true" />
              <span className="truncate text-[13px] font-medium text-[color:var(--body)]">{vm.setup.name}</span>
            </div>
            <span className="shrink-0 text-xs font-bold tabular-nums text-[color:var(--accent-soft)]">
              Target {vm.target}%
            </span>
          </div>
        )}
      </Card>

      {vm?.setup && (
        <SetupEndedPrompt
          setup={vm.setup}
          onArchived={forceReload}
          onDeleted={forceReload}
        />
      )}

      {live.loading && !vm ? (
        <HomeLoader />
      ) : live.error && !vm ? (
        <Card className="p-5 space-y-3">
          <Alert type="error">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{live.error}</span>
            </div>
          </Alert>
          <Button onClick={forceReload}>Try again</Button>
        </Card>
      ) : vm ? (
        <LiveDashboard
          vm={vm}
          note={live.note}
          onMark={live.mark}
          onBulkMark={live.bulkMarkToday}
          onReadAll={live.readAll}
          onLoadDay={live.loadDay}
          scheduleSectionRef={scheduleSectionRef}
          markFocusSignal={markFocusSignal}
          markHighlighted={markHighlighted}
        />
      ) : (
        <NoSetupNavigator
          hasSetups={live.hasSetups}
          setupsCount={live.setupsCount}
          archivedCount={live.archivedCount}
          activatableCount={live.activatableCount}
          onRefresh={forceReload}
          refreshing={live.loading}
          user={user}
        />
      )}
    </div>
  );
};

export default function Home() {
  const { user, loading } = useAuth();

  if (!loading && !user && hasSessionExpiredNotice()) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-5">
      {loading && !user ? (
        <HomeLoader mode="session" />
      ) : user ? (
        <LiveHome user={user} />
      ) : (
        <Landing />
      )}
    </div>
  );
}