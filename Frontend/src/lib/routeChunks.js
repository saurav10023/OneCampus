import { lazy } from "react";

const lazyWithPreload = (importer) => {
  const Component = lazy(importer);
  Component.preload = importer;
  return Component;
};

// Heavy/secondary routes stay code-split so initial load stays lean, while core
// student navigation tabs are bundled directly for zero-lag switching.
export const OnboardingPage = lazyWithPreload(() => import("../pages/Onboarding"));
export const SetupDetailPage = lazyWithPreload(() => import("../pages/SetupDetail"));
export const SharedSetupsPage = lazyWithPreload(() => import("../pages/SharedSetups"));
export const CRStudioPage = lazyWithPreload(() => import("../pages/CRStudio"));
export const CRSchedulePage = lazyWithPreload(() => import("../pages/CRSchedule"));
export const OfficialPage = lazyWithPreload(() => import("../pages/Official"));
export const AdminUsersPage = lazyWithPreload(() => import("../pages/AdminUsers"));
export const SupportPage = lazyWithPreload(() => import("../pages/Support"));
export const ExplorePage = lazyWithPreload(() => import("../pages/Explore"));
export const PrivacyPolicyPage = lazyWithPreload(() => import("../pages/PrivacyPolicy"));
export const DeleteAccountPage = lazyWithPreload(() => import("../pages/DeleteAccount"));
export const NotFoundPage = lazyWithPreload(() => import("../pages/NotFound"));

const PRELOAD_MATCHERS = [
  { prefix: "/onboarding", component: OnboardingPage },
  { prefix: "/shared", component: SharedSetupsPage },
  { prefix: "/setups/", component: SetupDetailPage },
  { prefix: "/cr-studio/", component: CRSchedulePage },
  { prefix: "/cr-studio", component: CRStudioPage },
  { prefix: "/official", component: OfficialPage },
  { prefix: "/admin/users", component: AdminUsersPage },
  { prefix: "/explore", component: ExplorePage },
  { prefix: "/support", component: SupportPage },
  { prefix: "/privacy", component: PrivacyPolicyPage },
  { prefix: "/delete-account", component: DeleteAccountPage },
];

const prefetched = new Set();

export const prefetchRoute = (to) => {
  if (typeof to !== "string") return;
  const pathname = to.split(/[?#]/)[0];
  const hit = PRELOAD_MATCHERS.find((m) =>
    m.prefix.endsWith("/") ? pathname.startsWith(m.prefix) : pathname === m.prefix || pathname.startsWith(`${m.prefix}/`)
  );
  if (!hit?.component?.preload || prefetched.has(hit.prefix)) return;
  prefetched.add(hit.prefix);
  hit.component.preload().catch(() => {
    prefetched.delete(hit.prefix);
  });
};

export const scheduleSecondaryPrefetch = () => {
  if (typeof window === "undefined") return () => {};
  const run = () => {
    [SetupDetailPage, CRStudioPage, CRSchedulePage, OfficialPage, OnboardingPage, ExplorePage, SupportPage].forEach(
      (c) => c.preload?.().catch(() => {})
    );
  };
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 2500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 1500);
  return () => window.clearTimeout(id);
};

const ROUTE_MESSAGES = [
  { prefix: "/dashboard", message: "Loading today's classes..." },
  { prefix: "/attendance", message: "Loading attendance overview..." },
  { prefix: "/calendar", message: "Loading calendar..." },
  { prefix: "/timetable", message: "Loading weekly timetable..." },
  { prefix: "/setups/", message: "Opening setup details..." },
  { prefix: "/setups", message: "Loading your setups..." },
  { prefix: "/cr-studio/", message: "Opening CR schedule..." },
  { prefix: "/cr-studio", message: "Loading CR Studio..." },
  { prefix: "/official", message: "Loading official schedule..." },
  { prefix: "/profile", message: "Loading your account..." },
  { prefix: "/onboarding", message: "Preparing setup wizard..." },
  { prefix: "/admin/users", message: "Loading user management..." },
  { prefix: "/explore", message: "Loading feature directory..." },
  { prefix: "/support", message: "Loading help & FAQs..." },
];

export const routeLoadingMessage = (pathname = "") => {
  const hit = ROUTE_MESSAGES.find((r) =>
    r.prefix.endsWith("/") ? pathname.startsWith(r.prefix) : pathname === r.prefix || pathname.startsWith(`${r.prefix}/`)
  );
  return hit ? hit.message : "Opening page...";
};
