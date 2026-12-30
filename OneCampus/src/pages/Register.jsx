import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowLeft, ArrowRight, AtSign, Building2, Check, ChevronDown, Eye, EyeOff,
  GraduationCap, Hash, KeyRound, Lock, Mail, Phone, User,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, Navigate, useNavigate } from '@/lib/router';
import { Alert } from '@/components/Ui';
import { AuthHero, AuthInput, AuthServerStatus, AuthTabs, FadeIn, useShake, useSubmitElapsed } from '@/components/AuthKit';
import SearchSelect from '@/components/SearchSelect';
import { useBackendWarmup } from '@/api/warmup';
import { collegesApi, errMsg } from '@/api/endpoints';
import { useThemeTokens } from '@/styles/darkTheme';
import { useScroll } from '@/ScrollToTop';
import {
  BRANCHES,
  BRANCH_LABELS,
  GENERAL_PROGRAM_OPTIONS,
  GENERAL_SECTION_OPTIONS,
  POPULAR_COLLEGES,
  SECTIONS,
  SECTION_HINT,
} from '@/lib/academic';

/* ---------- Glass theme (same as Login) ---------- */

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

/* The one primary action: white in dark, accent in light. */
const PrimaryBtn = ({ label, icon: Icon, onPress, loading, style }) => {
  const { colors, dark } = useThemeTokens();
  const text = dark ? '#111113' : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(loading), busy: Boolean(loading) }}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: dark ? '#F4F4F5' : colors.accent, opacity: pressed ? 0.85 : 1 },
        loading && { opacity: 0.55 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={text} /> : null}
      <Text numberOfLines={1} style={[styles.btnText, { color: text }]}>{label}</Text>
      {Icon && !loading ? <Icon size={15} color={text} /> : null}
    </Pressable>
  );
};

const SectionLabel = ({ children }) => {
  const { colors } = useThemeTokens();
  return <Text style={[styles.sectionLabel, { color: colors.muted }]}>{children}</Text>;
};

/* Same pill as the server presets on Login. */
const Chip = ({ label, selected, onPress, style }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        style,
        selected
          ? dark ? tinted(colors.accent, true) : { backgroundColor: colors.accent }
          : well(colors, dark, pressed),
      ]}
    >
      <Text style={[styles.chipText, { color: selected ? (dark ? colors.ink : '#FFFFFF') : colors.body }]}>
        {label}
      </Text>
    </Pressable>
  );
};

/* Same layout as a saved-account row on Login. */
const InfoRow = ({ avatar, title, sub, onPress, selected }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={onPress ? { selected } : undefined}
      style={({ pressed }) => [styles.row, well(colors, dark, pressed)]}
    >
      <View style={[styles.avatar, tinted(colors.accent, dark)]}>
        <Text style={[styles.avatarText, { color: dark ? colors.ink : colors.accent }]}>{avatar}</Text>
      </View>
      <View style={styles.rowMeta}>
        <Text style={[styles.rowTitle, { color: colors.ink }]} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={[styles.rowSub, { color: colors.muted }]} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {selected ? <Check size={18} color={accentText(colors, dark)} /> : null}
    </Pressable>
  );
};

const Req = ({ ok, label }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={styles.reqRow}>
      <View style={[styles.reqDot, ok ? { backgroundColor: colors.okSolid } : well(colors, dark)]}>
        {ok ? <Check size={10} color="#FFFFFF" /> : null}
      </View>
      <Text style={[styles.hintText, { color: ok ? colors.ink : colors.muted }]}>{label}</Text>
    </View>
  );
};

/* ---------- data + helpers ---------- */

const strengthOf = (pw) => {
  if (!pw) return { level: 0, label: '' };
  if (pw.length < 8) return { level: 1, label: 'Too short' };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (pw.length >= 12 && kinds >= 3) return { level: 4, label: 'Strong' };
  if (pw.length >= 10 || kinds >= 3) return { level: 3, label: 'Good' };
  return { level: 2, label: 'Okay' };
};

