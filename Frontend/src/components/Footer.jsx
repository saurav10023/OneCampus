import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import BrandLogo from "./BrandLogo";
import { useAuth } from "../context/AuthContext";

const WHATSAPP_NUMBER = "919801733223";
const WHATSAPP_DISPLAY = "+91 98017 33223";

const waLink = (text) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

const COLUMNS = [
  {
    title: "Product",
    links: [
      { to: "/", label: "Home" },
      { to: "/dashboard", label: "Today", auth: true },
      { to: "/timetable", label: "Timetable", auth: true },
      { to: "/attendance", label: "Attendance", auth: true },
      { to: "/setups", label: "Setups", auth: true },
      { to: "/register", label: "Get started", guest: true },
    ],
  },
  {
    title: "For class reps",
    links: [
      { to: "/cr-studio", label: "CR Studio", auth: true },
      { to: "/support", label: "Support & FAQs" },
      { to: "/login", label: "Log in to publish", guest: true },
    ],
  },
  {
    title: "Account",
    links: [
      { to: "/profile", label: "Your profile", auth: true },
      { to: "/login", label: "Log in", guest: true },
      { to: "/register", label: "Create account", guest: true },
    ],
  },
];

const supportLinks = [
  { to: "/support", label: "Help & FAQs" },
  { href: waLink("Hi BitAttend, I need some help."), label: "Chat on WhatsApp", external: true },
  {
    href: waLink("Hi BitAttend, I want to report a problem.\n\nWhat happened:\nPage / screen:\nDevice and browser:"),
    label: "Report a problem",
    external: true,
  },
];

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1";

const WhatsAppIcon = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.83 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07s.89 2.4 1.01 2.56c.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.23-.16-.48-.29Z" />
  </svg>
);

const linkCls =
  "group relative inline-flex w-fit items-center gap-1 text-[14px] text-[color:var(--muted)] hover:text-[color:var(--ink)] transition-colors duration-200 rounded-md " +
  FOCUS;

const Underline = () => (
  <span
    aria-hidden="true"
    className="absolute -bottom-0.5 left-0 h-px w-full origin-left scale-x-0 bg-[color:var(--accent-soft)] transition-transform duration-300 ease-out group-hover:scale-x-100 motion-reduce:transition-none"
  />
);

const NavItem = ({ item }) => {
  if (item.external) {
    return (
      <a href={item.href} target="_blank" rel="noopener noreferrer" className={linkCls}>
        <span className="relative">
          {item.label}
          <Underline />
        </span>
        <ArrowUpRight className="w-3.5 h-3.5 text-[color:var(--faint)] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[color:var(--accent-soft)]" aria-hidden="true" />
      </a>
    );
  }
  return (
    <Link to={item.to} className={linkCls}>
      <span className="relative">
        {item.label}
        <Underline />
      </span>
    </Link>
  );
};

const Footer = () => {
  const { user } = useAuth();
  const ref = useRef(null);
  const [shown, setShown] = useState(() => typeof window !== "undefined" && !("IntersectionObserver" in window));

  useEffect(() => {
    const el = ref.current;
    if (!el || shown) return undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shown]);

  const showLink = (l) => (!l.auth || user) && (!l.guest || !user);

  return (
    <footer ref={ref} className="relative z-10 w-full mt-auto px-3 sm:px-6 lg:px-8 pt-10 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div
        className={`oc-card mx-auto max-w-6xl transition-all duration-700 ease-out motion-reduce:transition-none ${
          shown ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
        }`}
      >
        <div className="px-6 sm:px-10 pt-10 pb-8">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4 space-y-5">
              <Link to="/" className={`inline-flex items-center gap-2.5 rounded-xl ${FOCUS}`}>
                <BrandLogo className="w-9 h-9 rounded-xl" />
                <span className="text-[17px] font-bold tracking-tight text-[color:var(--ink)]">BitAttend</span>
              </Link>

              <p className="text-[14px] leading-relaxed text-[color:var(--muted)] max-w-xs">
                Built for college schedules and the college attendance rules students actually live with.
              </p>

              <div className="space-y-2.5 pt-1">
                <a
                  href={waLink("Hi BitAttend, I need help.")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[color:var(--ok-bg)] border border-[color:var(--ok-line)] text-[13.5px] font-semibold text-[color:var(--ok-fg)] hover:brightness-95 transition active:scale-[0.98] ${FOCUS}`}
                >
                  <WhatsAppIcon className="w-4 h-4 shrink-0" />
                  Chat on WhatsApp
                  <span className="text-[color:var(--ok-fg)]/75 font-normal text-[12.5px] hidden sm:inline">· {WHATSAPP_DISPLAY}</span>
                </a>
                <p className="flex items-center gap-2 text-[12px] text-[color:var(--muted)] pl-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--ok-solid)]" aria-hidden="true" />
                  Support replies on WhatsApp
                </p>
              </div>
            </div>

            <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-8">
              {COLUMNS.map((col, idx) => {
                const items = col.links.filter(showLink);
                return (
                  <div
                    key={col.title}
                    style={{ transitionDelay: shown ? `${100 + idx * 55}ms` : "0ms" }}
                    className={`transition-all duration-700 ease-out motion-reduce:transition-none ${
                      shown ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
                    }`}
                  >
                    <p className="text-[11.5px] font-bold uppercase tracking-wider text-[color:var(--muted)] mb-3.5">{col.title}</p>
                    <ul className="flex flex-col gap-2.5">
                      {items.map((l) => (
                        <li key={l.label}>
                          <NavItem item={l} />
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}

              <div
                style={{ transitionDelay: shown ? `${100 + COLUMNS.length * 55}ms` : "0ms" }}
                className={`transition-all duration-700 ease-out motion-reduce:transition-none ${
                  shown ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
                }`}
              >
                <p className="text-[11.5px] font-bold uppercase tracking-wider text-[color:var(--muted)] mb-3.5">Support</p>
                <ul className="flex flex-col gap-2.5">
                  {supportLinks.map((l) => (
                    <li key={l.label}>
                      <NavItem item={l} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-5 border-t border-[color:var(--line-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] text-[color:var(--muted)]">
            <p>© {new Date().getFullYear()} BitAttend</p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                className={`group inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--muted)] hover:text-[color:var(--ink)] transition rounded-lg px-2 py-1 hover:bg-[color:var(--inset)] ${FOCUS}`}
              >
                Back to top
                <ArrowUp className="w-3.5 h-3.5 transition-transform duration-300 group-hover:-translate-y-0.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
