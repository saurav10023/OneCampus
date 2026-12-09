import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  ArrowRight,
  AtSign,
  BookOpen,
  Building2,
  CalendarCheck,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Hash,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Sparkles,
  User,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, Navigate, useNavigate } from '@/lib/router';
import { Alert, Button, Card, Field } from '@/components/Ui';
import { errMsg } from '@/api/endpoints';
import { useThemeTokens } from '@/styles/darkTheme';
import { useScroll } from '@/ScrollToTop';

const COLLEGES = ['BIT Mesra, Ranchi'];
const BRANCHES = ['CSE', 'IT', 'ECE', 'EEE', 'ME', 'CE'];
const SECTIONS = ['A', 'B', 'C', 'D'];

const strengthOf = (pw) => {
  if (!pw) return { level: 0, label: '' };
  if (pw.length < 8) return { level: 1, label: 'Too short' };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (pw.length >= 12 && kinds >= 3) return { level: 4, label: 'Strong' };
  if (pw.length >= 10 || kinds >= 3) return { level: 3, label: 'Good' };
  return { level: 2, label: 'Okay' };
};

const ABOUT = [
  { name: 'fullName', label: 'Full name', placeholder: 'Saurav Kumar', required: true, icon: User, autoCapitalize: 'words' },
  { name: 'username', label: 'Username', placeholder: 'saurav_23', required: true, icon: AtSign, autoCapitalize: 'none', hint: 'You can log in with this or your mobile number.' },
  { name: 'mobile', label: 'Mobile number', placeholder: '9876543210', required: true, icon: Phone, keyboardType: 'phone-pad', hint: '10 digits. A +91 prefix is fine.' },
  { name: 'email', label: 'Email', placeholder: 'you@example.com', optional: true, icon: Mail, keyboardType: 'email-address', autoCapitalize: 'none' },
];

const ROLL = { name: 'rollNo', label: 'Roll number', placeholder: '2023UGCS001', optional: true, icon: Hash, autoCapitalize: 'characters' };
const TEXT_FIELDS = [...ABOUT, ROLL];
const normMobile = (v) => v.replace(/[\s-]/g, '').replace(/^(\+91|91)(?=\d{10}$)/, '');

const InputField = ({ label, optional, icon: Icon, trailing, hint, error, colors, ...props }) => (
  <View style={styles.fieldWrap}>
    <View style={styles.labelRow}>
      <Text style={[styles.label, { color: colors.body }]}>{label}</Text>
      {optional ? <Text style={[styles.optional, { color: colors.muted }]}>Optional</Text> : null}
    </View>
    <View
      style={[
        styles.inputBox,
        {
          backgroundColor: colors.surface,
          borderColor: error ? colors.badSolid : colors.line,
        },
      ]}
    >
      {Icon ? <Icon size={17} color={colors.faint} style={styles.leftIcon} /> : null}
      <TextInput
        placeholderTextColor={colors.faint}
        style={[
          styles.input,
          { color: colors.ink },
          trailing ? styles.inputTrailing : null,
        ]}
        {...props}
      />
      {trailing}
    </View>
    {error ? (
      <Text style={[styles.errHint, { color: colors.badFg }]}>{error}</Text>
    ) : hint ? (
      <Text style={[styles.hintText, { color: colors.muted }]}>{hint}</Text>
    ) : null}
  </View>
);

const SectionTitle = ({ title, note, colors }) => (
  <View style={styles.secHdr}>
    <Text style={[styles.secTitle, { color: colors.ink }]}>{title}</Text>
    <View style={[styles.secLine, { backgroundColor: colors.lineSoft }]} />
    {note ? <Text style={[styles.secNote, { color: colors.muted }]}>{note}</Text> : null}
  </View>
);