const COLLEGES = ['BIT Mesra, Ranchi'];

const STEPS = [
  { label: 'About you', title: 'Create account', sub: 'Start with the basics.' },
  { label: 'Your class', title: 'Your class', sub: 'We will find your schedule.' },
  { label: 'Password', title: 'Set a password', sub: 'Almost done.' },
];

const ABOUT = [
  { name: 'fullName', label: 'Full name', placeholder: 'Rahul Verma', icon: User, autoCapitalize: 'words' },
  { name: 'username', label: 'Username', placeholder: 'rahul_23', icon: AtSign },
  { name: 'mobile', label: 'Mobile number', placeholder: '10-digit mobile number', icon: Phone, keyboardType: 'phone-pad' },
  { name: 'email', label: 'Email', placeholder: 'you@example.com', optional: true, icon: Mail, keyboardType: 'email-address' },
];

const ROLL = { name: 'rollNo', label: 'Roll number', placeholder: '2023UGCS001' };
const TEXT_FIELDS = [...ABOUT, ROLL];
const normMobile = (v) => v.replace(/[\s-]/g, '').replace(/^(\+91|91)(?=\d{10}$)/, '');

/* ---------- screen ---------- */

const Register = () => {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const { colors, dark } = useThemeTokens();
  const { scrollToTop } = useScroll();
  const [shakeStyle, shake] = useShake();

  const usernameRef = useRef(null);
  const mobileRef = useRef(null);
  const emailRef = useRef(null);
  const confirmRef = useRef(null);
  const progress = useRef(new Animated.Value(1 / 3)).current;

  const [step, setStep] = useState(0);
  const [campusMode, setCampusMode] = useState('bit_mesra');
  const [extraColleges, setExtraColleges] = useState([]);
  const [branchOpen, setBranchOpen] = useState(false);
  const [form, setForm] = useState(() => ({
    ...Object.fromEntries(TEXT_FIELDS.map((f) => [f.name, ''])),
    college: COLLEGES.length === 1 ? COLLEGES[0] : '',
    branch: '',
    section: 'A',
  }));

  useEffect(() => {
    let alive = true;
    collegesApi
      .list()
      .then((list) => {
        if (alive && Array.isArray(list)) setExtraColleges(list);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const collegeOptions = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const c of [...extraColleges, ...POPULAR_COLLEGES]) {
      const name = String(c || '').trim();
      if (!name) continue;
      const k = name.toLowerCase();
      if (k === 'bit mesra, ranchi' || k === 'bit mesra' || seen.has(k)) continue;
      seen.add(k);
      out.push(name);
    }
    return out;
  }, [extraColleges]);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mobileTouched, setMobileTouched] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitStartedAt, setSubmitStartedAt] = useState(0);
  const warmup = useBackendWarmup({ autoWarm: !user, trackElapsed: true });
  const submitElapsed = useSubmitElapsed(submitStartedAt);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: (step + 1) / 3,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [step, progress]);

  if (user) return <Navigate to="/" replace />;

  const setValue = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const fail = (msg) => {
    setError(msg);
    shake();
    scrollToTop(true);
  };

  const mobile = normMobile(form.mobile);
  const mobileBad = mobileTouched && form.mobile !== '' && !/^\d{10}$/.test(mobile);
  const strength = strengthOf(password);
  const strengthColors = [colors.track, colors.badSolid, colors.warnSolid, colors.okSolid, colors.okSolid];

  // Returns an error message for a step, or '' when it is valid.
  const validate = (i) => {
    if (i === 0) {
      if (!form.fullName.trim()) return 'Enter your full name.';
      if (!form.username.trim()) return 'Choose a username.';
      if (!/^\d{10}$/.test(mobile)) return 'Enter a valid 10-digit mobile number.';
    }
    if (i === 1) {
      if (!form.college.trim()) return campusMode === 'general' ? 'Select or add your college.' : 'Select your college.';
      if (!form.branch.trim()) return campusMode === 'general' ? 'Select your degree / branch.' : 'Select your branch.';
      if (campusMode === 'bit_mesra' && !form.section) return 'Select your section.';
    }
    if (i === 2) {
      if (password.length < 8) return 'Your password must be at least 8 characters.';
      if (password !== confirm) return "The two passwords don't match. Please re-enter them.";
    }
    return '';
  };

  const goTo = (i) => {
    setError('');
    setStep(i);
    scrollToTop(true);
  };

  const next = () => {
    const msg = validate(step);
    if (!msg) return goTo(step + 1);
    if (step === 0) setMobileTouched(true);
    return fail(msg);
  };

  const submit = async () => {
    setError('');
    for (let i = 0; i < 3; i += 1) {
      const msg = validate(i);
      if (msg) {
        setStep(i);
        return fail(msg);
      }
    }

    const payload = {
      password,
      mobile,
      campusMode,
      college: campusMode === 'bit_mesra' ? COLLEGES[0] : form.college.trim(),
      branch: form.branch.trim(),
      section: campusMode === 'general' ? (form.section || 'None').trim() : form.section,
    };
    TEXT_FIELDS.forEach(({ name }) => {
      const v = form[name].trim();
      if (name !== 'mobile' && v) payload[name] = v;
    });

    setLoading(true);
    setSubmitStartedAt(Date.now());
    try {
      await register(payload);
      navigate('/login', { replace: true, state: { registered: true } });
    } catch (err) {
      fail(errMsg(err, "We couldn't create your account. Please check your details and try again."));
    } finally {
      setLoading(false);
      setSubmitStartedAt(0);
    }
  };

  const eye = (
    <Pressable
      onPress={() => setShowPassword((s) => !s)}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={showPassword ? 'Hide passwords' : 'Show passwords'}
      style={({ pressed }) => [styles.eyeBtn, pressed && { backgroundColor: dark ? DARK.press : colors.inset }]}
    >
      {showPassword ? <EyeOff size={18} color={colors.muted} /> : <Eye size={18} color={colors.muted} />}
    </Pressable>
  );

  const aboutRefs = { username: usernameRef, mobile: mobileRef, email: emailRef };
  const aboutNext = { fullName: usernameRef, username: mobileRef, mobile: emailRef };
  const lineColor = dark ? DARK.line : colors.line;

  return (
    <View style={styles.page}>
      <View style={styles.center}>
        <FadeIn>
          <AuthHero eyebrow={`Step ${step + 1} of 3`} title={STEPS[step].title} subtitle={STEPS[step].sub} />
        </FadeIn>

        <FadeIn delay={70}>
          <AuthTabs active="register" />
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
              {error ? <Alert type="error">{error}</Alert> : null}

              <View style={styles.progressWrap}>
                <View style={[styles.progressTrack, { backgroundColor: dark ? DARK.line : colors.track }]}>
                  <Animated.View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: accentText(colors, dark),
                        width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                      },
                    ]}
                  />
                </View>
                <View style={styles.stepLabels}>
                  {STEPS.map((s, i) => (
                    <Text key={s.label} style={[styles.hintText, { color: i === step ? colors.ink : colors.muted, fontWeight: i === step ? '700' : '500' }]}>
                      {s.label}
                    </Text>
                  ))}
                </View>
              </View>

              <FadeIn key={step} style={styles.group}>
                {step === 0
                  ? ABOUT.map((f) => (
                      <AuthInput
                        key={f.name}
                        ref={aboutRefs[f.name]}
                        label={f.label}
                        optional={f.optional}
                        icon={f.icon}
                        placeholder={f.placeholder}
                        value={form[f.name]}
                        onChangeText={setValue(f.name)}
                        onBlur={f.name === 'mobile' ? () => setMobileTouched(true) : undefined}
                        autoCapitalize={f.autoCapitalize || 'none'}
                        autoCorrect={false}
                        keyboardType={f.keyboardType || 'default'}
                        returnKeyType={f.name === 'email' ? 'done' : 'next'}
                        blurOnSubmit={f.name === 'email'}
                        onSubmitEditing={f.name === 'email' ? next : () => aboutNext[f.name]?.current?.focus()}
                        error={f.name === 'mobile' && mobileBad ? 'Enter a 10-digit mobile number, for example 9876543210.' : undefined}
                      />
                    ))
                  : null}

                {step === 1 ? (
                  <>
                    <SectionLabel>Campus</SectionLabel>
                    <View style={styles.chipWrap}>
                      <Chip
                        label="BIT Mesra, Ranchi"
                        style={styles.chipFlex}
                        selected={campusMode === 'bit_mesra'}
                        onPress={() => {
                          setCampusMode('bit_mesra');
                          setForm((f) => ({
                            ...f,
                            college: COLLEGES[0],
                            branch: BRANCHES.includes(f.branch) ? f.branch : '',
                            section: SECTIONS.includes(f.section) ? f.section : 'A',
                          }));
                        }}
                      />
                      <Chip
                        label="Other College"
                        style={styles.chipFlex}
                        selected={campusMode === 'general'}
                        onPress={() => {
                          setCampusMode('general');
                          setBranchOpen(false);
                          setForm((f) => ({
                            ...f,
                            college: f.college === COLLEGES[0] ? '' : f.college,
                            section: f.section || 'None',
                          }));
                        }}
                      />
                    </View>

                    {campusMode === 'general' ? (
                      <>
                        <SearchSelect
                          label="College / University"
                          required
                          value={form.college}
                          onChange={setValue('college')}
                          options={collegeOptions}
                          placeholder="Search your college or add a new one…"
                          searchPlaceholder="Type college name…"
                          allowCustom
                          customPrompt="Add college"
                        />
                        <SearchSelect
                          label="Degree / Program / Branch"
                          required
                          value={form.branch}
                          onChange={setValue('branch')}
                          options={GENERAL_PROGRAM_OPTIONS}
                          placeholder="Select degree or branch…"
                          searchPlaceholder="Search e.g. B.Tech CSE, BDS, MBBS, BBA…"
                        />
                        <SearchSelect
                          label="Section / Batch (optional)"
                          value={form.section || 'None'}
                          onChange={setValue('section')}
                          options={GENERAL_SECTION_OPTIONS}
                          placeholder="No Section / Single Batch"
                          searchPlaceholder="Search section, batch, group…"
                        />
                      </>
                    ) : (
                      <>
                        <SectionLabel>College</SectionLabel>
                        {COLLEGES.map((c) => (
                          <InfoRow key={c} avatar={c[0]} title={c} selected={form.college === c} onPress={() => setValue('college')(c)} />
                        ))}

                        <SectionLabel>Branch</SectionLabel>
                        <Pressable
                          onPress={() => setBranchOpen((o) => !o)}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: branchOpen }}
                          style={({ pressed }) => [
                            styles.row,
                            dark
                              ? flat({ pressed })
                              : { backgroundColor: pressed ? colors.lineSoft : colors.inset, borderWidth: 1, borderColor: colors.line },
                          ]}
                        >
                          <View style={[styles.branchBadge, { backgroundColor: form.branch ? colors.accent : colors.surface }]}>
                            {form.branch ? (
                              <Text style={[styles.branchBadgeText, { color: dark && form.branch ? '#09090B' : '#FFFFFF' }]}>{form.branch}</Text>
                            ) : (
                              <GraduationCap size={15} color={colors.muted} strokeWidth={2} />
                            )}
                          </View>
                          <View style={styles.rowMeta}>
                            <Text style={[styles.rowTitle, { color: form.branch ? colors.ink : colors.muted }]} numberOfLines={1}>
                              {form.branch ? (BRANCH_LABELS[form.branch] || form.branch) : 'Select your branch'}
                            </Text>
                          </View>
                          <ChevronDown
                            size={16}
                            color={colors.muted}
                            strokeWidth={2.1}
                            style={{ transform: [{ rotate: branchOpen ? '180deg' : '0deg' }] }}
                          />
                        </Pressable>

                        {branchOpen ? (
                          <View
                            style={[
                              styles.branchMenu,
                              {
                                backgroundColor: dark ? DARK.fill : colors.inset,
                                borderColor: dark ? DARK.line : colors.line,
                              },
                            ]}
                          >
                            {BRANCHES.map((b) => {
                              const selected = form.branch === b;
                              return (
                                <Pressable
                                  key={b}
                                  onPress={() => {
                                    setValue('branch')(b);
                                    setBranchOpen(false);
                                  }}
                                  style={({ pressed }) => [
                                    styles.branchOption,
                                    selected && { backgroundColor: colors.accent },
                                    !selected && pressed && { backgroundColor: dark ? DARK.press : colors.lineSoft },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.branchOptionTitle,
                                      { color: selected ? (dark ? '#09090B' : '#FFFFFF') : colors.ink },
                                    ]}
                                    numberOfLines={1}
                                  >
                                    {BRANCH_LABELS[b] || b}
                                  </Text>
                                  <View style={styles.branchOptionRight}>
                                    <View
                                      style={[
                                        styles.branchCodePill,
                                        {
                                          backgroundColor: selected
                                            ? (dark ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.22)')
                                            : (dark ? 'rgba(255,255,255,0.08)' : colors.surface),
                                        },
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.branchCodeText,
                                          { color: selected ? (dark ? '#09090B' : '#FFFFFF') : colors.muted },
                                        ]}
                                      >
                                        {b}
                                      </Text>
                                    </View>
                                    {selected ? <Check size={14} color={dark ? '#09090B' : '#FFFFFF'} strokeWidth={2.5} /> : null}
                                  </View>
                                </Pressable>
                              );
                            })}
                          </View>
                        ) : null}

                        <SectionLabel>Section</SectionLabel>
                        <View style={styles.chipWrap}>
                          {SECTIONS.map((o) => (
                            <Chip key={o} label={o} style={styles.chipFlex} selected={form.section === o} onPress={() => setValue('section')(o)} />
                          ))}
                        </View>
                        <Text style={[styles.hintText, { color: colors.muted }]}>{SECTION_HINT}</Text>
                      </>
                    )}

                    <AuthInput
                      label={ROLL.label}
                      optional
                      icon={Hash}
                      placeholder={campusMode === 'general' ? 'Optional' : ROLL.placeholder}
                      value={form.rollNo}
                      onChangeText={setValue('rollNo')}
                      autoCapitalize="characters"
                      autoCorrect={false}
                    />
                  </>
                ) : null}

                {step === 2 ? (
                  <>
                    <InfoRow
                      avatar={(form.fullName.trim()[0] || '?').toUpperCase()}
                      title={form.fullName.trim() || 'Your name'}
                      sub={`${form.branch}, Section ${form.section}, ${form.college}`}
                    />

                    <AuthInput
                      label="Password"
                      icon={Lock}
                      placeholder="At least 8 characters"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="next"
                      blurOnSubmit={false}
                      onSubmitEditing={() => confirmRef.current?.focus()}
                      trailing={eye}
                    />
                    {password ? (
                      <View style={styles.progressWrap}>
                        <View style={styles.strengthBars}>
                          {[1, 2, 3, 4].map((n) => (
                            <View
                              key={n}
                              style={[styles.strengthBar, { backgroundColor: n <= strength.level ? strengthColors[strength.level] : lineColor }]}
                            />
                          ))}
                        </View>
                        <Text style={[styles.hintText, { color: colors.muted }]}>Password strength: {strength.label}</Text>
                      </View>
                    ) : null}

                    <AuthInput
                      ref={confirmRef}
                      label="Confirm password"
                      icon={KeyRound}
                      placeholder="Type it again"
                      value={confirm}
                      onChangeText={setConfirm}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="go"
                      onSubmitEditing={submit}
                      trailing={eye}
                      error={confirm !== '' && password !== confirm ? "These passwords don't match yet." : undefined}
                    />

                    <View style={styles.reqs}>
                      <Req ok={password.length >= 8} label="At least 8 characters" />
                      <Req ok={confirm !== '' && password === confirm} label="Both passwords match" />
                    </View>
                  </>
                ) : null}
              </FadeIn>

              <View style={styles.actions}>
                {step > 0 ? (
                  <Pressable
                    onPress={() => goTo(step - 1)}
                    disabled={loading}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.btn, well(colors, dark, pressed), loading && { opacity: 0.5 }]}
                  >
                    <ArrowLeft size={15} color={colors.body} />
                    <Text style={[styles.btnText, { color: colors.body }]}>Back</Text>
                  </Pressable>
                ) : null}
                <PrimaryBtn
                  label={
                    step < 2
                      ? 'Continue'
                      : loading
                        ? submitElapsed >= 8
                          ? warmup.isWarm
                            ? `Creating account (${submitElapsed}s)...`
                            : `Waking server (${submitElapsed}s)...`
                          : submitElapsed >= 2 && !warmup.isWarm
                            ? 'Waking up server...'
                            : 'Creating account...'
                        : 'Create account'
                  }
                  icon={ArrowRight}
                  onPress={step < 2 ? next : submit}
                  loading={loading}
                  style={styles.primaryBtn}
                />
              </View>
              {step === 2 && loading && submitElapsed >= 3 && !warmup.isWarm ? (
                <Text style={[styles.wakeHint, { color: colors.muted }]}>
                  Hang tight — the server is starting up from sleep.
                </Text>
              ) : null}

              <View style={[styles.footer, { borderTopColor: lineColor }]}>
                <Text style={[styles.footerText, { color: colors.muted }]}>Already registered? </Text>
                <Link to="/login">
                  <Text style={[styles.footerLink, { color: accentText(colors, dark) }]}>Log in</Text>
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

  btn: { minHeight: 42, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  btnText: { flexShrink: 1, fontSize: 14, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8 },
  primaryBtn: { flex: 1 },
  wakeHint: { fontSize: 12, textAlign: 'center', marginTop: 2 },

  progressWrap: { gap: 4 },
  progressTrack: { height: 3, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: 3, borderRadius: 999 },
  stepLabels: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  hintText: { fontSize: 12 },

  sectionLabel: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 34, minWidth: 48, paddingHorizontal: 12, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  chipFlex: { flexGrow: 1, minWidth: 48 },
  chipText: { fontSize: 12.5, fontWeight: '700' },

  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16 },
  branchBadge: { minWidth: 42, height: 28, paddingHorizontal: 8, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  branchBadgeText: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.3 },
  branchMenu: { borderWidth: 1, borderRadius: 16, padding: 6, gap: 4 },
  branchOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 40, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 11 },
  branchOptionTitle: { flex: 1, fontSize: 13.5, fontWeight: '600' },
  branchOptionRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  branchCodePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  branchCodeText: { fontSize: 11, fontWeight: '800' },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 12.5, fontWeight: '800' },
  rowMeta: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 14, fontWeight: '700' },
  rowSub: { fontSize: 12, marginTop: 1 },

  eyeBtn: { position: 'absolute', right: 4, width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  strengthBars: { flexDirection: 'row', gap: 6 },
  strengthBar: { flex: 1, height: 3, borderRadius: 999 },
  reqs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reqDot: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },

  footer: { paddingTop: 10, borderTopWidth: HAIR, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' },
  footerText: { fontSize: 13 },
  footerLink: { fontSize: 13, fontWeight: '700' },
});

export default Register;