import { cx } from "../Ui";

export const ROUTES = {
  dashboard: "/dashboard",
  attendance: "/attendance",
  calendar: "/calendar",
  official: "/official",
  setup: "/onboarding/setup",
  crStudio: "/cr-studio",
  crRequest: "/cr-studio",
  register: "/register",
  login: "/login",
  setups: "/setups",
};

export const Card = ({ className, ...p }) => <div className={cx("oc-card", className)} {...p} />;
export const Glass = ({ className, ...p }) => <div className={cx("oc-glass rounded-[22px]", className)} {...p} />;

export const Title = ({ children, right }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-3">
    <h2 className="text-[16px] sm:text-[17px] font-bold tracking-tight text-[color:var(--ink)]">{children}</h2>
    {right}
  </div>
);

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1";
const SOFT =
  "bg-[color:var(--inset)] dark:bg-[rgba(255,255,255,0.07)] border border-[color:var(--line)] text-[color:var(--ink)] hover:bg-[color:var(--hover)] hover:border-[color:var(--line-strong)] transition-colors";

export const linkBase =
  "inline-flex w-full min-[420px]:w-auto items-center justify-center gap-2 h-11 px-6 rounded-xl text-[14px] font-semibold active:scale-[0.98] " + FOCUS;
export const linkPrimary = "bg-[color:var(--accent)] border border-[color:var(--accent)] text-white hover:bg-[color:var(--accent-hover)] transition-colors";
export const linkGlass = SOFT;
export const ghost = cx(SOFT, "inline-flex items-center gap-1.5 h-9 min-w-9 justify-center px-3 rounded-xl text-[12.5px] font-semibold", FOCUS);
export const glassGhost = ghost;
export const H2 = "text-[22px] sm:text-[28px] font-bold tracking-tight leading-[1.15] text-[color:var(--ink)]";

export const pad = (n) => String(n).padStart(2, "0");
export const local = (s) => new Date(`${s}T00:00:00`);
export const toIso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const fmtLong = (s) => local(s).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
export const fmtShort = (s) => local(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
export const dayName = (d, f = "short") => local(d).toLocaleDateString("en-IN", { weekday: f });
export const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};
export const mins = (t) => {
  const [h, m] = String(t).split(":").map(Number);
  return h * 60 + m;
};
export const tone = { holiday: "red", exam: "brand", quiz: "violet", event: "green" };

export const MAX_OFF = 60;
export const LOOKAHEAD = 14;
