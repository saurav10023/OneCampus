import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Building2,
  Check,
  Eye,
  EyeOff,
  Hash,
  KeyRound,
  Lock,
  Mail,
  Phone,
  User,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, Navigate, useNavigate } from '@/lib/router';
import { Alert, Button, Card } from '@/components/Ui';
import { AuthHero, AuthInput, AuthTabs, FadeIn, useShake } from '@/components/AuthKit';
import { errMsg } from '@/api/endpoints';
import { useThemeTokens } from '@/styles/darkTheme';
import { useScroll } from '@/ScrollToTop';

const COLLEGES = ['BIT Mesra, Ranchi'];
const BRANCHES = ['CSE', 'IT', 'ECE', 'EEE', 'ME', 'CE'];
const SECTIONS = ['A', 'B', 'C', 'D'];

const STEPS = [
  { label: 'About you', title: 'Let us start with you', sub: 'Just the basics. You can log in with your username or mobile number.' },
  { label: 'Your class', title: 'Find your class', sub: 'Pick your branch and section and we will find your schedule.' },
  { label: 'Password', title: 'Secure your account', sub: 'Almost done. Choose a password you will remember.' },
];

const strengthOf = (pw) => {
  if (!pw) return { level: 0, label: '' };
  if (pw.length < 8) return { level: 1, label: 'Too short' };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (pw.length >= 12 && kinds >= 3) return { level: 4, label: 'Strong' };
  if (pw.length >= 10 || kinds >= 3) return { level: 3, label: 'Good' };
  return { level: 2, label: 'Okay' };
};

const ABOUT = [
  { name: 'fullName', label: 'Full name', placeholder: 'Saurav Kumar', icon: User, autoCapitalize: 'words' },
  { name: 'username', label: 'Username', placeholder: 'saurav_23', icon: AtSign, autoCapitalize: 'none', hint: 'You can log in with this or your mobile number.' },
  { name: 'mobile', label: 'Mobile number', placeholder: '9876543210', icon: Phone, keyboardType: 'phone-pad', hint: '10 digits. A +91 prefix is fine.' },
  { name: 'email', label: 'Email', placeholder: 'you@example.com', optional: true, icon: Mail, keyboardType: 'email-address', autoCapitalize: 'none' },
];

const ROLL = { name: 'rollNo', label: 'Roll number', placeholder: '2023UGCS001', optional: true, icon: Hash, autoCapitalize: 'characters' };
const TEXT_FIELDS = [...ABOUT, ROLL];
const normMobile = (v) => v.replace(/[\s-]/g, '').replace(/^(\+91|91)(?=\d{10}$)/, '');

const Chip = ({ label, selected, onPress, colors, flex }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityState={{ selected }}
    accessibilityLabel={label}
    style={({ pressed }) => [
      styles.chip,
      flex && { flex: 1, minWidth: 0 },
      selected
        ? { backgroundColor: colors.accent, borderColor: colors.accent }
        : { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
    ]}
  >
    {selected ? <Check size={14} color="#FFFFFF" /> : null}
    <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : colors.body }]}>{label}</Text>
  </Pressable>
);

const Req = ({ ok, label, colors }) => (
  <View style={styles.reqRow}>
    <View
      style={[
        styles.reqDot,
        ok
          ? { backgroundColor: colors.okSolid }
          : { backgroundColor: colors.inset, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth },
      ]}
    >
      {ok ? <Check size={11} color="#FFFFFF" /> : null}
    </View>
    <Text style={[styles.reqText, { color: ok ? colors.ink : colors.muted }]}>{label}</Text>
  </View>
);