const Register = () => {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();
  const { scrollToTop } = useScroll();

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

  if (user) return <Navigate to="/dashboard" replace />;

  const setValue = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const fail = (msg) => {
    setError(msg);
    scrollToTop(true);
    return false;
  };

  const mobile = normMobile(form.mobile);
  const mobileBad = mobileTouched && form.mobile !== '' && !/^\d{10}$/.test(mobile);
  const strength = strengthOf(password);
  const mismatch = confirm !== '' && password !== confirm;
  const classPicked = Boolean(form.college && form.branch && form.section);

  const strengthColors = [
    colors.track,
    colors.badSolid,
    colors.warnSolid,
    colors.okSolid,
    colors.okSolid,
  ];

  const submit = async () => {
    setError('');
    if (!form.fullName.trim()) return fail('Enter your full name.');
    if (!form.username.trim()) return fail('Choose a username.');
    if (!/^\d{10}$/.test(mobile)) return fail('Enter a valid 10-digit mobile number.');
    if (!form.college) return fail('Select your college.');
    if (!form.branch) return fail('Select your branch.');
    if (!form.section) return fail('Select your section.');
    if (password.length < 8) return fail('Your password must be at least 8 characters.');
    if (password !== confirm) return fail("The two passwords don't match. Please re-enter them.");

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
    <TouchableOpacity
      onPress={() => setShowPassword((s) => !s)}
      accessibilityLabel={showPassword ? 'Hide passwords' : 'Show passwords'}
      style={styles.eyeBtn}
    >
      {showPassword ? <EyeOff size={18} color={colors.muted} /> : <Eye size={18} color={colors.muted} />}
    </TouchableOpacity>
  );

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
          <Text style={[styles.eyebrowText, { color: colors.brandFg }]}>Join OneCampus</Text>
        </View>

        <Card style={styles.card}>
          <View style={[styles.brandBadge, { backgroundColor: colors.brandBg }]}>
            <CalendarCheck size={22} color={colors.accent} />
          </View>
          <Text style={[styles.title, { color: colors.ink }]}>Create your account</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            Pick your college, branch and section and we will find your class schedule.
          </Text>

          <View style={styles.form}>
            {error ? <Alert type="error">{error}</Alert> : null}

            <SectionTitle title="About you" colors={colors} />
            {ABOUT.map((f) => (
              <InputField
                key={f.name}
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
                hint={f.hint}
                error={
                  f.name === 'mobile' && mobileBad
                    ? 'Enter a 10-digit mobile number, for example 9876543210.'
                    : undefined
                }
                colors={colors}
              />
            ))}

            <SectionTitle title="Your class" note="Used to match schedule" colors={colors} />

            <Field
              label="College"
              as="select"
              value={form.college}
              onChangeText={setValue('college')}
            >
              <option value="">Select your college</option>
              {COLLEGES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Field>

            <Field
              label="Branch"
              as="select"
              value={form.branch}
              onChangeText={setValue('branch')}
            >
              <option value="">Select your branch</option>
              {BRANCHES.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </Field>

            <View style={styles.fieldWrap}>
              <Text style={[styles.label, { color: colors.body }]}>Section</Text>
              <View style={styles.sectionRow}>
                {SECTIONS.map((o) => {
                  const on = form.section === o;
                  return (
                    <TouchableOpacity
                      key={o}
                      onPress={() => setValue('section')(o)}
                      activeOpacity={0.75}
                      style={[
                        styles.sectionBtn,
                        on
                          ? { backgroundColor: colors.accent, borderColor: colors.accent }
                          : { backgroundColor: colors.surface, borderColor: colors.line },
                      ]}
                    >
                      <Text style={[styles.sectionBtnText, { color: on ? '#FFFFFF' : colors.body }]}>
                        {o}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {classPicked ? (
              <View
                style={[
                  styles.matchBanner,
                  { backgroundColor: colors.brandBg, borderColor: colors.brandLine },
                ]}
              >
                <CheckCircle2 size={16} color={colors.accent} style={{ marginTop: 1 }} />
                <Text style={[styles.matchText, { color: colors.body }]}>
                  We will look for the{' '}
                  <Text style={{ fontWeight: '700', color: colors.ink }}>
                    {form.branch} Section {form.section}
                  </Text>{' '}
                  schedule at {form.college}.
                </Text>
              </View>
            ) : null}

            <InputField
              label={ROLL.label}
              optional={ROLL.optional}
              icon={ROLL.icon}
              placeholder={ROLL.placeholder}
              value={form.rollNo}
              onChangeText={setValue('rollNo')}
              autoCapitalize="characters"
              autoCorrect={false}
              colors={colors}
            />

            <SectionTitle title="Password" colors={colors} />

            <View>
              <InputField
                label="Password"
                icon={Lock}
                placeholder="At least 8 characters"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                trailing={eye}
                colors={colors}
              />
              {password ? (
                <View style={styles.strengthWrap}>
                  <View style={styles.strengthBars}>
                    {[1, 2, 3, 4].map((n) => (
                      <View
                        key={n}
                        style={[
                          styles.strengthBar,
                          {
                            backgroundColor:
                              n <= strength.level ? strengthColors[strength.level] : colors.track,
                          },
                        ]}
                      />
                    ))}
                  </View>
                  <Text style={[styles.hintText, { color: colors.muted }]}>
                    Password length: {strength.label}
                  </Text>
                </View>
              ) : null}
            </View>

            <View>
              <InputField
                label="Confirm password"
                icon={KeyRound}
                placeholder="Type it again"
                value={confirm}
                onChangeText={setConfirm}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                error={mismatch ? "These passwords don't match yet." : undefined}
                colors={colors}
              />
              {confirm && !mismatch ? (
                <View style={styles.matchPwRow}>
                  <Check size={14} color={colors.okFg} />
                  <Text style={[styles.matchPwText, { color: colors.okFg }]}>Passwords match</Text>
                </View>
              ) : null}
            </View>

            <Button onPress={submit} loading={loading} style={styles.submitBtn}>
              <Text style={styles.submitText}>
                {loading ? 'Creating your account...' : 'Create account'}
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
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 20,
  },
  center: {
    width: '100%',
    maxWidth: 540,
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
  secHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  secTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  secLine: {
    flex: 1,
    height: 1,
  },
  secNote: {
    fontSize: 11.5,
  },
  fieldWrap: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
  },
  optional: {
    fontSize: 12,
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
  inputTrailing: {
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
  hintText: {
    fontSize: 12,
    marginTop: 2,
  },
  errHint: {
    fontSize: 12,
    marginTop: 2,
  },
  sectionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sectionBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  matchBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  matchText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  strengthWrap: {
    marginTop: 8,
    gap: 4,
  },
  strengthBars: {
    flexDirection: 'row',
    gap: 6,
  },
  strengthBar: {
    flex: 1,
    height: 6,
    borderRadius: 999,
  },
  matchPwRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  matchPwText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  submitBtn: {
    height: 46,
    marginTop: 6,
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
});

export default Register;
