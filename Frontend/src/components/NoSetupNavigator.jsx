import { Link } from "react-router-dom";
import {
  Archive,
  ArrowRight,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  Compass,
  Home,
  Layers,
  Link2,
  Megaphone,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Badge, cx } from "./Ui";
import { Card } from "./home/Shared";

const QUICK_STEPS = [
  {
    icon: CalendarPlus,
    title: "1. Create setup",
    text: "Name your semester, branch, section, and start/end dates.",
  },
  {
    icon: Link2,
    title: "2. Sync or add classes",
    text: "Join your CR's published timetable or add/import your own.",
  },
  {
    icon: CheckCircle2,
    title: "3. Track in 2 clicks",
    text: "Mark daily classes Present, Absent, or Excused & plan skips.",
  },
];

export default function NoSetupNavigator({
  hasSetups = false,
  setupsCount,
  archivedCount = 0,
  activatableCount = 0,
  contextLabel = "",
  showHomeLink = false,
  onRefresh,
  refreshing = false,
  user,
}) {
  const totalCount = setupsCount ?? (hasSetups ? Math.max(1, archivedCount + activatableCount) : 0);
  const hasPaused = activatableCount > 0;
  const onlyArchived = !hasPaused && (archivedCount > 0 || (hasSetups && totalCount > 0));

  const cfg = hasPaused
    ? {
        tone: "brand",
        badge: `${activatableCount} setup${activatableCount === 1 ? "" : "s"} ready`,
        Icon: Layers,
        iconBox: "bg-[color:var(--brand-bg)] border-[color:var(--brand-line)] text-[color:var(--accent-soft)]",
        title: contextLabel ? `${contextLabel} needs a current setup` : "No current setup selected",
        body: `You have ${activatableCount} existing semester setup${activatableCount === 1 ? "" : "s"} saved, just none marked as current right now. Activate one to resume attendance tracking, or start a fresh semester.`,
        primaryLabel: "Choose current setup",
        PrimaryIcon: CheckCircle2,
        primaryTo: "/setups?filter=active",
        secondaryLabel: "Create new setup",
        SecondaryIcon: Plus,
        secondaryTo: "/onboarding/setup",
        showRoadmap: false,
      }
    : onlyArchived
      ? {
          tone: "amber",
          badge: archivedCount > 0
            ? `${archivedCount} archived semester${archivedCount === 1 ? "" : "s"}`
            : "Semester archived",
          Icon: Archive,
          iconBox: "bg-[color:var(--warn-bg)] border-[color:var(--warn-line)] text-[color:var(--warn-icon)]",
          title: contextLabel
            ? `${contextLabel} paused — semester archived`
            : "Previous semester archived",
          body: "Your previous setup was archived or deleted, so no active semester is running right now. Create a new setup for your upcoming semester, or check your past attendance inside Archived setups.",
          primaryLabel: "Create new setup",
          PrimaryIcon: Plus,
          primaryTo: "/onboarding/setup",
          secondaryLabel: "View archived setups",
          SecondaryIcon: Archive,
          secondaryTo: "/setups?filter=archived",
          showRoadmap: true,
        }
      : {
          tone: "brand",
          badge: "Get started",
          Icon: BookOpen,
          iconBox: "bg-[color:var(--brand-bg)] border-[color:var(--brand-line)] text-[color:var(--accent-soft)]",
          title: contextLabel ? `${contextLabel} needs a setup` : "No active semester setup",
          body: user?.campusMode === "general"
            ? "Your daily classes, timetable, and attendance percentage all run from an active setup. Create your setup in under a minute — or copy a classmate's shared timetable."
            : "Your daily classes, timetable, and attendance percentage all run from an active semester setup. Create your setup in under a minute — or connect to your CR's official schedule.",
          primaryLabel: "Create new setup",
          PrimaryIcon: Plus,
          primaryTo: "/onboarding/setup",
          secondaryLabel: "Open setups",
          SecondaryIcon: Layers,
          secondaryTo: "/setups",
          showRoadmap: true,
        };

  const { Icon, PrimaryIcon, SecondaryIcon } = cfg;
  const showCr = user?.role === "cr" || user?.role === "admin";

  return (
    <Card className="p-5 sm:p-6 space-y-4">
      <div className="flex items-start gap-3.5">
        <div className={cx("w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0", cfg.iconBox)}>
          <Icon className="w-6 h-6" />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Badge tone={cfg.tone}>{cfg.badge}</Badge>
          <h2 className="text-[19px] sm:text-[22px] font-bold tracking-tight text-[color:var(--ink)]">
            {cfg.title}
          </h2>
        </div>
      </div>

      <p className="text-[13.5px] sm:text-[14px] leading-relaxed text-[color:var(--body)]">
        {cfg.body}
      </p>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <Link
          to={cfg.primaryTo}
          className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[color:var(--accent)] dark:bg-[#F4F4F5] text-white dark:text-[#111113] text-[13.5px] font-bold hover:brightness-95 transition-all"
        >
          <PrimaryIcon className="w-4 h-4 shrink-0" />
          <span>{cfg.primaryLabel}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </Link>

        <Link
          to={cfg.secondaryTo}
          className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-[13.5px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)] transition-colors"
        >
          <SecondaryIcon className="w-4 h-4 shrink-0" />
          <span>{cfg.secondaryLabel}</span>
        </Link>
      </div>

      {cfg.showRoadmap && (
        <div className="grid sm:grid-cols-3 gap-2.5">
          {QUICK_STEPS.map((step) => {
            const StepIcon = step.icon;
            return (
              <div
                key={step.title}
                className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] p-3 space-y-1"
              >
                <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[color:var(--ink)]">
                  <StepIcon className="w-3.5 h-3.5 text-[color:var(--accent-soft)] shrink-0" />
                  <span>{step.title}</span>
                </div>
                <p className="text-[12px] text-[color:var(--muted)] leading-snug">{step.text}</p>
              </div>
            );
          })}
        </div>
      )}

      <div className="pt-3 border-t border-[color:var(--line-soft)] flex flex-wrap items-center gap-2">
        {showHomeLink && (
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[color:var(--inset)] border border-[color:var(--line-soft)] text-[12px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)]"
          >
            <Home className="w-3.5 h-3.5 text-[color:var(--accent-soft)]" />
            Home
          </Link>
        )}

        {onRefresh && (
          <button
            type="button"
            disabled={refreshing}
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[color:var(--inset)] border border-[color:var(--line-soft)] text-[12px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)] disabled:opacity-50"
          >
            <RefreshCw className={cx("w-3.5 h-3.5", refreshing && "animate-spin")} />
            Refresh
          </button>
        )}

        <Link
          to="/explore"
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[color:var(--inset)] border border-[color:var(--line-soft)] text-[12px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)]"
        >
          <Compass className="w-3.5 h-3.5 text-[color:var(--accent-soft)]" />
          Explore features
        </Link>

        {showCr && (
          <Link
            to="/cr-studio"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[color:var(--inset)] border border-[color:var(--line-soft)] text-[12px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--hover)]"
          >
            <Megaphone className="w-3.5 h-3.5 text-[color:var(--violet-icon)]" />
            CR Studio
          </Link>
        )}
      </div>
    </Card>
  );
}
