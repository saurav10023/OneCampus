import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowRight,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  Trash2,
  User,
  Zap,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, Navigate, useLocation, useNavigate } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { Alert, Checkbox } from '@/components/Ui';
import { AuthHero, AuthInput, AuthServerStatus, AuthTabs, FadeIn, useShake, useSubmitElapsed } from '@/components/AuthKit';
import {
  getSavedAccounts,
  hydrateSession,
  removeSavedAccount,
  saveLoginAccount,
} from '@/api/axios';
import { useBackendWarmup } from '@/api/warmup';
import { errDetails } from '@/api/endpoints';
import { useThemeTokens } from '@/styles/darkTheme';

/* ---------- Glass theme (same as Calendar) ---------- */

const HAIR = StyleSheet.hairlineWidth;

const DARK = {
  card: '#0D1017',
  fill: '#0C1018',
  press: '#141A28',
  line: 'rgba(255,255,255,0.10)',
  rim: 'rgba(255,255,255,0.18)',
};

const flat = ({ pressed } = {}) => ({
  backgroundColor: pressed ? DARK.press : DARK.fill,
  borderWidth: 1,
  borderColor: DARK.line,
  borderTopColor: 'rgba(255,255,255,0.15)',
});

const alpha = (c, a, fallback) => {
  const m = typeof c === 'string' && /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const tinted = (color, dark, pressed) =>
  dark
    ? {
        backgroundColor: alpha(color, pressed ? 0.22 : 0.14, DARK.press),
        borderWidth: 1,
        borderColor: alpha(color, 0.36, DARK.line),
        borderTopColor: alpha(color, 0.48, DARK.rim),
      }
    : {
        backgroundColor: alpha(color, pressed ? 0.14 : 0.08, '#F1F5F9'),
        borderWidth: HAIR,
        borderColor: alpha(color, 0.24, 'rgba(15,23,42,0.08)'),
      };

const well = (colors, dark, pressed) =>
  dark
    ? flat({ pressed })
    : { backgroundColor: pressed ? colors.line : colors.inset, borderWidth: HAIR, borderColor: colors.lineSoft };

/* Use the readable theme accentInk token on dark/light surfaces. */
const accentText = (colors) => colors.accentInk || colors.accent;

const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View
      style={[
        {
          borderRadius: 22,
          backgroundColor: dark ? DARK.card : colors.surface,
          borderWidth: dark ? 1 : HAIR,
          borderColor: dark ? DARK.line : colors.line,
        },
        dark && { borderTopColor: DARK.rim },
        style,
      ]}
    >
      {children}
    </View>
  );
};

/* The one primary action: white in dark, accent in light. Shows a spinner while loading. */
const PrimaryBtn = ({ label, icon: Icon, iconAfter, onPress, loading, disabled, style }) => {
  const { colors, dark } = useThemeTokens();
  const off = Boolean(disabled || loading);
  const text = dark ? '#111113' : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: Boolean(loading) }}
      style={({ pressed }) => [
        gk.btn,
        { backgroundColor: dark ? '#F4F4F5' : colors.accent, opacity: pressed ? 0.85 : 1 },
        off && { opacity: 0.55 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={text} /> : Icon && !iconAfter ? <Icon size={15} color={text} /> : null}
      <Text numberOfLines={1} style={[gk.btnText, { color: text }]}>{label}</Text>
      {Icon && iconAfter && !loading ? <Icon size={15} color={text} /> : null}
    </Pressable>
  );
};

