import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  ArrowRight,
  CalendarCheck,
  Check,
  Eye,
  EyeOff,
  Lock,
  Server,
  Sparkles,
  Trash2,
  User,
  Zap,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, Navigate, useLocation } from '@/lib/router';
import { Alert, Button, Card, Checkbox } from '@/components/Ui';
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

const POINTS = [
  "See today's classes and mark them in one tap",
  'Know exactly where you stand against your target',
  'Get schedule changes from your CR automatically',
];

const InputRow = ({ label, icon: Icon, trailing, colors, ...props }) => (
  <View style={styles.fieldWrap}>
    <Text style={[styles.label, { color: colors.body }]}>{label}</Text>
    <View
      style={[
        styles.inputBox,
        { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
      <Icon size={18} color={colors.faint} style={styles.leftIcon} />
      <TextInput
        placeholderTextColor={colors.faint}
        style={[
          styles.input,
          { color: colors.ink },
          trailing ? styles.inputWithTrailing : null,
        ]}
        {...props}
      />
      {trailing}
    </View>
  </View>
);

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
        <View
          style={[
            styles.eyebrow,
            { backgroundColor: colors.brandBg, borderColor: colors.brandLine },
          ]}
        >
          <Sparkles size={14} color={colors.brandFg} />
          <Text style={[styles.eyebrowText, { color: colors.brandFg }]}>Your campus, in one place</Text>
        </View>

        <Card style={styles.card}>
          <View style={[styles.brandBadge, { backgroundColor: colors.brandBg }]}>
            <CalendarCheck size={22} color={colors.accent} />
          </View>
          <Text style={[styles.title, { color: colors.ink }]}>Welcome back</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            Log in to see today's classes and your attendance.
          </Text>

          <View style={styles.form}>
            {notice ? <Alert type="success">{notice}</Alert> : null}
            {error ? <Alert type="error">{error}</Alert> : null}
            {errorDetail ? (
              <View
                style={[
                  styles.errBox,
                  { backgroundColor: colors.inset, borderColor: colors.badLine },
                ]}
              >
                <Text style={[styles.errBoxHeading, { color: colors.badFg }]}>
                  Exact error details
                </Text>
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

            <TouchableOpacity
              onPress={() => setShowServerConfig((v) => !v)}
              activeOpacity={0.75}
              style={[
                styles.serverToggle,
                { backgroundColor: colors.inset, borderColor: colors.line },
              ]}
            >
              <Server size={14} color={colors.muted} />
              <Text style={[styles.serverToggleText, { color: colors.muted }]} numberOfLines={1}>
                Server: {serverUrl}
              </Text>
              <Text style={[styles.serverToggleAction, { color: colors.accent }]}>
                {showServerConfig ? 'Hide' : 'Change'}
              </Text>
            </TouchableOpacity>

            {showServerConfig ? (
              <View
                style={[
                  styles.serverBox,
                  { backgroundColor: colors.inset, borderColor: colors.line },
                ]}
              >
                <Text style={[styles.serverHint, { color: colors.muted }]}>
                  On a physical phone, 10.0.2.2 does not reach your PC. Choose Live Server, or run
                  adb reverse tcp:8888 tcp:8888 and use USB / ADB, or enter your PC Wi-Fi IP.
                </Text>
                <View style={styles.presetWrap}>
                  {API_URL_PRESETS.map((p) => {
                    const active = serverUrl === p.url;
                    return (
                      <TouchableOpacity
                        key={p.key}
                        onPress={() => applyServerUrl(p.url)}
                        activeOpacity={0.75}
                        style={[
                          styles.presetChip,
                          {
                            backgroundColor: active ? colors.accent : colors.surface,
                            borderColor: active ? colors.accent : colors.line,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            { color: active ? '#FFFFFF' : colors.body },
                          ]}
                        >
                          {p.label}
                        </Text>
                      </TouchableOpacity>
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
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.line,
                        color: colors.ink,
                      },
                    ]}
                  />
                  <TouchableOpacity
                    onPress={() => applyServerUrl(customUrl)}
                    activeOpacity={0.75}
                    style={[styles.applyBtn, { backgroundColor: colors.accent }]}
                  >
                    <Text style={styles.applyBtnText}>Use</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}

            {savedAccounts.length > 0 ? (
              <View style={styles.oneTapSection}>
                <View style={styles.oneTapHeader}>
                  <View style={styles.oneTapTitleRow}>
                    <Zap size={14} color={colors.accent} />
                    <Text style={[styles.oneTapTitle, { color: colors.ink }]}>One-tap login</Text>
                  </View>
                  <Text style={[styles.oneTapCaption, { color: colors.muted }]}>
                    Saved on this device
                  </Text>
                </View>

                <View style={styles.oneTapList}>
                  {savedAccounts.map((acc) => {
                    const isSigning = oneTapId === acc.identifier;
                    const primary = acc.fullName || acc.username || acc.identifier;
                    const secondary = acc.username ? `@${acc.username}` : acc.identifier;
                    return (
                      <View
                        key={acc.identifier}
                        style={[
                          styles.savedCard,
                          { backgroundColor: colors.inset, borderColor: colors.line },
                        ]}
                      >
                        <TouchableOpacity
                          onPress={() => handleOneTap(acc)}
                          disabled={busy}
                          activeOpacity={0.75}
                          accessibilityRole="button"
                          accessibilityLabel={`One-tap log in as ${primary}`}
                          style={styles.savedMainBtn}
                        >
                          <View style={[styles.savedAvatar, { backgroundColor: colors.accent }]}>
                            <Text style={styles.savedAvatarText}>{initialsOf(acc)}</Text>
                          </View>
                          <View style={styles.savedMeta}>
                            <Text style={[styles.savedName, { color: colors.ink }]} numberOfLines={1}>
                              {primary}
                            </Text>
                            <Text style={[styles.savedSub, { color: colors.muted }]} numberOfLines={1}>
                              {secondary}
                            </Text>
                          </View>
                          <View style={[styles.savedGoBadge, { backgroundColor: colors.brandBg }]}>
                            {isSigning ? (
                              <ActivityIndicator size="small" color={colors.accent} />
                            ) : (
                              <>
                                <Text style={[styles.savedGoText, { color: colors.brandFg }]}>
                                  Log in
                                </Text>
                                <ArrowRight size={13} color={colors.brandFg} />
                              </>
                            )}
                          </View>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleRemoveSaved(acc.identifier)}
                          disabled={busy}
                          activeOpacity={0.75}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove saved account ${primary}`}
                          style={[styles.savedDeleteBtn, { borderLeftColor: colors.line }]}
                        >
                          <Trash2 size={15} color={colors.muted} />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>

                <View style={styles.dividerRow}>
                  <View style={[styles.dividerLine, { backgroundColor: colors.lineSoft }]} />
                  <Text style={[styles.dividerText, { color: colors.muted }]}>
                    or sign in manually
                  </Text>
                  <View style={[styles.dividerLine, { backgroundColor: colors.lineSoft }]} />
                </View>
              </View>
            ) : null}

            <InputRow
              label="Username or mobile number"
              icon={User}
              colors={colors}
              placeholder="yourname or 10-digit mobile"
              value={identifier}
              onChangeText={setIdentifier}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />

            <InputRow
              label="Password"
              icon={Lock}
              colors={colors}
              placeholder="Enter your password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={submit}
              trailing={
                <TouchableOpacity
                  onPress={() => setShowPassword((s) => !s)}
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  style={styles.eyeBtn}
                >
                  {showPassword ? (
                    <EyeOff size={18} color={colors.muted} />
                  ) : (
                    <Eye size={18} color={colors.muted} />
                  )}
                </TouchableOpacity>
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

        <View style={styles.pointsWrap}>
          {POINTS.map((p) => (
            <View key={p} style={styles.pointRow}>
              <View style={[styles.checkCircle, { backgroundColor: colors.okBg }]}>
                <Check size={12} color={colors.okIcon} />
              </View>
              <Text style={[styles.pointText, { color: colors.body }]}>{p}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 24,
  },
  center: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: 16,
  },
  eyebrow: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
  eyebrowText: {
    fontSize: 13,
    fontWeight: '600',
  },
  card: {
    padding: 20,
  },
  brandBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  form: {
    marginTop: 20,
    gap: 14,
  },
  fieldWrap: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
  },
  inputBox: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  leftIcon: {
    marginLeft: 13,
  },
  input: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 10,
    fontSize: 15,
  },
  inputWithTrailing: {
    paddingRight: 44,
  },
  eyeBtn: {
    position: 'absolute',
    right: 6,
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtn: {
    height: 46,
    marginTop: 4,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  footer: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: {
    fontSize: 13.5,
  },
  footerLink: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  pointsWrap: {
    gap: 10,
    paddingHorizontal: 6,
  },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
  },
  errBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  errBoxHeading: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
  },
  errBoxLine: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: 'monospace',
  },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  serverToggleText: {
    flex: 1,
    fontSize: 12,
  },
  serverToggleAction: {
    fontSize: 12,
    fontWeight: '600',
  },
  serverBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  serverHint: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  presetWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  customRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  customInput: {
    flex: 1,
    height: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 12.5,
  },
  applyBtn: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  oneTapSection: {
    gap: 10,
  },
  oneTapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  oneTapTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  oneTapTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  oneTapCaption: {
    fontSize: 11.5,
  },
  oneTapList: {
    gap: 8,
  },
  savedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  savedMainBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  savedAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedAvatarText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  savedMeta: {
    flex: 1,
    minWidth: 0,
  },
  savedName: {
    fontSize: 14,
    fontWeight: '600',
  },
  savedSub: {
    fontSize: 12,
    marginTop: 1,
  },
  savedGoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  savedGoText: {
    fontSize: 12,
    fontWeight: '600',
  },
  savedDeleteBtn: {
    width: 40,
    alignSelf: 'stretch',
    borderLeftWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 12,
    fontWeight: '500',
  },
});

export default Login;
