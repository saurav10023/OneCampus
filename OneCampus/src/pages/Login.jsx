import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  ArrowRight,
  Bell,
  Check,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Server,
  Trash2,
  TrendingUp,
  User,
  Zap,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, Navigate, useLocation } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { Alert, Button, Card, Checkbox } from '@/components/Ui';
import { AuthHero, AuthInput, AuthTabs, FadeIn, useShake } from '@/components/AuthKit';
import {
  API_URL_PRESETS,
  getApiBaseUrl,
  getSavedAccounts,
  hydrateSession,
  removeSavedAccount,
  saveLoginAccount,
  setApiBaseUrl,
} from '@/api/axios';
import { errDetails } from '@/api/endpoints';
import { useThemeTokens } from '@/styles/darkTheme';

// Illustrative only: shows first-time visitors what they get.
const SAMPLE_ATTENDANCE = 82;
const SAMPLE_TARGET = 75;
const SAMPLE_DAY = [
  { time: '09:00', name: 'Data Structures', status: 'Marked present', done: true },
  { time: '10:30', name: 'Engineering Maths', status: 'Up next', done: false },
  { time: '12:00', name: 'Physics Lab', status: 'Later today', done: false },
];

const PILLS = [
  { icon: Clock, label: 'Timetable' },
  { icon: TrendingUp, label: 'Attendance' },
  { icon: Bell, label: 'CR updates' },
];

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
  const { colors } = useThemeTokens();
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
  const [serverUrl, setServerUrl] = useState(() => getApiBaseUrl());
  const [customUrl, setCustomUrl] = useState(() => getApiBaseUrl());
  const [showServerConfig, setShowServerConfig] = useState(false);

  useEffect(() => {
    aliveRef.current = true;
    Promise.all([hydrateSession(), getSavedAccounts()]).then(([, accounts]) => {
      if (!aliveRef.current) return;
      const cur = getApiBaseUrl();
      setServerUrl(cur);
      setCustomUrl(cur);
      setSavedAccounts(accounts);
    });
    return () => {
      aliveRef.current = false;
    };
  }, []);

  usePullToRefresh(async () => {
    const [, accounts] = await Promise.all([hydrateSession(), getSavedAccounts()]);
    if (!aliveRef.current) return;
    const cur = getApiBaseUrl();
    setServerUrl(cur);
    setCustomUrl(cur);
    setSavedAccounts(accounts);
    setError('');
    setErrorDetail(null);
  });

  useEffect(() => {
    if (error) shake();
  }, [error, shake]);

  const from = location.state?.from?.pathname || '/dashboard';
  const notice = location.state?.registered ? 'Your account is ready. Log in to get started.' : '';

  if (user) return <Navigate to={from} replace />;

  const applyServerUrl = async (nextUrl) => {
    const saved = await setApiBaseUrl(nextUrl);
    setServerUrl(saved);
    setCustomUrl(saved);
    setError('');
    setErrorDetail(null);
  };

  const runLogin = async ({ id, pw, shouldSave, fromOneTap }) => {
    setError('');
    setErrorDetail(null);
    if (fromOneTap) setOneTapId(id);
    else setLoading(true);

    try {
      const loggedUser = await login({ identifier: id, password: pw });
      if (shouldSave) {
        await saveLoginAccount({ identifier: id, password: pw, user: loggedUser });
      }
    } catch (err) {
      if (!aliveRef.current) return;
      const details = errDetails(err, "We couldn't log you in. Check your details and try again.");
      setError(details.message);
      setErrorDetail(details);
      if (details.code === 'ERR_NETWORK' || details.status === 'No HTTP response') {
        setShowServerConfig(true);
      }
    } finally {
      if (aliveRef.current) {
        setLoading(false);
        setOneTapId(null);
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
    const next = await removeSavedAccount(accIdentifier);
    if (aliveRef.current) setSavedAccounts(next);
  };

  const busy = loading || Boolean(oneTapId);

  return (
    <View style={styles.page}>
      <View style={styles.center}>
        <FadeIn>
          <AuthHero
            eyebrow={greeting}
            title="Welcome back"
            subtitle="Your classes, attendance and schedule changes, all in one place."
          >
            <View style={styles.pillRow}>
              {PILLS.map(({ icon: Icon, label }) => (
                <View
                  key={label}
                  style={[styles.pill, { backgroundColor: colors.surface, borderColor: colors.brandLine }]}
                >
                  <Icon size={13} color={colors.accent} />
                  <Text style={[styles.pillText, { color: colors.body }]}>{label}</Text>
                </View>
              ))}
            </View>
          </AuthHero>
        </FadeIn>

        <FadeIn delay={70}>
          <AuthTabs active="login" />
        </FadeIn>

        <FadeIn delay={130}>
          <Animated.View style={shakeStyle}>
            <Card style={styles.card}>
              {notice ? <Alert type="success">{notice}</Alert> : null}
              {error ? <Alert type="error">{error}</Alert> : null}
              {errorDetail ? (
                <View style={[styles.errBox, { backgroundColor: colors.inset, borderColor: colors.badLine }]}>
                  <Text style={[styles.errBoxHeading, { color: colors.badFg }]}>Exact error details</Text>
                  <Text selectable style={[styles.errBoxLine, { color: colors.ink }]}>
                    Message: {errorDetail.message}
                  </Text>
                  <Text selectable style={[styles.errBoxLine, { color: colors.body }]}>
                    Code: {errorDetail.code}
                  </Text>
                  <Text selectable style={[styles.errBoxLine, { color: colors.body }]}>
                    Status: {errorDetail.status}
                  </Text>
                  <Text selectable style={[styles.errBoxLine, { color: colors.body }]}>
                    Request: {errorDetail.request}
                  </Text>
                  <Text selectable style={[styles.errBoxLine, { color: colors.muted }]}>
                    Raw: {errorDetail.raw}
                  </Text>
                </View>
              ) : null}

              {savedAccounts.length > 0 ? (
                <View style={styles.group}>
                  <View style={styles.sectionHeader}>
                    <Zap size={13} color={colors.accent} />
                    <Text style={[styles.sectionLabel, { color: colors.muted }]}>One-tap login</Text>
                    <Text style={[styles.sectionHint, { color: colors.muted }]}>Saved on this device</Text>
                  </View>

                  <View style={styles.oneTapList}>
                    {savedAccounts.map((acc) => {
                      const isSigning = oneTapId === acc.identifier;
                      const primary = acc.fullName || acc.username || acc.identifier;
                      const secondary = acc.username ? `@${acc.username}` : acc.identifier;
                      return (
                        <View
                          key={acc.identifier}
                          style={[styles.savedCard, { backgroundColor: colors.inset, borderColor: colors.line }]}
                        >
                          <Pressable
                            onPress={() => handleOneTap(acc)}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel={`One-tap log in as ${primary}`}
                            style={({ pressed }) => [
                              styles.savedMainBtn,
                              pressed && { backgroundColor: colors.line },
                            ]}
                          >
                            <View
                              style={[
                                styles.savedAvatar,
                                { backgroundColor: colors.brandBg, borderColor: colors.brandRing },
                              ]}
                            >
                              <Text style={[styles.savedAvatarText, { color: colors.brandFg }]}>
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
                              <ActivityIndicator size="small" color={colors.accent} />
                            ) : (
                              <ChevronRight size={18} color={colors.faint} />
                            )}
                          </Pressable>
                          <Pressable
                            onPress={() => handleRemoveSaved(acc.identifier)}
                            disabled={busy}
                            hitSlop={6}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove saved account ${primary}`}
                            style={({ pressed }) => [
                              styles.savedDeleteBtn,
                              { borderLeftColor: colors.line },
                              pressed && { backgroundColor: colors.line },
                            ]}
                          >
                            <Trash2 size={16} color={colors.badIcon} />
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>

                  <View style={styles.dividerRow}>
                    <View style={[styles.dividerLine, { backgroundColor: colors.lineSoft }]} />
                    <Text style={[styles.dividerText, { color: colors.muted }]}>or log in manually</Text>
                    <View style={[styles.dividerLine, { backgroundColor: colors.lineSoft }]} />
                  </View>
                </View>
              ) : null}

              <View style={styles.group}>
                <AuthInput
                  label="Username or mobile number"
                  icon={User}
                  placeholder="yourname or 10-digit mobile"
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
                      style={({ pressed }) => [styles.eyeBtn, pressed && { backgroundColor: colors.inset }]}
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
                  label="Save on Android for 1-tap login next time"
                />

                <Button onPress={submit} loading={loading} disabled={busy} style={styles.submitBtn}>
                  <Text style={styles.submitText}>{loading ? 'Logging in...' : 'Log in'}</Text>
                  {!loading ? <ArrowRight size={16} color="#FFFFFF" /> : null}
                </Button>
              </View>

              <View style={[styles.footer, { borderTopColor: colors.lineSoft }]}>
                <Text style={[styles.footerText, { color: colors.muted }]}>New here? </Text>
                <Link to="/register">
                  <Text style={[styles.footerLink, { color: colors.accent }]}>Create an account</Text>
                </Link>
              </View>
            </Card>
          </Animated.View>
        </FadeIn>

        {/* Sample dashboard */}
        <FadeIn delay={190}>
          <View style={styles.group}>
            <Text style={[styles.sectionLabel, { color: colors.muted }]}>What you will see</Text>
            <View style={[styles.sampleCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <View style={styles.statBlock}>
                <View style={styles.statTop}>
                  <Text style={[styles.statBig, { color: colors.ink }]}>{SAMPLE_ATTENDANCE}%</Text>
                  <View style={[styles.statBadge, { backgroundColor: colors.okBg }]}>
                    <Check size={12} color={colors.okIcon} />
                    <Text style={[styles.statBadgeText, { color: colors.okFg }]}>Above target</Text>
                  </View>
                </View>
                <Text style={[styles.statCaption, { color: colors.muted }]}>
                  Overall attendance, target {SAMPLE_TARGET}%
                </Text>
                <View style={[styles.barTrack, { backgroundColor: colors.track }]}>
                  <View style={[styles.barFill, { width: `${SAMPLE_ATTENDANCE}%`, backgroundColor: colors.accent }]} />
                  <View style={[styles.barTick, { left: `${SAMPLE_TARGET}%`, backgroundColor: colors.ink }]} />
                </View>
              </View>

              {SAMPLE_DAY.map((c) => (
                <View
                  key={c.name}
                  style={[
                    styles.sampleRow,
                    { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft },
                  ]}
                >
                  <Text style={[styles.sampleTime, { color: colors.muted }]}>{c.time}</Text>
                  <View style={styles.sampleMeta}>
                    <Text style={[styles.sampleName, { color: colors.ink }]} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text style={[styles.sampleStatus, { color: colors.muted }]} numberOfLines={1}>
                      {c.status}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.sampleDot,
                      c.done
                        ? { backgroundColor: colors.accent }
                        : {
                            backgroundColor: colors.inset,
                            borderColor: colors.line,
                            borderWidth: StyleSheet.hairlineWidth,
                          },
                    ]}
                  >
                    {c.done ? <Check size={13} color="#FFFFFF" /> : null}
                  </View>
                </View>
              ))}
            </View>
          </View>
        </FadeIn>

        {/* Server settings, tucked away */}
        <View style={styles.group}>
          <Pressable
            onPress={() => setShowServerConfig((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showServerConfig }}
            accessibilityLabel="Server settings"
            style={({ pressed }) => [
              styles.serverToggle,
              { backgroundColor: pressed ? colors.line : colors.inset, borderColor: colors.line },
            ]}
          >
            <Server size={14} color={colors.muted} />
            <Text style={[styles.serverToggleText, { color: colors.muted }]} numberOfLines={1}>
              Server: {serverUrl}
            </Text>
            <Text style={[styles.serverToggleAction, { color: colors.accent }]}>
              {showServerConfig ? 'Hide' : 'Change'}
            </Text>
          </Pressable>

          {showServerConfig ? (
            <View style={[styles.serverBox, { backgroundColor: colors.inset, borderColor: colors.line }]}>
              <Text style={[styles.serverHint, { color: colors.muted }]}>
                On a physical phone, 10.0.2.2 does not reach your PC. Choose Live Server, or run adb
                reverse tcp:8888 tcp:8888 and use USB / ADB, or enter your PC Wi-Fi IP.
              </Text>
              <View style={styles.presetWrap}>
                {API_URL_PRESETS.map((p) => {
                  const active = serverUrl === p.url;
                  return (
                    <Pressable
                      key={p.key}
                      onPress={() => applyServerUrl(p.url)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={({ pressed }) => [
                        styles.presetChip,
                        {
                          backgroundColor: active ? colors.accent : pressed ? colors.line : colors.surface,
                          borderColor: active ? colors.accent : colors.line,
                        },
                      ]}
                    >
                      <Text style={[styles.presetChipText, { color: active ? '#FFFFFF' : colors.body }]}>
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.customRow}>
                <TextInput
                  value={customUrl}
                  onChangeText={setCustomUrl}
                  placeholder="http://192.168.1.5:8888"
                  placeholderTextColor={colors.faint}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.customInput,
                    { backgroundColor: colors.surface, borderColor: colors.line, color: colors.ink },
                  ]}
                />
                <Pressable
                  onPress={() => applyServerUrl(customUrl)}
                  accessibilityRole="button"
                  accessibilityLabel="Use this server address"
                  style={({ pressed }) => [
                    styles.applyBtn,
                    { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={styles.applyBtnText}>Use</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 28 },
  center: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: 16 },

  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillText: { fontSize: 12, fontWeight: '600' },

  card: { padding: 18, borderRadius: 20, gap: 16 },
  group: { gap: 12 },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  sectionHint: { fontSize: 12, marginLeft: 'auto' },

  eyeBtn: {
    position: 'absolute',
    right: 4,
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtn: { height: 48, borderRadius: 14, marginTop: 2 },
  submitText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },

  footer: {
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: { fontSize: 13.5 },
  footerLink: { fontSize: 13.5, fontWeight: '700' },

  errBox: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 12, gap: 4 },
  errBoxHeading: { fontSize: 12, fontWeight: '700', marginBottom: 2 },
  errBoxLine: { fontSize: 12, lineHeight: 17, fontFamily: 'monospace' },

  oneTapList: { gap: 8 },
  savedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    overflow: 'hidden',
  },
  savedMainBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 56,
  },
  savedAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedAvatarText: { fontSize: 13, fontWeight: '700' },
  savedMeta: { flex: 1, minWidth: 0 },
  savedName: { fontSize: 15, fontWeight: '600' },
  savedSub: { fontSize: 12, marginTop: 1 },
  savedDeleteBtn: {
    width: 48,
    alignSelf: 'stretch',
    borderLeftWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth },
  dividerText: { fontSize: 12, fontWeight: '500' },

  sampleCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, overflow: 'hidden' },
  statBlock: { padding: 16, gap: 6 },
  statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statBig: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  statBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  statBadgeText: { fontSize: 12, fontWeight: '600' },
  statCaption: { fontSize: 12.5 },
  barTrack: { height: 8, borderRadius: 999, marginTop: 8, overflow: 'visible', justifyContent: 'center' },
  barFill: { height: 8, borderRadius: 999 },
  barTick: { position: 'absolute', width: 2, height: 16, borderRadius: 1, top: -4 },

  sampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  sampleTime: { width: 40, fontSize: 12, fontWeight: '600' },
  sampleMeta: { flex: 1, minWidth: 0 },
  sampleName: { fontSize: 14.5, fontWeight: '600' },
  sampleStatus: { fontSize: 12, marginTop: 1 },
  sampleDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  serverToggleText: { flex: 1, fontSize: 12 },
  serverToggleAction: { fontSize: 12, fontWeight: '700' },
  serverBox: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 12, gap: 10 },
  serverHint: { fontSize: 12, lineHeight: 17 },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    minHeight: 34,
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 12,
  },
  presetChipText: { fontSize: 12.5, fontWeight: '600' },
  customRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  customInput: {
    flex: 1,
    height: 40,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 12.5,
  },
  applyBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});

export default Login;