// BitAttend Web Navigation (v7: top bar on every screen, Soft Claymorphism Light / Smoked Liquid Glass Dark)
//  - Below 1024px: floating frosted top bar + slide-in glass drawer (NO bottom navigator)
//  - 1024px and up: same floating bar with inline links, "More" menu and account menu
//  - Exposes --nav-h so page-level sticky elements can sit below the bar: top: var(--nav-h)

import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  Compass,
  Home,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogIn,
  LogOut,
  Megaphone,
  Monitor,
  Moon,
  Search,
  Share2,
  Sun,
  User,
  UserPlus,
  X,
} from "lucide-react";
import BrandLogo from "./BrandLogo";
import { useAuth } from "../context/AuthContext";
import ThemeToggle, { useTheme } from "./ThemeToggle";
import QuickSearchModal from "./QuickSearchModal";
import { prefetchRoute } from "../lib/routeChunks";
import { warmBackend } from "../api/warmup";

// `more: true` items live in the desktop "More" menu. The drawer lists everything.
const NAV = [
  { to: "/", label: "Home", hint: "Overview and daily brief", icon: Home },
  { to: "/dashboard", label: "Today", hint: "Mark today's classes", icon: LayoutDashboard, auth: true },
  { to: "/attendance", label: "Attendance", hint: "Percentages and skip calculator", icon: BarChart3, auth: true },
  { to: "/timetable", label: "Timetable", hint: "Weekly schedule & classes", icon: CalendarDays, auth: true },
  { to: "/calendar", label: "Calendar", hint: "Holidays, exams and events", icon: CalendarRange, auth: true },
  { to: "/setups", label: "Setups", hint: "Semesters, subjects & settings", icon: Layers, auth: true, more: true },
  { to: "/shared", label: "Shared Setups", hint: "Join by code or browse timetables", icon: Share2, auth: true, more: true },
  { to: "/cr-studio", label: "CR Studio", hint: "Publish official BIT Mesra schedules", icon: Megaphone, auth: true, more: true, bitOnly: true },
  { to: "/explore", label: "All Features", hint: "Every page & tool by category", icon: Compass, more: true },
  { to: "/support", label: "Help & Support", hint: "Guides & FAQs", icon: LifeBuoy, more: true },
];

const MODES = [
  { key: "light", label: "Light", icon: Sun },
  { key: "dark", label: "Dark", icon: Moon },
  { key: "system", label: "Auto", icon: Monitor },
];

const SCROLL_ON = 24;
const SCROLL_OFF = 6;

const cx = (...a) => a.filter(Boolean).join(" ");
const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1";
const MENU_ITEM = cx("w-full flex items-center gap-2.5 px-3 h-11 rounded-xl text-left text-[14px] font-medium transition-colors", FOCUS);

const Brand = ({ onClick }) => (
  <Link to="/" onClick={onClick} aria-label="BitAttend home" className={cx("flex items-center gap-2.5 min-w-0 rounded-xl", FOCUS)}>
    <BrandLogo className="w-9 h-9 rounded-xl shrink-0" />
    <span className="truncate text-[17px] font-bold tracking-tight leading-none text-[color:var(--ink)]">BitAttend</span>
  </Link>
);

const Avatar = ({ name, size = "w-9 h-9", text = "text-[13px]" }) => (
  <span className={cx(size, text, "rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--brand-fg)] font-bold flex items-center justify-center uppercase shrink-0")}>
    {name?.charAt(0) || "U"}
  </span>
);

const MenuIcon = ({ open }) => (
  <span className="relative block w-[18px] h-[14px]" aria-hidden="true">
    <span className={cx("absolute left-0 h-[2px] w-full rounded bg-current transition-all duration-300 ease-out", open ? "top-[6px] rotate-45" : "top-0")} />
    <span className={cx("absolute left-0 top-[6px] h-[2px] w-full rounded bg-current transition-all duration-200", open ? "opacity-0 scale-x-0" : "opacity-100")} />
    <span className={cx("absolute left-0 h-[2px] w-full rounded bg-current transition-all duration-300 ease-out", open ? "top-[6px] -rotate-45" : "top-[12px]")} />
  </span>
);

