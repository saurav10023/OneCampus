import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import PageLoader from "./components/PageLoader";
import TopSyncBar from "./components/TopSyncBar";
import { routeLoadingMessage } from "./lib/routeChunks";

const Layout = () => {
  const { pathname } = useLocation();

  return (
    <div className="relative min-h-screen flex flex-col bg-[color:var(--page)] text-[color:var(--ink)] overflow-x-clip">
      <TopSyncBar />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-xl focus:bg-[color:var(--surface)] focus:border focus:border-[color:var(--line)] focus:px-4 focus:py-2.5 focus:text-[14px] focus:font-semibold focus:text-[color:var(--ink)] sh-float focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]"
      >
        Skip to content
      </a>

      <Navbar />
      <main id="main" tabIndex={-1} className="relative z-10 flex-1 w-full min-w-0 focus:outline-none">
        <Suspense fallback={<PageLoader message={routeLoadingMessage(pathname)} />}>
          <div key={pathname} className="ba-page-enter w-full min-w-0">
            <Outlet />
          </div>
        </Suspense>
      </main>
      <Footer />
    </div>
  );
};

export default Layout;
