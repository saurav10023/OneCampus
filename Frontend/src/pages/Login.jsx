import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, BellRing, CalendarDays, ChevronDown, Eye, EyeOff, Lock, Target, User, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  clearSessionExpiredNotice,
  getSavedAccounts,
  hasSessionExpiredNotice,
  removeSavedAccount,
  saveLoginAccount,
} from "../api/axios";
import { useBackendWarmup } from "../api/warmup";
import { errMsg } from "../api/endpoints";
import {
  AuthHero,
  AuthInput,
  AuthServerStatus,
  AuthTabs,
  FadeIn,
  useShake,
  useSubmitElapsed,
} from "../components/AuthKit";
import { Alert, Button, Card, cx } from "../components/Ui";

const FEATURES = [
  { icon: CalendarDays, title: "Today's classes", text: "See what's next as soon as you log in." },
  { icon: Target, title: "Attendance targets", text: "Know where you stand in every subject." },
  { icon: BellRing, title: "CR updates", text: "Catch class announcements in one place." },
];

const focusRing = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent-soft)]";

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { shaking, shake } = useShake();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberAccount, setRememberAccount] = useState(true);
  const [savedAccounts, setSavedAccounts] = useState([]);
  const [capsOn, setCapsOn] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [navigatingHome, setNavigatingHome] = useState(false);
  const [submitStartedAt, setSubmitStartedAt] = useState(0);
  const [sessionExpired] = useState(() => hasSessionExpiredNotice());
  const [accountsOpen, setAccountsOpen] = useState(false);
  const accountsRef = useRef(null);
  const accountsToggleRef = useRef(null);
  const passwordRef = useRef(null);
  const warmup = useBackendWarmup({ autoWarm: !user, trackElapsed: true });
  const submitElapsed = useSubmitElapsed(submitStartedAt);

  useEffect(() => {
    getSavedAccounts()
      .then(setSavedAccounts)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!sessionExpired) return undefined;
    const timer = setTimeout(() => clearSessionExpiredNotice(), 150);
    return () => clearTimeout(timer);
  }, [sessionExpired]);

  // Close the saved-accounts dropdown on outside click or Escape.
  useEffect(() => {
    if (!accountsOpen) return undefined;
    const onPointer = (e) => {
      if (!accountsRef.current?.contains(e.target)) setAccountsOpen(false);
    };
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setAccountsOpen(false);
      accountsToggleRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [accountsOpen]);

  const notice = location.state?.registered ? "Your account is ready. Log in to get started." : "";

  if (user && !loading && !navigatingHome) return <Navigate to="/" replace />;

  const performLogin = async ({ id, pw, shouldSave }) => {
    setError("");
    try {
      const loggedIn = await login({ identifier: id.trim(), password: pw });
      setNavigatingHome(true);
      if (shouldSave) {
        // Saving the account is optional: a failure here must not block a successful login.
        try {
          setSavedAccounts(await saveLoginAccount({ identifier: id.trim(), user: loggedIn }));
        } catch {
          /* ignore */
        }
      }
      navigate("/", { replace: true });
      return true;
    } catch (err) {
      setNavigatingHome(false);
      setError(errMsg(err, "We couldn't log you in. Check your details and try again."));
      shake();
      return false;
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError("Enter both your username/mobile and password.");
      shake();
      return;
    }
    setLoading(true);
    setSubmitStartedAt(Date.now());
    let ok = false;
    try {
      ok = await performLogin({ id: identifier, pw: password, shouldSave: rememberAccount });
    } finally {
      if (!ok) {
        setLoading(false);
        setSubmitStartedAt(0);
      }
    }
  };

  const pickSavedAccount = (acc) => {
    setIdentifier(acc.identifier);
    setPassword("");
    setError("");
    setAccountsOpen(false);
    setTimeout(() => passwordRef.current?.focus(), 0);
  };

  const removeAcc = async (id) => {
    const next = await removeSavedAccount(id);
    setSavedAccounts(next);
    if (next.length === 0) setAccountsOpen(false);
    else accountsToggleRef.current?.focus();
  };

  const watchCaps = (e) => setCapsOn(Boolean(e.getModifierState?.("CapsLock")));

  return (
    <div className="flex min-h-[calc(100dvh-5rem)] items-center px-3 py-3 sm:px-6 lg:px-10">
      <div className="mx-auto w-full min-w-0 max-w-md md:max-w-lg lg:max-w-5xl xl:max-w-6xl [@media(max-height:500px)_and_(min-width:640px)]:max-w-2xl">
        <FadeIn>
          <Card
            className={cx(
              "w-full min-w-0 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:rounded-3xl lg:shadow-2xl lg:shadow-black/30",
              shaking && "motion-safe:animate-pulse",
            )}
          >
            {/* Brand panel: large screens only */}
            <aside
              aria-label="What you get after logging in"
              className="relative hidden flex-col justify-center overflow-hidden rounded-l-3xl border-r border-[color:var(--line)] bg-[color:var(--inset)] p-10 lg:flex xl:p-14"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[color:var(--accent)] opacity-20 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-32 -right-20 h-72 w-72 rounded-full bg-[color:var(--accent-soft)] opacity-10 blur-3xl"
              />
              <div className="relative">
                <p className="text-4xl font-extrabold leading-[1.1] tracking-tight text-[color:var(--ink)] xl:text-5xl">
                  Your college day,
                  <span className="block text-[color:var(--accent-soft)]">at a glance.</span>
                </p>
                <ul className="mt-10 space-y-6 [@media(max-height:760px)]:mt-6 [@media(max-height:760px)]:space-y-4">
                  {FEATURES.map(({ icon: Icon, title, text }) => (
                    <li key={title} className="flex items-center gap-4">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--brand-line)] bg-[color:var(--brand-bg)] text-[color:var(--brand-fg)]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-[15px] font-bold text-[color:var(--ink)]">{title}</p>
                        <p className="text-[13.5px] text-[color:var(--muted)]">{text}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>

            {/* text-base on phones stops iOS from zooming into focused inputs */}
            <div className="min-w-0 p-4 min-[400px]:p-5 sm:p-8 [@media(max-height:760px)]:!py-4 [&_input:not([type=checkbox])]:min-h-11 [&_input]:text-base sm:[&_input]:text-sm">
              <AuthTabs current="login" />
              <div className="[@media(max-height:760px)]:[&_h1]:text-xl [@media(max-height:760px)]:[&_p]:hidden [@media(max-height:760px)]:[&>*]:mb-3">
                <AuthHero
                  title="Welcome back"
                  subtitle="Log in to see today's classes, attendance targets, and CR updates."
                />
              </div>

              <AuthServerStatus
                status={warmup.status}
                isWarming={warmup.isWarming}
                showReadyBanner={warmup.showReadyBanner}
                elapsedSec={warmup.elapsedSec}
                onRetry={() => warmup.warmBackend({ force: true })}
              />

              {savedAccounts.length > 0 && (
                <div ref={accountsRef} className="relative mb-4 [@media(max-height:760px)]:mb-3">
                  <button
                    ref={accountsToggleRef}
                    type="button"
                    disabled={loading}
                    aria-expanded={accountsOpen}
                    aria-controls="saved-accounts"
                    onClick={() => setAccountsOpen((o) => !o)}
                    className={cx(
                      "flex min-h-12 w-full items-center gap-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] px-3 text-left transition-colors hover:border-[color:var(--accent-soft)]",
                      focusRing,
                    )}
                  >
                    <span aria-hidden="true" className="flex shrink-0 -space-x-2">
                      {savedAccounts.slice(0, 3).map((acc) => (
                        <span
                          key={acc.identifier}
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--brand-line)] bg-[color:var(--brand-bg)] text-[12px] font-bold uppercase text-[color:var(--brand-fg)]"
                        >
                          {(acc.fullName || acc.username || acc.identifier).charAt(0)}
                        </span>
                      ))}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-[color:var(--ink)]">
                      Saved accounts ({savedAccounts.length})
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={cx(
                        "h-4 w-4 shrink-0 text-[color:var(--muted)] motion-safe:transition-transform",
                        accountsOpen && "rotate-180",
                      )}
                    />
                  </button>
                  {/* Floats over the form, so opening it never pushes the page into scrolling */}
                  <ul
                    id="saved-accounts"
                    hidden={!accountsOpen}
                    className="absolute inset-x-0 top-full z-20 mt-2 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] p-1.5 shadow-2xl shadow-black/50 [@media(max-height:760px)]:max-h-44"
                  >
                    {savedAccounts.map((acc) => {
                      const label = acc.fullName || acc.username || acc.identifier;
                      const selected = identifier === acc.identifier;
                      return (
                        <li
                          key={acc.identifier}
                          className={cx(
                            "flex items-center gap-1 rounded-lg border pr-1 transition-colors hover:border-[color:var(--accent-soft)]",
                            selected ? "border-[color:var(--accent-soft)]" : "border-transparent",
                          )}
                        >
                          {/* Two sibling buttons, so keyboard and screen readers can reach each one */}
                          <button
                            type="button"
                            disabled={loading}
                            aria-pressed={selected}
                            onClick={() => pickSavedAccount(acc)}
                            className={cx(
                              "flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-left",
                              focusRing,
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[color:var(--brand-line)] bg-[color:var(--brand-bg)] text-[13px] font-bold uppercase text-[color:var(--brand-fg)]"
                            >
                              {label.charAt(0)}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-[14px] font-semibold text-[color:var(--ink)]">
                                {label}
                              </span>
                              <span className="block truncate text-[12px] text-[color:var(--muted)]">
                                @{acc.username || acc.identifier}
                                {acc.role && acc.role !== "student" ? ` · ${acc.role}` : ""}
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => removeAcc(acc.identifier)}
                            aria-label={`Remove saved account ${label}`}
                            className={cx(
                              "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[color:var(--muted)] hover:bg-[color:var(--bad-bg)] hover:text-[color:var(--bad-fg)]",
                              focusRing,
                            )}
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <form
                onSubmit={submit}
                noValidate
                className="space-y-4 [@media(max-height:760px)]:space-y-2.5 [@media(max-height:500px)_and_(min-width:640px)]:grid [@media(max-height:500px)_and_(min-width:640px)]:grid-cols-2 [@media(max-height:500px)_and_(min-width:640px)]:gap-x-3 [@media(max-height:500px)_and_(min-width:640px)]:space-y-0 [@media(max-height:500px)_and_(min-width:640px)]:gap-y-2 [@media(max-height:500px)_and_(min-width:640px)]:[&>*]:col-span-2 [@media(max-height:500px)_and_(min-width:640px)]:[&>.field]:col-span-1"
                aria-busy={loading}
              >
                {notice && <Alert type="success">{notice}</Alert>}
                {!notice && sessionExpired && (
                  <Alert type="info">Your session expired after inactivity. Please log in again.</Alert>
                )}
                <div role="alert" className="empty:hidden">
                  {error && <Alert type="error">{error}</Alert>}
                </div>

                <div className="field min-w-0">
                  <AuthInput
                    id="identifier"
                    label="Username or mobile number"
                    icon={User}
                    type="text"
                    placeholder="yourname or 10-digit mobile"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    required
                  />
                </div>

                <div className="field min-w-0">
                  <AuthInput
                    ref={passwordRef}
                    id="password"
                    label="Password"
                    icon={Lock}
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={watchCaps}
                    onKeyUp={watchCaps}
                    autoComplete="current-password"
                    enterKeyHint="go"
                    required
                    hint={capsOn ? "Caps Lock is on." : undefined}
                    rightSlot={
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className={cx(
                          "flex h-10 w-10 items-center justify-center rounded-lg text-[color:var(--muted)] hover:text-[color:var(--ink)]",
                          focusRing,
                        )}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    }
                  />
                </div>

                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[13.5px] text-[color:var(--body)]">
                  <input
                    type="checkbox"
                    checked={rememberAccount}
                    onChange={(e) => setRememberAccount(e.target.checked)}
                    className="h-5 w-5 shrink-0 accent-[color:var(--accent)]"
                  />
                  Remember my username on this device
                </label>

                <Button type="submit" loading={loading} className="min-h-12 w-full [@media(max-height:760px)]:min-h-11">
                  {loading
                    ? submitElapsed >= 8
                      ? warmup.isWarm
                        ? `Still logging in (${submitElapsed}s)...`
                        : `Starting workspace (${submitElapsed}s)...`
                      : submitElapsed >= 2 && !warmup.isWarm
                        ? "Connecting..."
                        : "Logging in..."
                    : "Log in"}
                  {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                </Button>
                <p role="status" className="text-center text-[12px] text-[color:var(--muted)] empty:hidden">
                  {loading && submitElapsed >= 3 && !warmup.isWarm
                    ? "Hang tight, we're starting your workspace. No need to refresh."
                    : ""}
                </p>
              </form>

              <div className="mt-4 [@media(max-height:760px)]:mt-2 [@media(max-height:760px)]:pt-1 flex flex-wrap items-center justify-between gap-x-4 border-t border-[color:var(--line-soft)] pt-2 text-[13.5px] text-[color:var(--muted)]">
                <span className="flex min-h-11 items-center gap-1">
                  New here?
                  <Link
                    to="/register"
                    className={cx("rounded font-semibold text-[color:var(--accent-soft)] hover:underline", focusRing)}
                  >
                    Create account
                  </Link>
                </span>
                <Link
                  to="/support"
                  className={cx("flex min-h-11 items-center rounded hover:text-[color:var(--ink)]", focusRing)}
                >
                  Need help?
                </Link>
              </div>
            </div>
          </Card>
        </FadeIn>
      </div>
    </div>
  );
}