const ModeStrip = ({ mode, setMode }) => (
  <div role="group" aria-label="Appearance" className="grid grid-cols-3 gap-1 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] p-1">
    {MODES.map(({ key, label, icon: Icon }) => {
      const active = mode === key;
      return (
        <button
          key={key}
          type="button"
          onClick={() => setMode(key)}
          aria-pressed={active}
          className={cx(
            "flex items-center justify-center gap-1.5 h-10 lg:h-8 rounded-lg border text-[12px] font-semibold transition-all",
            active
              ? "bg-[color:var(--surface)] text-[color:var(--ink)] sh-card border-[color:var(--line)]"
              : "border-transparent text-[color:var(--muted)] hover:text-[color:var(--ink)]",
            FOCUS
          )}
        >
          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
          {label}
        </button>
      );
    })}
  </div>
);

/* Desktop dropdown: closes on outside click, Escape, focus leaving, or navigation */
const Dropdown = ({ label, buttonClass, button, width = "w-60", align = "right-0", children }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const btnRef = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      btnRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={ref}
      className="relative"
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    >
      <button ref={btnRef} type="button" aria-expanded={open} aria-label={label} onClick={() => setOpen((v) => !v)} className={buttonClass(open)}>
        {button(open)}
      </button>
      {open && (
        <div
          onClick={(e) => { if (e.target.closest("a")) setOpen(false); }}
          className={cx("absolute top-[calc(100%+14px)] z-10 oc-glass sh-pop rounded-2xl p-1.5 max-h-[calc(100dvh-96px)] overflow-y-auto", width, align)}
        >
          {children}
        </div>
      )}
    </div>
  );
};

const MenuLink = ({ l, active }) => {
  const Icon = l.icon;
  return (
    <Link
      to={l.to}
      onMouseEnter={() => prefetchRoute(l.to)}
      onFocus={() => prefetchRoute(l.to)}
      onTouchStart={() => prefetchRoute(l.to)}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex items-center gap-3 px-2.5 py-2 rounded-xl transition-colors",
        active ? "bg-[color:var(--brand-bg)] text-[color:var(--brand-fg)]" : "text-[color:var(--ink)] hover:bg-[color:var(--inset)]",
        FOCUS
      )}
    >
      <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold leading-tight">{l.label}</span>
        <span className="block text-[12px] leading-tight mt-0.5 text-[color:var(--muted)] truncate">{l.hint}</span>
      </span>
    </Link>
  );
};

