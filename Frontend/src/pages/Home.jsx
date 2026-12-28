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
    <div className="space-y-4">
      <Card className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[color:var(--accent)] dark:bg-[#F4F4F5] text-white dark:text-[#111113] font-bold text-[19px] flex items-center justify-center shrink-0 shadow-sm">
              {first.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[color:var(--muted)]">
                  <DayIcon className="w-3.5 h-3.5" />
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
              <h1 className="text-[22px] sm:text-[26px] font-bold tracking-tight text-[color:var(--ink)] truncate">
                {greeting()}, {first}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {vm ? (
              <>
                <Link
                  to={ROUTES.dashboard}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-[13.5px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)] transition-colors"
                >
                  <LayoutDashboard className="w-4 h-4 text-[color:var(--accent-soft)]" />
                  Dashboard
                </Link>

                <button
                  type="button"
                  onClick={handleMarkClass}
                  aria-label={
                    todayStats.pending > 0
                      ? `Mark class, ${todayStats.pending} left today`
                      : "Mark class"
                  }
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[color:var(--accent)] dark:bg-[#F4F4F5] text-white dark:text-[#111113] text-[13.5px] font-bold hover:brightness-95 active:scale-[0.985] transition-all shadow-sm"
                >
                  <ClipboardCheck className="w-4 h-4 shrink-0" />
                  <span>Mark class</span>
                  {todayStats.pending > 0 ? (
                    <span className="inline-flex items-center rounded-full bg-white/20 dark:bg-black/10 px-2 py-0.5 text-[11px] font-bold tabular-nums">
                      {todayStats.pending} left
                    </span>
                  ) : todayStats.total > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/20 dark:bg-black/10 px-2 py-0.5 text-[11px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      Done
                    </span>
                  ) : null}
                </button>
              </>
            ) : !live.noSetup ? (
              <Link
                to={ROUTES.setups}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-[13.5px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)] transition-colors"
              >
                <Layers className="w-4 h-4 text-[color:var(--accent-soft)]" />
                Open setups
              </Link>
            ) : null}

            <button
              type="button"
              onClick={forceReload}
              aria-label="Refresh home"
              title="Refresh"
              className="w-10 h-10 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] flex items-center justify-center text-[color:var(--ink)] hover:bg-[color:var(--hover)] transition-colors shrink-0"
            >
              <RefreshCw className={cx("w-4 h-4", live.loading && "animate-spin")} />
            </button>
          </div>
        </div>

        {vm && (
          <div className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[color:var(--ok-solid)] shrink-0" aria-hidden="true" />
              <span className="text-[13.5px] font-medium text-[color:var(--body)] truncate">{vm.setup.name}</span>
            </div>
            <span className="text-[13px] font-bold text-[color:var(--accent-soft)] shrink-0 tabular-nums">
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
    <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-7">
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