const Register = () => {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const { scrollToTop } = useScroll();
  const [shakeStyle, shake] = useShake();

  const usernameRef = useRef(null);
  const mobileRef = useRef(null);
  const emailRef = useRef(null);
  const confirmRef = useRef(null);
  const progress = useRef(new Animated.Value(1 / 3)).current;

  const [step, setStep] = useState(0);
  const [form, setForm] = useState(() => ({
    ...Object.fromEntries(TEXT_FIELDS.map((f) => [f.name, ''])),
    college: COLLEGES.length === 1 ? COLLEGES[0] : '',
    branch: '',
    section: '',
  }));
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mobileTouched, setMobileTouched] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: (step + 1) / 3,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [step, progress]);

  if (user) return <Navigate to="/dashboard" replace />;

  const setValue = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const fail = (msg) => {
    setError(msg);
    shake();
    scrollToTop(true);
    return false;
  };

  const mobile = normMobile(form.mobile);
  const mobileBad = mobileTouched && form.mobile !== '' && !/^\d{10}$/.test(mobile);
  const strength = strengthOf(password);
  const mismatch = confirm !== '' && password !== confirm;
  const classPicked = Boolean(form.college && form.branch && form.section);
  const lengthOk = password.length >= 8;
  const matchOk = confirm !== '' && password === confirm;

  const strengthColors = [colors.track, colors.badSolid, colors.warnSolid, colors.okSolid, colors.okSolid];

  // Returns an error message for a step, or '' when it is valid.
  const validate = (i) => {
    if (i === 0) {
      if (!form.fullName.trim()) return 'Enter your full name.';
      if (!form.username.trim()) return 'Choose a username.';
      if (!/^\d{10}$/.test(mobile)) return 'Enter a valid 10-digit mobile number.';
    }
    if (i === 1) {
      if (!form.college) return 'Select your college.';
      if (!form.branch) return 'Select your branch.';
      if (!form.section) return 'Select your section.';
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
    if (msg) {
      if (step === 0) setMobileTouched(true);
      return fail(msg);
    }
    goTo(step + 1);
    return true;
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
      college: form.college,
      branch: form.branch,
      section: form.section,
    };
    TEXT_FIELDS.forEach(({ name }) => {
      const v = form[name].trim();
      if (name !== 'mobile' && v) payload[name] = v;
    });

    setLoading(true);
    try {
      await register(payload);
      navigate('/login', { replace: true, state: { registered: true } });
    } catch (err) {
      fail(errMsg(err, "We couldn't create your account. Please check your details and try again."));
    } finally {
      setLoading(false);
    }
  };

  const eye = (
    <Pressable
      onPress={() => setShowPassword((s) => !s)}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={showPassword ? 'Hide passwords' : 'Show passwords'}
      style={({ pressed }) => [styles.eyeBtn, pressed && { backgroundColor: colors.inset }]}
    >
      {showPassword ? <EyeOff size={18} color={colors.muted} /> : <Eye size={18} color={colors.muted} />}
    </Pressable>
  );

  const aboutRefs = { username: usernameRef, mobile: mobileRef, email: emailRef };
  const aboutNext = { fullName: usernameRef, username: mobileRef, mobile: emailRef };
  const initial = (form.fullName.trim()[0] || '?').toUpperCase();

  return (
    <View style={styles.page}>
      <View style={styles.center}>
        <FadeIn>
          <AuthHero eyebrow={`Step ${step + 1} of 3`} title={STEPS[step].title} subtitle={STEPS[step].sub}>
            <View style={styles.progressWrap}>
              <View style={[styles.progressTrack, { backgroundColor: colors.brandRing }]}>
                <Animated.View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: colors.accent,
                      width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                    },
                  ]}
                />
              </View>
              <View style={styles.stepLabels}>
                {STEPS.map((s, i) => (
                  <Text
                    key={s.label}
                    style={[
                      styles.stepLabel,
                      {
                        color: i === step ? colors.brandFg : colors.muted,
                        fontWeight: i === step ? '700' : '600',
                      },
                    ]}
                  >
                    {s.label}
                  </Text>
                ))}
              </View>
            </View>
          </AuthHero>
        </FadeIn>

        <FadeIn delay={70}>
          <AuthTabs active="register" />
        </FadeIn>

        <FadeIn delay={130}>
          <Animated.View style={shakeStyle}>
            <Card style={styles.card}>
              {error ? <Alert type="error">{error}</Alert> : null}

              <FadeIn key={step} style={styles.group}>
                {step === 0 ? (
                  <>
                    {ABOUT.map((f) => (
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
                        onSubmitEditing={
                          f.name === 'email' ? next : () => aboutNext[f.name]?.current?.focus()
                        }
                        hint={f.hint}
                        error={
                          f.name === 'mobile' && mobileBad
                            ? 'Enter a 10-digit mobile number, for example 9876543210.'
                            : undefined
                        }
                      />
                    ))}
                  </>
                ) : null}

                {step === 1 ? (
                  <>
                    <View style={styles.fieldWrap}>
                      <Text style={[styles.label, { color: colors.body }]}>College</Text>
                      {COLLEGES.map((c) => {
                        const on = form.college === c;
                        return (
                          <Pressable
                            key={c}
                            onPress={() => setValue('college')(c)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: on }}
                            style={({ pressed }) => [
                              styles.collegeRow,
                              on
                                ? { backgroundColor: colors.brandBg, borderColor: colors.brandLine }
                                : { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
                            ]}
                          >
                            <View style={[styles.collegeTile, { backgroundColor: on ? colors.accent : colors.inset }]}>
                              <Building2 size={17} color={on ? '#FFFFFF' : colors.body} />
                            </View>
                            <Text
                              style={[styles.collegeText, { color: colors.ink, fontWeight: on ? '700' : '600' }]}
                              numberOfLines={1}
                            >
                              {c}
                            </Text>
                            {on ? <Check size={18} color={colors.accent} /> : null}
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={styles.fieldWrap}>
                      <Text style={[styles.label, { color: colors.body }]}>Branch</Text>
                      <View style={styles.chipWrap}>
                        {BRANCHES.map((b) => (
                          <Chip
                            key={b}
                            label={b}
                            selected={form.branch === b}
                            onPress={() => setValue('branch')(b)}
                            colors={colors}
                          />
                        ))}
                      </View>
                    </View>

                    <View style={styles.fieldWrap}>
                      <Text style={[styles.label, { color: colors.body }]}>Section</Text>
                      <View style={styles.sectionRow}>
                        {SECTIONS.map((o) => (
                          <Chip
                            key={o}
                            label={o}
                            flex
                            selected={form.section === o}
                            onPress={() => setValue('section')(o)}
                            colors={colors}
                          />
                        ))}
                      </View>
                    </View>

                    {classPicked ? (
                      <FadeIn>
                        <View style={[styles.ticket, { backgroundColor: colors.brandBg, borderColor: colors.brandLine }]}>
                          <View style={[styles.ticketStub, { backgroundColor: colors.accent }]}>
                            <Text style={styles.ticketBranch}>{form.branch}</Text>
                            <Text style={styles.ticketSection}>Section {form.section}</Text>
                          </View>
                          <Text style={[styles.ticketText, { color: colors.body }]}>
                            We will look for this schedule at{' '}
                            <Text style={{ fontWeight: '700', color: colors.ink }}>{form.college}</Text>.
                          </Text>
                        </View>
                      </FadeIn>
                    ) : null}

                    <AuthInput
                      label={ROLL.label}
                      optional={ROLL.optional}
                      icon={ROLL.icon}
                      placeholder={ROLL.placeholder}
                      value={form.rollNo}
                      onChangeText={setValue('rollNo')}
                      autoCapitalize="characters"
                      autoCorrect={false}
                    />
                  </>
                ) : null}

                {step === 2 ? (
                  <>
                    <View style={[styles.recap, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                      <View style={[styles.recapAvatar, { backgroundColor: colors.brandBg, borderColor: colors.brandRing }]}>
                        <Text style={[styles.recapInitial, { color: colors.brandFg }]}>{initial}</Text>
                      </View>
                      <View style={styles.recapMeta}>
                        <Text style={[styles.recapName, { color: colors.ink }]} numberOfLines={1}>
                          {form.fullName.trim() || 'Your name'}
                        </Text>
                        <Text style={[styles.recapSub, { color: colors.muted }]} numberOfLines={1}>
                          {form.branch} · Section {form.section} · {form.college}
                        </Text>
                      </View>
                    </View>

                    <View>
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
                        <View style={styles.strengthWrap}>
                          <View style={styles.strengthBars}>
                            {[1, 2, 3, 4].map((n) => (
                              <View
                                key={n}
                                style={[
                                  styles.strengthBar,
                                  { backgroundColor: n <= strength.level ? strengthColors[strength.level] : colors.track },
                                ]}
                              />
                            ))}
                          </View>
                          <Text style={[styles.hintText, { color: colors.muted }]}>
                            Password strength: {strength.label}
                          </Text>
                        </View>
                      ) : null}
                    </View>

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
                      error={mismatch ? "These passwords don't match yet." : undefined}
                    />

                    <View style={styles.reqs}>
                      <Req ok={lengthOk} label="At least 8 characters" colors={colors} />
                      <Req ok={matchOk} label="Both passwords match" colors={colors} />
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
                    accessibilityLabel="Go back to the previous step"
                    style={({ pressed }) => [
                      styles.backBtn,
                      { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
                    ]}
                  >
                    <ArrowLeft size={16} color={colors.ink} />
                    <Text style={[styles.backText, { color: colors.ink }]}>Back</Text>
                  </Pressable>
                ) : null}

                <Button
                  onPress={step < 2 ? next : submit}
                  loading={loading}
                  disabled={loading}
                  style={[styles.primaryBtn, step > 0 && { flex: 1 }]}
                >
                  <Text style={styles.submitText}>
                    {step < 2 ? 'Continue' : loading ? 'Creating your account...' : 'Create account'}
                  </Text>
                  {!loading ? <ArrowRight size={16} color="#FFFFFF" /> : null}
                </Button>
              </View>

              <View style={[styles.footer, { borderTopColor: colors.lineSoft }]}>
                <Text style={[styles.footerText, { color: colors.muted }]}>Already registered? </Text>
                <Link to="/login">
                  <Text style={[styles.footerLink, { color: colors.accent }]}>Log in</Text>
                </Link>
              </View>
            </Card>
          </Animated.View>
        </FadeIn>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 28 },
  center: { width: '100%', maxWidth: 540, alignSelf: 'center', gap: 16 },

  progressWrap: { marginTop: 18, gap: 8 },
  progressTrack: { height: 6, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 999 },
  stepLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  stepLabel: { fontSize: 12 },

  card: { padding: 18, borderRadius: 20, gap: 18 },
  group: { gap: 14 },

  fieldWrap: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  hintText: { fontSize: 12, marginTop: 2 },
  eyeBtn: {
    position: 'absolute',
    right: 4,
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  collegeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  collegeTile: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  collegeText: { flex: 1, fontSize: 15 },

  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sectionRow: { flexDirection: 'row', gap: 8 },
  chip: {
    minHeight: 46,
    minWidth: 64,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  chipText: { fontSize: 14.5, fontWeight: '700' },

  ticket: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ticketStub: {
    minWidth: 78,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  ticketBranch: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  ticketSection: { color: '#FFFFFF', fontSize: 11, fontWeight: '700', marginTop: 1 },
  ticketText: { flex: 1, fontSize: 13, lineHeight: 18 },

  recap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  recapAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recapInitial: { fontSize: 17, fontWeight: '800' },
  recapMeta: { flex: 1, minWidth: 0 },
  recapName: { fontSize: 15, fontWeight: '700' },
  recapSub: { fontSize: 12, marginTop: 2 },

  strengthWrap: { marginTop: 8, gap: 4 },
  strengthBars: { flexDirection: 'row', gap: 6 },
  strengthBar: { flex: 1, height: 5, borderRadius: 999 },

  reqs: { gap: 8 },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reqDot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  reqText: { fontSize: 13, fontWeight: '500' },

  actions: { flexDirection: 'row', gap: 10 },
  backBtn: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  backText: { fontSize: 14.5, fontWeight: '600' },
  primaryBtn: { height: 48, borderRadius: 14, flex: 1 },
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
});

export default Register;