const Navbar = () => {
  const { user, logout, loading: authLoading } = useAuth();
  const { pathname } = useLocation();
  const { mode, setMode } = useTheme();

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeRef = useRef(null);
  const menuBtnRef = useRef(null);
  const drawerRef = useRef(null);
  const scrollRef = useRef(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");

  const isGeneral = user?.campusMode === "general";
  const links = NAV.filter((l) => (!l.auth || user) && (!l.bitOnly || !isGeneral));
  // Guests only have two links, so show both inline instead of hiding one under "More".
  const barLinks = user ? links.filter((l) => !l.more) : links;
  const moreLinks = user ? links.filter((l) => l.more) : [];
  const displayName = user?.displayName || user?.fullName || user?.username || user?.email || "Student";
  const isStaff = user?.role === "admin" || user?.role === "moderator";
  const role = isStaff ? user.role : "Student";
  const isActive = (l) => pathname === l.to || (l.to !== "/" && pathname.startsWith(`${l.to}/`));
  const moreActive = moreLinks.some(isActive);
  const onProfile = pathname === "/profile";

  useEffect(() => {
    let raf = 0;
    let state = window.scrollY > SCROLL_ON;
    setScrolled(state);
    const check = () => {
      raf = 0;
      const y = window.scrollY;
      const next = state ? y > SCROLL_OFF : y > SCROLL_ON;
      if (next !== state) {
        state = next;
        setScrolled(next);
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(check); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => setMenuOpen(false), [pathname]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMenuOpen(false);
        setSearchOpen((v) => !v);
        return;
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = e.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
        e.preventDefault();
        setMenuOpen(false);
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const opener = menuBtnRef.current;
    const onKey = (e) => {
      if (e.key === "Escape") return setMenuOpen(false);
      if (e.key !== "Tab") return undefined;
      // Keep keyboard focus inside the open drawer
      const items = drawerRef.current?.querySelectorAll("a[href], button:not([disabled])");
      if (!items?.length) return undefined;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return undefined;
    };
    const onResize = () => { if (window.innerWidth >= 1024) setMenuOpen(false); };
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      document.body.style.overflow = prev;
      opener?.focus();
    };
  }, [menuOpen]);

  // Tracks whether the drawer has content below the visible area
  const checkMore = () => {
    const el = scrollRef.current;
    if (el) setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
  };

  useEffect(() => {
    if (!menuOpen) return undefined;
    const el = scrollRef.current;
    el.scrollTop = 0;
    checkMore();
    const observer = new ResizeObserver(checkMore); // rotation, resize, account loading in
    observer.observe(el);
    observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [menuOpen]);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
  };

  /* ---------- inline links + account (desktop >=1024px) ---------- */
  const pill = (active) =>
    cx(
      "flex items-center gap-2 h-10 px-2.5 xl:px-3 rounded-xl border text-[13.5px] font-semibold whitespace-nowrap transition-colors",
      active
        ? "bg-[color:var(--brand-bg)] border-[color:var(--brand-line)] text-[color:var(--brand-fg)]"
        : "border-transparent text-[color:var(--body)] hover:bg-[color:var(--inset)] hover:text-[color:var(--ink)]",
      FOCUS
    );

  const desktopNav = (
    <nav aria-label="Primary" className="hidden lg:flex items-center justify-center gap-1">
      {authLoading ? (
        <span aria-hidden="true" className="block h-10 w-80 rounded-xl bg-[color:var(--inset)] animate-pulse" />
      ) : (
        <>
          {barLinks.map(({ to, label, icon: Icon, ...rest }) => {
            const active = isActive({ to, ...rest });
            return (
              <Link
                key={to}
                to={to}
                onMouseEnter={() => prefetchRoute(to)}
                onFocus={() => prefetchRoute(to)}
                onTouchStart={() => prefetchRoute(to)}
                aria-current={active ? "page" : undefined}
                className={pill(active)}
              >
                <Icon className="hidden xl:block w-4 h-4 shrink-0" aria-hidden="true" />
                {label}
              </Link>
            );
          })}
          {moreLinks.length > 0 && (
            <Dropdown
              width="w-72"
              buttonClass={(open) => pill(open || moreActive)}
              button={(open) => (
                <>
                  More
                  <ChevronDown className={cx("w-4 h-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
                </>
              )}
            >
              <div className="space-y-1">{moreLinks.map((l) => <MenuLink key={l.to} l={l} active={isActive(l)} />)}</div>
            </Dropdown>
          )}
        </>
      )}
    </nav>
  );

  const desktopAccount = !authLoading && (
    <div className="hidden lg:flex items-center gap-2">
      {user ? (
        <Dropdown
          label="Account menu"
          width="w-64"
          buttonClass={(open) =>
            cx(
              "flex items-center gap-2 h-11 pl-1 pr-2.5 rounded-full border transition-colors",
              open || onProfile ? "bg-[color:var(--inset)] border-[color:var(--line)]" : "border-transparent hover:bg-[color:var(--inset)]",
              FOCUS
            )
          }
          button={(open) => (
            <>
              <Avatar name={displayName} />
              <span className="hidden 2xl:block max-w-[110px] truncate text-[13.5px] font-semibold text-[color:var(--ink)]">{displayName}</span>
              <ChevronDown className={cx("w-4 h-4 text-[color:var(--muted)] transition-transform", open && "rotate-180")} aria-hidden="true" />
            </>
          )}
        >
          <div className="px-3 py-2">
            <p className="text-[14px] font-semibold text-[color:var(--ink)] truncate">{displayName}</p>
            <p className="text-[12px] text-[color:var(--muted)] capitalize">{role}</p>
          </div>
          <div className="py-1.5 border-y border-[color:var(--line-soft)]">
            <ModeStrip mode={mode} setMode={setMode} />
          </div>
          <div className="pt-1.5">
            <Link to="/profile" className={cx(MENU_ITEM, "text-[color:var(--ink)] hover:bg-[color:var(--inset)]")}>
              <User className="w-4 h-4" aria-hidden="true" />Your account
            </Link>
            <button type="button" onClick={handleLogout} className={cx(MENU_ITEM, "text-[color:var(--bad-fg)] hover:bg-[color:var(--bad-bg)]")}>
              <LogOut className="w-4 h-4" aria-hidden="true" />Log out
            </button>
          </div>
        </Dropdown>
      ) : (
        <>
          <ThemeToggle />
          <Link to="/login" onMouseEnter={() => warmBackend()} onFocus={() => warmBackend()} className={pill(false)}>Log in</Link>
          <Link to="/register" onMouseEnter={() => warmBackend()} onFocus={() => warmBackend()} className={cx("flex items-center h-10 px-4 rounded-xl bg-[color:var(--accent)] text-white text-[13.5px] font-semibold whitespace-nowrap hover:bg-[color:var(--accent-hover)] transition-colors", FOCUS)}>Get started</Link>
        </>
      )}
    </div>
  );

  /* ---------- drawer body (small screens <1024px) ---------- */
  // `wide` items take a whole row; the others sit two in a row
  const drawerLink = (l, wide) => {
    const active = isActive(l);
    const Icon = l.icon;
    return (
      <Link
        key={l.to}
        to={l.to}
        onMouseEnter={() => prefetchRoute(l.to)}
        onFocus={() => prefetchRoute(l.to)}
        onTouchStart={() => prefetchRoute(l.to)}
        onClick={() => setMenuOpen(false)}
        aria-current={active ? "page" : undefined}
        className={cx(
          "flex min-w-0 gap-2.5 p-2.5 [@media(max-height:500px)]:py-1.5 rounded-2xl transition-colors border",
          wide ? "items-center min-[340px]:col-span-2" : "grid grid-cols-[auto_minmax(0,1fr)] content-start items-center gap-x-2 gap-y-1.5",
          active
            ? "bg-[color:var(--brand-bg)] border-[color:var(--brand-line)]"
            : "border-[color:var(--line-soft)] hover:bg-[color:var(--inset)] active:bg-[color:var(--line-soft)]",
          FOCUS
        )}
      >
        <span className={cx(wide ? "w-9 h-9" : "w-7 h-7", "rounded-xl flex items-center justify-center shrink-0", active ? "bg-[color:var(--surface)] text-[color:var(--accent-soft)] sh-card" : "bg-[color:var(--inset)] text-[color:var(--body)]")}>
          <Icon className={wide ? "w-[18px] h-[18px]" : "w-4 h-4"} aria-hidden="true" />
        </span>
        {/* in a tile, `contents` lets the label sit beside the icon and the hint span the full width */}
        <span className={wide ? "flex-1 min-w-0" : "contents"}>
          <span className={cx("block text-[14px] font-semibold leading-tight", !wide && "[overflow-wrap:anywhere]", active ? "text-[color:var(--brand-fg)]" : "text-[color:var(--ink)]")}>{l.label}</span>
          <span className={cx("block text-[11.5px] leading-snug text-[color:var(--muted)] [@media(max-height:500px)]:hidden", wide ? "mt-0.5" : "col-span-2")}>{l.hint}</span>
        </span>
        {wide && <ChevronRight className={cx("w-4 h-4 shrink-0", active ? "text-[color:var(--brand-dot)]" : "text-[color:var(--faint)]")} aria-hidden="true" />}
      </Link>
    );
  };

  const drawerGroups = [
    { title: "Pages", items: links.filter((l) => !l.more) },
    { title: "More", items: links.filter((l) => l.more) },
  ].filter((g) => g.items.length);

  const renderMenu = () => (
    <div className="flex flex-col gap-4">
      <nav className="flex flex-col gap-4" aria-label="Site pages">
        {drawerGroups.map((g) => (
          <div key={g.title} className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-1.5">
            <p className="min-[340px]:col-span-2 text-[11px] font-bold uppercase tracking-wider text-[color:var(--muted)] px-1">{g.title}</p>
            {g.items.map((l, i) => {
              // With an odd count, one item spans the row so there is no empty gap:
              // the first of "Pages" (Home), the last of "More"
              const odd = g.items.length % 2 === 1;
              return drawerLink(l, odd && i === (g.title === "Pages" ? 0 : g.items.length - 1));
            })}
          </div>
        ))}
      </nav>

      <div className="pt-3 border-t border-[color:var(--line-soft)] space-y-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--muted)] px-1 mb-1.5">Appearance</p>
          <ModeStrip mode={mode} setMode={setMode} />
        </div>

        {authLoading ? null : user ? (
          <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line)] overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3">
              <Avatar name={displayName} size="w-10 h-10" text="text-[14px]" />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[color:var(--ink)] truncate">{displayName}</p>
                <p className="text-[12px] text-[color:var(--muted)] capitalize">{role}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1 p-1.5 border-t border-[color:var(--line)]">
              <Link to="/profile" onClick={() => setMenuOpen(false)} className={cx(MENU_ITEM, "text-[color:var(--ink)] hover:bg-[color:var(--surface)]")}>
                <User className="w-4 h-4" aria-hidden="true" />Your account
              </Link>
              <button type="button" onClick={handleLogout} className={cx(MENU_ITEM, "text-[color:var(--bad-fg)] hover:bg-[color:var(--bad-bg)]")}>
                <LogOut className="w-4 h-4" aria-hidden="true" />Log out
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <Link to="/register" onClick={() => setMenuOpen(false)} className={cx("flex items-center justify-center gap-2 h-12 rounded-xl bg-[color:var(--accent)] text-white text-[14px] font-semibold hover:bg-[color:var(--accent-hover)] transition-colors", FOCUS)}>
              <UserPlus className="w-4 h-4" aria-hidden="true" />Create account
            </Link>
            <Link to="/login" onClick={() => setMenuOpen(false)} className={cx("flex items-center justify-center gap-2 h-12 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] text-[14px] font-semibold text-[color:var(--ink)] hover:bg-[color:var(--inset)] transition-colors", FOCUS)}>
              <LogIn className="w-4 h-4" aria-hidden="true" />Log in
            </Link>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <style>{`
        :root { --nav-h: calc(72px + env(safe-area-inset-top, 0px)); }
        html { scroll-padding-top: var(--nav-h); }
      `}</style>

      <header
        className="fixed inset-x-0 top-0 z-50 pointer-events-none"
        style={{
          paddingTop: "calc(8px + env(safe-area-inset-top, 0px))",
          paddingLeft: "max(12px, env(safe-area-inset-left, 0px))",
          paddingRight: "max(12px, env(safe-area-inset-right, 0px))",
        }}
      >
        <div
          className={cx(
            "pointer-events-auto relative isolate mx-auto max-w-7xl flex items-center justify-between gap-3 px-2.5 sm:px-3 transition-[height] duration-300 motion-reduce:transition-none lg:grid lg:grid-cols-[1fr_auto_1fr]",
            scrolled ? "h-[52px]" : "h-14"
          )}
        >
          {/* Glass is its own layer so the dropdowns can blur the page behind them too */}
          <div aria-hidden="true" className={cx("absolute inset-0 -z-10 rounded-2xl oc-glass transition-shadow", scrolled ? "sh-float" : "sh-card")} />

          <div className="flex min-w-0 justify-start">
            <Brand onClick={() => setMenuOpen(false)} />
          </div>

          {desktopNav}

          <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={`Search features (${isMac ? "Cmd+K" : "Ctrl+K"})`}
              className={cx(
                "hidden lg:inline-flex items-center gap-2 h-10 px-2.5 xl:px-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)]/80 hover:bg-[color:var(--surface)] hover:border-[color:var(--line-strong)] text-[13px] font-medium text-[color:var(--muted)] hover:text-[color:var(--ink)] transition-colors",
                FOCUS
              )}
            >
              <Search className="w-4 h-4 text-[color:var(--accent-soft)] shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">Search</span>
              <kbd className="hidden 2xl:inline-flex items-center rounded-md bg-[color:var(--surface)] border border-[color:var(--line)] px-1.5 py-0.5 text-[10.5px] font-sans font-semibold text-[color:var(--muted)]">
                {isMac ? "⌘K" : "Ctrl K"}
              </kbd>
            </button>

            {desktopAccount}

            <div className="flex lg:hidden items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search features"
                className={cx(
                  "flex items-center justify-center gap-1.5 h-11 min-w-11 px-2.5 sm:px-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] text-[color:var(--ink)] text-[13.5px] font-semibold hover:bg-[color:var(--inset)] active:scale-95 transition",
                  FOCUS
                )}
              >
                <Search className="w-[17px] h-[17px] text-[color:var(--accent-soft)] shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Search</span>
              </button>
              {/* Hidden on phones; the drawer has the same control */}
              <div className="max-[419px]:hidden"><ThemeToggle /></div>
              {!authLoading && !user && (
                <>
                  <Link to="/login" className={cx(pill(false), "hidden md:flex")}>Log in</Link>
                  <Link to="/register" className={cx("hidden md:flex items-center h-10 px-4 rounded-xl bg-[color:var(--accent)] text-white text-[13.5px] font-semibold hover:bg-[color:var(--accent-hover)] transition-colors", FOCUS)}>Get started</Link>
                </>
              )}
              {!authLoading && user && (
                <Link to="/profile" aria-label="Your profile" className={cx("w-11 h-11 max-[359px]:hidden flex items-center justify-center rounded-full active:scale-95 transition-transform", onProfile && "ring-2 ring-[color:var(--brand-ring)]", FOCUS)}>
                  <Avatar name={displayName} />
                </Link>
              )}
              <button
                ref={menuBtnRef}
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
                aria-controls="site-menu"
                className={cx("flex items-center justify-center gap-2.5 h-11 min-w-11 px-3 sm:px-4 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] text-[color:var(--ink)] text-[13.5px] font-semibold hover:bg-[color:var(--inset)] active:scale-95 transition", FOCUS)}
              >
                <MenuIcon open={menuOpen} />
                <span className="hidden sm:block">Menu</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Reserves the bar's space so page content never starts underneath it */}
      <div aria-hidden="true" className="h-[var(--nav-h)]" />

      {/* Drawer (small screens). `invisible` when closed keeps its links out of the tab order */}
      <div
        id="site-menu"
        ref={drawerRef}
        className={cx("fixed inset-0 z-[70] lg:hidden", menuOpen ? "visible" : "invisible pointer-events-none transition-[visibility] duration-[420ms] motion-reduce:transition-none")}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
      >
        <div onClick={() => setMenuOpen(false)} className={cx("absolute inset-0 bg-[color:var(--overlay)] backdrop-blur-sm transition-opacity duration-[420ms]", menuOpen ? "opacity-100" : "opacity-0")} />
        <aside
          className={cx(
            "oc-glass absolute right-2 w-[92%] max-w-sm rounded-[28px] sh-pop flex flex-col overflow-hidden transition-transform duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
            menuOpen ? "translate-x-0" : "translate-x-[110%]"
          )}
          style={{ top: "calc(8px + env(safe-area-inset-top, 0px))", bottom: "calc(8px + env(safe-area-inset-bottom, 0px))" }}
        >
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-[color:var(--line-soft)] shrink-0">
            <Brand onClick={() => setMenuOpen(false)} />
            <button
              ref={closeRef}
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
              className={cx("w-11 h-11 flex items-center justify-center rounded-xl bg-[color:var(--inset)] text-[color:var(--ink)] hover:bg-[color:var(--line-soft)] active:scale-95 transition", FOCUS)}
            >
              <X className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
          </div>
          <div className="relative flex-1 min-h-0">
            <div
              ref={scrollRef}
              onScroll={checkMore}
              className={cx(
                "h-full overflow-y-auto overscroll-contain px-3 py-3",
                // fade the bottom edge while there is more to see (works in both themes)
                moreBelow && "[mask-image:linear-gradient(to_bottom,black_calc(100%-72px),transparent)]"
              )}
            >
              {renderMenu()}
            </div>
            {moreBelow && (
              <button
                type="button"
                onClick={() => scrollRef.current?.scrollBy({ top: scrollRef.current.clientHeight * 0.7, behavior: "smooth" })}
                className={cx("absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 h-9 px-4 rounded-full border border-[color:var(--line)] bg-[color:var(--surface)] sh-pop text-[12.5px] font-semibold text-[color:var(--ink)] whitespace-nowrap", FOCUS)}
              >
                More below
                <ChevronDown className="w-4 h-4 animate-bounce motion-reduce:animate-none" aria-hidden="true" />
              </button>
            )}
          </div>
        </aside>
      </div>

      <QuickSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
};

export default Navbar;