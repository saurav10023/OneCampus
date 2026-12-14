import { Outlet } from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";

const Layout = () => (
  <div className="relative min-h-screen flex flex-col bg-[color:var(--page)] text-[color:var(--ink)] overflow-x-clip">
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-xl focus:bg-[color:var(--surface)] focus:border focus:border-[color:var(--line)] focus:px-4 focus:py-2.5 focus:text-[14px] focus:font-semibold focus:text-[color:var(--ink)] sh-float focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]"
    >
      Skip to content
    </a>

    <Navbar />
    <main id="main" tabIndex={-1} className="relative z-10 flex-1 focus:outline-none">
      <Outlet />
    </main>
    <Footer />
  </div>
);

export default Layout;