const gk = StyleSheet.create({
  btn: { minHeight: 42, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  btnText: { flexShrink: 1, fontSize: 14, fontWeight: '700' },
});

const greetingNow = () => {
  const h = new Date().getHours();
  if (h < 5) return 'Up late?';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

const initialsOf = (acc) => {
  const src = acc.fullName || acc.username || acc.identifier || '?';
  const parts = src.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
};

const Login = () => {
  const { user, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { colors, dark } = useThemeTokens();
  const aliveRef = useRef(true);
  const passwordRef = useRef(null);
  const [shakeStyle, shake] = useShake();
  const greeting = useMemo(greetingNow, []);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saveOnDevice, setSaveOnDevice] = useState(true);
  const [savedAccounts, setSavedAccounts] = useState([]);
  const [oneTapId, setOneTapId] = useState(null);
  const [error, setError] = useState('');
  const [errorDetail, setErrorDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [navigatingHome, setNavigatingHome] = useState(false);
  const [submitStartedAt, setSubmitStartedAt] = useState(0);
  const [showDetails, setShowDetails] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const warmup = useBackendWarmup({ autoWarm: !user, trackElapsed: true });
  const submitElapsed = useSubmitElapsed(submitStartedAt);

  // An unconfirmed remove disarms itself.
  useEffect(() => {
    if (!confirmRemove) return undefined;
    const t = setTimeout(() => setConfirmRemove(null), 3000);
    return () => clearTimeout(t);
  }, [confirmRemove]);

  useEffect(() => {
    aliveRef.current = true;
    Promise.all([hydrateSession(), getSavedAccounts()]).then(([, accounts]) => {
      if (!aliveRef.current) return;
      setSavedAccounts(accounts);
    });
    return () => {
      aliveRef.current = false;
    };
  }, []);

  usePullToRefresh(async () => {
    const [, accounts] = await Promise.all([hydrateSession(), getSavedAccounts()]);
    if (!aliveRef.current) return;
    setSavedAccounts(accounts);
    setError('');
    setErrorDetail(null);
  });

  useEffect(() => {
    if (error) shake();
  }, [error, shake]);

  const notice = location.state?.registered ? 'Your account is ready. Log in to get started.' : '';

  if (user && !loading && !oneTapId && !navigatingHome) return <Navigate to="/" replace />;

  const runLogin = async ({ id, pw, shouldSave, fromOneTap }) => {
    setError('');
    setErrorDetail(null);
    setSubmitStartedAt(Date.now());
    if (fromOneTap) setOneTapId(id);
    else setLoading(true);
    let succeeded = false;

    try {
      const loggedUser = await login({ identifier: id, password: pw });
      succeeded = true;
      if (aliveRef.current) setNavigatingHome(true);
      if (shouldSave) {
        await saveLoginAccount({ identifier: id, password: pw, user: loggedUser });
      }
      if (aliveRef.current) {
        navigate('/', { replace: true });
      }
    } catch (err) {
      if (!aliveRef.current) return;
      setNavigatingHome(false);
      const details = errDetails(err, "We couldn't log you in. Check your details and try again.");
      setError(details.message);
      setErrorDetail(details);
    } finally {
      if (aliveRef.current && !succeeded) {
        setLoading(false);
        setOneTapId(null);
        setSubmitStartedAt(0);
      }
    }
  };

  const submit = async () => {
    const cleanId = identifier.trim();
    if (!cleanId) {
      setError('Enter your username or 10-digit mobile number.');
      setErrorDetail(null);
      return;
    }
    if (!password) {
      setError('Enter your password.');
      setErrorDetail(null);
      return;
    }
    await runLogin({ id: cleanId, pw: password, shouldSave: saveOnDevice, fromOneTap: false });
  };

  const handleOneTap = async (acc) => {
    setIdentifier(acc.identifier);
    setPassword(acc.password);
    await runLogin({ id: acc.identifier, pw: acc.password, shouldSave: true, fromOneTap: true });
  };

  const handleRemoveSaved = async (accIdentifier) => {
    if (confirmRemove !== accIdentifier) return setConfirmRemove(accIdentifier);
    setConfirmRemove(null);
    const next = await removeSavedAccount(accIdentifier);
    if (aliveRef.current) setSavedAccounts(next);
  };

  const busy = loading || Boolean(oneTapId) || navigatingHome;
  const lineColor = dark ? DARK.line : colors.line;

  return (
    <View style={styles.page}>
      <View style={styles.center}>
        <FadeIn>
          <AuthHero eyebrow={greeting} title="Welcome back" subtitle="Log in to continue." />
        </FadeIn>

        <FadeIn delay={70}>
          <AuthTabs active="login" />
        </FadeIn>

        <FadeIn delay={130}>
          <Animated.View style={shakeStyle}>
            <Panel style={styles.card}>
              <AuthServerStatus
                status={warmup.status}
                isWarming={warmup.isWarming}
                showReadyBanner={warmup.showReadyBanner}
                elapsedSec={warmup.elapsedSec}
                onRetry={() => warmup.warmBackend({ force: true })}
              />
              {notice ? <Alert type="success">{notice}</Alert> : null}
              {error ? <Alert type="error">{error}</Alert> : null}
              {errorDetail ? (
                <View style={{ gap: 6 }}>
                  <Pressable
                    onPress={() => setShowDetails((v) => !v)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showDetails }}
                    hitSlop={8}
                  >
                    <Text style={[styles.detailsToggle, { color: accentText(colors, dark) }]}>
                      {showDetails ? 'Hide error details' : 'Show error details'}
                    </Text>
                  </Pressable>
                  {showDetails ? (
                    <View style={[styles.errBox, tinted(colors.badSolid, dark)]}>
                      {[
                        ['Code', errorDetail.code],
                        ['Status', errorDetail.status],
                        ['Request', errorDetail.request],
                        ['Raw', errorDetail.raw],
                      ].map(([label, value]) => (
                        <Text key={label} selectable style={[styles.errBoxLine, { color: colors.body }]}>
                          {label}: {value}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}

              {savedAccounts.length > 0 ? (
                <View style={styles.group}>
                  <View style={styles.sectionHeader}>
                    <Zap size={13} color={accentText(colors, dark)} />
                    <Text style={[styles.sectionLabel, { color: colors.muted }]}>One-tap login</Text>
                    <Text style={[styles.sectionHint, { color: colors.muted }]}>Saved on this device</Text>
                  </View>

                  <View style={styles.oneTapList}>
                    {savedAccounts.map((acc) => {
                      const isSigning = oneTapId === acc.identifier;
                      const primary = acc.fullName || acc.username || acc.identifier;
                      const secondary = acc.username ? `@${acc.username}` : acc.identifier;
                      return (
                        <View key={acc.identifier} style={[styles.savedCard, well(colors, dark)]}>
                          <Pressable
                            onPress={() => handleOneTap(acc)}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel={`One-tap log in as ${primary}`}
                            style={({ pressed }) => [
                              styles.savedMainBtn,
                              pressed && { backgroundColor: dark ? DARK.press : colors.line },
                            ]}
                          >
                            <View style={[styles.savedAvatar, tinted(colors.accent, dark)]}>
                              <Text style={[styles.savedAvatarText, { color: dark ? colors.ink : colors.accent }]}>
                                {initialsOf(acc)}
                              </Text>
                            </View>
                            <View style={styles.savedMeta}>
                              <Text style={[styles.savedName, { color: colors.ink }]} numberOfLines={1}>
                                {primary}
                              </Text>
                              <Text style={[styles.savedSub, { color: colors.muted }]} numberOfLines={1}>
                                {secondary}
                              </Text>
                            </View>
                            {isSigning ? (
                              <ActivityIndicator size="small" color={accentText(colors, dark)} />
                            ) : (
                              <ChevronRight size={18} color={colors.faint} />
                            )}
                          </Pressable>
                          <Pressable
                            onPress={() => handleRemoveSaved(acc.identifier)}
                            disabled={busy}
                            hitSlop={6}
                            accessibilityRole="button"
                            accessibilityLabel={confirmRemove === acc.identifier ? `Confirm remove ${primary}` : `Remove saved account ${primary}`}
                            style={({ pressed }) => [
                              styles.savedDeleteBtn,
                              { borderLeftColor: lineColor },
                              pressed && { backgroundColor: dark ? DARK.press : colors.line },
                            ]}
                          >
                            {confirmRemove === acc.identifier ? (
                              <Text numberOfLines={1} style={[styles.confirmText, { color: colors.badFg }]}>Remove?</Text>
                            ) : (
                              <Trash2 size={16} color={colors.badIcon} />
                            )}
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>

                  <View style={styles.dividerRow}>
                    <View style={[styles.dividerLine, { backgroundColor: lineColor }]} />
                    <Text style={[styles.dividerText, { color: colors.muted }]}>or log in manually</Text>
                    <View style={[styles.dividerLine, { backgroundColor: lineColor }]} />
                  </View>
                </View>
              ) : null}

              <View style={styles.group}>
                <AuthInput
                  label="Username or mobile number"
                  icon={User}
                  placeholder="Username or 10-digit mobile"
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  blurOnSubmit={false}
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />

                <AuthInput
                  ref={passwordRef}
                  label="Password"
                  icon={Lock}
                  placeholder="Enter your password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="go"
                  onSubmitEditing={submit}
                  trailing={
                    <Pressable
                      onPress={() => setShowPassword((s) => !s)}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                      style={({ pressed }) => [styles.eyeBtn, pressed && { backgroundColor: dark ? DARK.press : colors.inset }]}
                    >
                      {showPassword ? (
                        <EyeOff size={18} color={colors.muted} />
                      ) : (
                        <Eye size={18} color={colors.muted} />
                      )}
                    </Pressable>
                  }
                />

                <Checkbox
                  checked={saveOnDevice}
                  onChange={setSaveOnDevice}
                  disabled={busy}
                  label={Platform.OS === 'web' ? 'Remember me for one-tap login' : 'Save on this phone for one-tap login'}
                />

                <PrimaryBtn
                  label={
                    loading
                      ? submitElapsed >= 8
                        ? warmup.isWarm
                          ? `Still logging in (${submitElapsed}s)...`
                          : `Waking server (${submitElapsed}s)...`
                        : submitElapsed >= 2 && !warmup.isWarm
                          ? 'Waking up server...'
                          : 'Logging in...'
                      : 'Log in'
                  }
                  icon={ArrowRight}
                  iconAfter
                  onPress={submit}
                  loading={loading}
                  disabled={busy}
                  style={styles.submitBtn}
                />
                {busy && submitElapsed >= 3 && !warmup.isWarm ? (
                  <Text style={[styles.wakeHint, { color: colors.muted }]}>
                    Hang tight — the server is starting up from sleep.
                  </Text>
                ) : null}
              </View>

              <View style={[styles.footer, { borderTopColor: lineColor }]}>
                <Text style={[styles.footerText, { color: colors.muted }]}>New here? </Text>
                <Link to="/register">
                  <Text style={[styles.footerLink, { color: accentText(colors, dark) }]}>Create an account</Text>
                </Link>
              </View>
            </Panel>
          </Animated.View>
        </FadeIn>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 16 },
  center: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: 8 },

  card: { padding: 14, gap: 10 },
  group: { gap: 8 },

  sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, rowGap: 2 },
  sectionLabel: { flexShrink: 1, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  sectionHint: { flexShrink: 1, fontSize: 12, marginLeft: 'auto' },

  eyeBtn: { position: 'absolute', right: 4, width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  submitBtn: { marginTop: 2 },
  wakeHint: { fontSize: 12, textAlign: 'center', marginTop: 2 },

  footer: { paddingTop: 10, borderTopWidth: HAIR, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' },
  footerText: { fontSize: 13 },
  footerLink: { fontSize: 13, fontWeight: '700' },

  errBox: { borderRadius: 14, padding: 10, gap: 4 },
  detailsToggle: { fontSize: 13, fontWeight: '700' },
  errBoxLine: { fontSize: 12, lineHeight: 17, fontFamily: 'monospace' },

  confirmText: { fontSize: 12, fontWeight: '800' },
  oneTapList: { gap: 6 },
  savedCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, overflow: 'hidden' },
  savedMainBtn: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 6, minHeight: 48 },
  savedAvatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  savedAvatarText: { fontSize: 12.5, fontWeight: '800' },
  savedMeta: { flex: 1, minWidth: 0 },
  savedName: { fontSize: 14, fontWeight: '700' },
  savedSub: { fontSize: 12, marginTop: 1 },
  savedDeleteBtn: { minWidth: 46, paddingHorizontal: 6, alignSelf: 'stretch', borderLeftWidth: HAIR, alignItems: 'center', justifyContent: 'center' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerLine: { flex: 1, height: HAIR },
  dividerText: { fontSize: 12, fontWeight: '500' },
});

export default Login;