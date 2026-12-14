import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, ChevronDown, Eye, EyeOff, Lock, Sparkles, Trash2, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getSavedAccounts, removeSavedAccount, saveLoginAccount } from "../api/axios";
import { errDetails } from "../api/endpoints";
import { AuthHero, AuthInput, AuthTabs, FadeIn, useShake } from "../components/AuthKit";
import { Alert, Button, Card, cx } from "../components/Ui";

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
  const [errorInfo, setErrorInfo] = useState(null);
  const [showErrDetails, setShowErrDetails] = useState(false);
  const [loading, setLoading] = useState(false);
  const [quickBusy, setQuickBusy] = useState("");

  useEffect(() => {
    getSavedAccounts().then(setSavedAccounts).catch(() => {});
  }, []);

  const from = location.state?.from?.pathname || "/dashboard";
  const notice = location.state?.registered ? "Your account is ready. Log in to get started." : "";

  if (user) return <Navigate to={from} replace />;

  const performLogin = async ({ id, pw, shouldSave }) => {
    setErrorInfo(null);
    setShowErrDetails(false);
    try {
      const loggedIn = await login({ identifier: id.trim(), password: pw });
      if (shouldSave) {
        const next = await saveLoginAccount({ identifier: id.trim(), password: pw, user: loggedIn });
        setSavedAccounts(next);
      }
      navigate(from, { replace: true });
    } catch (err) {
      setErrorInfo(errDetails(err, "We couldn't log you in. Check your details and try again."));
      shake();
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setErrorInfo({ message: "Enter both your username/mobile and password." });
      shake();
      return;
    }
    setLoading(true);
    try {
      await performLogin({ id: identifier, pw: password, shouldSave: rememberAccount });
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (acc) => {
    setQuickBusy(acc.identifier);
    setIdentifier(acc.identifier);
    setPassword(acc.password);
    try {
      await performLogin({ id: acc.identifier, pw: acc.password, shouldSave: true });
    } finally {
      setQuickBusy("");
    }
  };

  const removeAcc = async (e, id) => {
    e.stopPropagation();
    const next = await removeSavedAccount(id);
    setSavedAccounts(next);
  };

  const watchCaps = (e) => setCapsOn(Boolean(e.getModifierState?.("CapsLock")));

  return (
    <div className="min-h-[calc(100dvh-5rem)] flex items-center py-6 sm:py-10 px-3 sm:px-6">
      <div className="w-full max-w-md mx-auto">
        <FadeIn>
          <Card className={cx("p-5 sm:p-7", shaking && "animate-pulse")}>
            <AuthTabs current="login" />
            <AuthHero
              title="Welcome back"
              subtitle="Log in to see today's classes, attendance targets, and CR updates."
            />

            {savedAccounts.length > 0 && (
              <div className="mb-5 space-y-2">
                <p className="text-[11.5px] font-bold uppercase tracking-wider text-[color:var(--muted)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[color:var(--accent-soft)]" />
                  One-tap saved accounts
                </p>
                <div className="space-y-1.5">
                  {savedAccounts.map((acc) => {
                    const busy = quickBusy === acc.identifier;
                    const label = acc.fullName || acc.username || acc.identifier;
                    return (
                      <div
                        key={acc.identifier}
                        onClick={() => !busy && !loading && quickLogin(acc)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if ((e.key === "Enter" || e.key === " ") && !busy && !loading) {
                            e.preventDefault();
                            quickLogin(acc);
                          }
                        }}
                        className="rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] hover:border-[color:var(--accent-soft)] px-3 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--brand-fg)] text-[13px] font-bold flex items-center justify-center uppercase shrink-0">
                            {label.charAt(0)}
                          </span>
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold text-[color:var(--ink)] truncate">{label}</p>
                            <p className="text-[11.5px] text-[color:var(--muted)] truncate">
                              @{acc.username || acc.identifier}
                              {acc.role && acc.role !== "student" ? ` · ${acc.role}` : ""}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[12px] font-semibold text-[color:var(--accent-soft)]">
                            {busy ? "Signing in…" : "Tap to log in"}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => removeAcc(e, acc.identifier)}
                            aria-label={`Remove saved account ${label}`}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-[color:var(--muted)] hover:bg-[color:var(--bad-bg)] hover:text-[color:var(--bad-fg)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <form onSubmit={submit} className="space-y-4">
              {notice && <Alert type="success">{notice}</Alert>}

              {errorInfo && (
                <Alert type="error" className="space-y-2">
                  <p className="font-medium">{errorInfo.message}</p>
                  {errorInfo.status && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowErrDetails((v) => !v)}
                        className="inline-flex items-center gap-1 text-[12px] font-semibold underline opacity-85"
                      >
                        <span>Technical details</span>
                        <ChevronDown className={cx("w-3.5 h-3.5 transition-transform", showErrDetails && "rotate-180")} />
                      </button>
                      {showErrDetails && (
                        <div className="mt-2 rounded-lg bg-black/10 dark:bg-black/30 p-2.5 text-[11.5px] font-mono break-all space-y-0.5">
                          <div>Status: {errorInfo.status}</div>
                          <div>Request: {errorInfo.request}</div>
                          <div>Raw: {errorInfo.raw}</div>
                        </div>
                      )}
                    </div>
                  )}
                </Alert>
              )}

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
                required
              />

              <AuthInput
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
                required
                hint={capsOn ? "Caps Lock is on." : undefined}
                rightSlot={
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--ink)]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />

              <label className="flex items-center gap-2.5 text-[13px] text-[color:var(--body)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberAccount}
                  onChange={(e) => setRememberAccount(e.target.checked)}
                  className="w-4 h-4 accent-[color:var(--accent)]"
                />
                Save on this device for one-tap login
              </label>

              <Button type="submit" loading={loading} disabled={Boolean(quickBusy)} className="w-full">
                {loading ? "Logging in..." : "Log in"}
                {!loading && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
              </Button>
            </form>

            <div className="mt-5 pt-4 border-t border-[color:var(--line-soft)] flex items-center justify-between text-[13px] text-[color:var(--muted)]">
              <span>
                New here?{" "}
                <Link to="/register" className="font-semibold text-[color:var(--accent-soft)] hover:underline">
                  Create account
                </Link>
              </span>
              <Link to="/support" className="hover:text-[color:var(--ink)]">
                Need help?
              </Link>
            </div>
          </Card>
        </FadeIn>
      </div>
    </div>
  );
}
