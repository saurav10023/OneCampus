import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  ArrowRight,
  CalendarCheck,
  Check,
  Eye,
  EyeOff,
  Lock,
  Sparkles,
  User,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Link, Navigate, useLocation } from '@/lib/router';
import { Alert, Button, Card } from '@/components/Ui';
import { errMsg } from '@/api/endpoints';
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

const Login = () => {
  const { user, login } = useAuth();
  const location = useLocation();
  const { colors } = useThemeTokens();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const from = location.state?.from?.pathname || '/dashboard';
  const notice = location.state?.registered ? 'Your account is ready. Log in to get started.' : '';

  if (user) return <Navigate to={from} replace />;

  const submit = async () => {
    if (!identifier.trim()) {
      setError('Enter your username or 10-digit mobile number.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await login({ identifier: identifier.trim(), password });
    } catch (err) {
      setError(errMsg(err, "We couldn't log you in. Check your details and try again."));
    } finally {
      setLoading(false);
    }
  };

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

            <Button onPress={submit} loading={loading} style={styles.submitBtn}>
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
});

export default Login;
