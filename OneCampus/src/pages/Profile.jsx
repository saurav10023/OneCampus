import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import {
  AtSign,
  Building2,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GraduationCap,
  Hash,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Trash2,
  User,
  UserRound,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { changePassword } from '@/api/axios';
import { profileApi, errMsg } from '@/api/endpoints';
import { Alert, Badge, Button, Card, Modal, fmtDate } from '@/components/Ui';
import { AuthInput, FadeIn } from '@/components/AuthKit';
import { useThemeTokens } from '@/styles/darkTheme';

const BRANCHES = ['CSE', 'IT', 'ECE', 'EEE', 'ME', 'CE'];
const SECTIONS = ['A', 'B', 'C', 'D'];

// Text fields only. Branch and section are chip pickers below.
const FIELDS = [
  { name: 'fullName', label: 'Full name', placeholder: 'Your name', icon: User, autoCapitalize: 'words' },
  { name: 'username', label: 'Username', placeholder: 'yourname', icon: AtSign, autoCapitalize: 'none' },
  { name: 'mobile', label: 'Mobile number', placeholder: '9876543210', icon: Phone, keyboardType: 'phone-pad', hint: '10-digit Indian mobile number' },
  { name: 'email', label: 'Email', placeholder: 'you@college.edu', icon: Mail, keyboardType: 'email-address', autoCapitalize: 'none', optional: true },
  { name: 'rollNo', label: 'Roll number', placeholder: '2023UGCS001', icon: Hash, autoCapitalize: 'characters', optional: true },
];
const ALL_NAMES = [...FIELDS.map((f) => f.name), 'branch', 'section'];

const fromUser = (u) =>
  Object.fromEntries(ALL_NAMES.map((n) => [n, u?.[n] != null ? String(u[n]) : '']));

const avatarOf = (u) => (typeof u?.avatar === 'string' ? u.avatar : u?.avatar?.url) || '';

const roleLabel = {
  student: 'Student',
  cr: 'Class Representative',
  moderator: 'Moderator',
  admin: 'Admin',
};

const strengthOf = (pw) => {
  if (!pw) return { level: 0, label: '' };
  if (pw.length < 8) return { level: 1, label: 'Too short' };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (pw.length >= 12 && kinds >= 3) return { level: 4, label: 'Strong' };
  if (pw.length >= 10 || kinds >= 3) return { level: 3, label: 'Good' };
  return { level: 2, label: 'Okay' };
};

const SectionHead = ({ icon: Icon, title, sub, tone = 'brand', right, colors }) => (
  <View style={styles.sectionHead}>
    <View
      style={[
        styles.headTile,
        { backgroundColor: tone === 'bad' ? colors.inset : colors.brandBg },
      ]}
    >
      <Icon size={18} color={tone === 'bad' ? colors.badIcon : colors.accent} />
    </View>
    <View style={styles.headMeta}>
      <Text
        style={[styles.secHeading, { color: tone === 'bad' ? colors.badFg : colors.ink }]}
        numberOfLines={1}
      >
        {title}
      </Text>
      {sub ? (
        <Text style={[styles.secSub, { color: colors.muted }]} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </View>
    {right}
  </View>
);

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

const Profile = () => {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();

  usePullToRefresh(refreshUser);

  const base = useMemo(() => fromUser(user), [user]);
  const [form, setForm] = useState(base);
  const [avatarFile, setAvatarFile] = useState(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mobileTouched, setMobileTouched] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const usernameRef = useRef(null);
  const mobileRef = useRef(null);
  const emailRef = useRef(null);
  const rollRef = useRef(null);
  const newPwRef = useRef(null);
  const confirmPwRef = useRef(null);
  const fieldRefs = { username: usernameRef, mobile: mobileRef, email: emailRef, rollNo: rollRef };
  const fieldNext = { fullName: usernameRef, username: mobileRef, mobile: emailRef, email: rollRef };

  useEffect(() => {
    setForm(base);
  }, [base]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const changes = useMemo(() => {
    const out = {};
    ALL_NAMES.forEach((name) => {
      const v = (form[name] || '').trim();
      if (v !== base[name]) out[name] = v;
    });
    return out;
  }, [form, base]);

  const dirty = Object.keys(changes).length > 0 || Boolean(avatarFile) || removeAvatar;

  const mobileDigits = (form.mobile || '').replace(/[\s-]/g, '').replace(/^(\+91|91)(?=\d{10}$)/, '');
  const mobileBad = mobileTouched && form.mobile !== '' && !/^\d{10}$/.test(mobileDigits);

  const pickFile = async () => {
    try {
      const res = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        quality: 0.9,
      });
      if (res.didCancel) return;
      if (res.errorCode) {
        setMsg({ type: 'error', text: res.errorMessage || 'Could not pick image.' });
        return;
      }
      const asset = res.assets?.[0];
      if (!asset?.uri) return;
      if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
        setMsg({ type: 'error', text: 'Image must be under 5 MB.' });
        return;
      }
      setMsg({ type: '', text: '' });
      setRemoveAvatar(false);
      setAvatarFile({
        uri: asset.uri,
        type: asset.type || 'image/jpeg',
        name: asset.fileName || 'avatar.jpg',
      });
    } catch {
      setMsg({ type: 'error', text: 'Could not open photo library.' });
    }
  };

  const saveProfile = async () => {
    setMsg({ type: '', text: '' });
    if (!form.fullName.trim() || !form.username.trim()) {
      setMsg({ type: 'error', text: 'Full name and username are required.' });
      return;
    }

    const nextChanges = { ...changes };
    if ('mobile' in nextChanges) {
      const digits = nextChanges.mobile.replace(/[\s-]/g, '').replace(/^(\+91|91)(?=\d{10}$)/, '');
      if (!/^\d{10}$/.test(digits)) {
        setMobileTouched(true);
        setMsg({ type: 'error', text: 'Enter a valid 10-digit mobile number.' });
        return;
      }
      nextChanges.mobile = digits;
    }

    const payload = { ...nextChanges };
    if (removeAvatar && !avatarFile) payload.removeAvatar = 'true';

    setSaving(true);
    try {
      await profileApi.update(payload, avatarFile);
      await refreshUser();
      setAvatarFile(null);
      setRemoveAvatar(false);
      setMsg({ type: 'success', text: 'Profile updated.' });
    } catch (err) {
      setMsg({ type: 'error', text: errMsg(err, 'Could not update the profile') });
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setForm(base);
    setAvatarFile(null);
    setRemoveAvatar(false);
    setMobileTouched(false);
    setMsg({ type: '', text: '' });
  };

  // Password
  const [pwOpen, setPwOpen] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState({ type: '', text: '' });

  const pwStrength = strengthOf(pw.next);
  const pwLenOk = pw.next.length >= 8;
  const pwMatchOk = pw.confirm !== '' && pw.next === pw.confirm;
  const pwMismatch = pw.confirm !== '' && pw.next !== pw.confirm;
  const strengthColors = [colors.track, colors.badSolid, colors.warnSolid, colors.okSolid, colors.okSolid];

  const savePassword = async () => {
    setPwMsg({ type: '', text: '' });
    if (!pw.current) return setPwMsg({ type: 'error', text: 'Enter your current password.' });
    if (pw.next.length < 8) return setPwMsg({ type: 'error', text: 'New password must be at least 8 characters.' });
    if (pw.next !== pw.confirm) return setPwMsg({ type: 'error', text: 'New passwords do not match.' });
    if (pw.next === pw.current) return setPwMsg({ type: 'error', text: 'New password must differ from the current one.' });

    setPwSaving(true);
    try {
      await changePassword({ currentPassword: pw.current, newPassword: pw.next });
      setPw({ current: '', next: '', confirm: '' });
      setPwMsg({ type: 'success', text: 'Password changed. Other devices have been signed out.' });
    } catch (err) {
      setPwMsg({ type: 'error', text: errMsg(err, 'Could not change the password') });
    } finally {
      setPwSaving(false);
    }
  };

  // Delete
  const [dangerOpen, setDangerOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delConfirm, setDelConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [delError, setDelError] = useState('');

  const deleteAccount = async () => {
    setDeleting(true);
    setDelError('');
    try {
      await profileApi.requestDeletion();
      await logout();
    } catch (err) {
      setDelError(errMsg(err, 'Could not delete the account'));
      setDeleting(false);
    }
  };

  const shownAvatar = removeAvatar ? '' : avatarFile?.uri || avatarOf(user);
  const name = user?.fullName || user?.username || 'Student';
  const hasPhoto = Boolean(avatarOf(user) || avatarFile) && !removeAvatar;

  const eye = (
    <Pressable
      onPress={() => setShowPw((s) => !s)}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={showPw ? 'Hide passwords' : 'Show passwords'}
      style={({ pressed }) => [styles.eyeBtn, pressed && { backgroundColor: colors.inset }]}
    >
      <Text style={[styles.eyeText, { color: colors.accent }]}>{showPw ? 'Hide' : 'Show'}</Text>
    </Pressable>
  );

  // Branch / section: keep an unusual saved value selectable.
  const branchOptions = form.branch && !BRANCHES.includes(form.branch) ? [...BRANCHES, form.branch] : BRANCHES;
  const sectionOptions = form.section && !SECTIONS.includes(form.section) ? [...SECTIONS, form.section] : SECTIONS;

  return (
    <View style={styles.page}>
      <FadeIn>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.ink }]}>Your account</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            Update your details, photo and password.
          </Text>
        </View>
      </FadeIn>

      <View style={styles.stack}>
        {/* Identity */}
        <FadeIn delay={50}>
          <Card style={styles.identityCard}>
            <View style={[styles.cover, { backgroundColor: colors.brandBg }]}>
              <View pointerEvents="none" style={[styles.ring, styles.ringA, { borderColor: colors.brandRing }]} />
              <View pointerEvents="none" style={[styles.ring, styles.ringB, { borderColor: colors.brandRing }]} />
              <View pointerEvents="none" style={[styles.ring, styles.ringC, { borderColor: colors.brandRing }]} />
            </View>

            <View style={styles.identityBody}>
              <View style={styles.avatarRow}>
                <Pressable
                  onPress={pickFile}
                  accessibilityRole="button"
                  accessibilityLabel="Change photo"
                  style={styles.avatarWrap}
                >
                  {shownAvatar ? (
                    <Image
                      source={{ uri: shownAvatar }}
                      style={[styles.avatarImg, { borderColor: colors.surface }]}
                    />
                  ) : (
                    <View
                      style={[
                        styles.avatarFallback,
                        { backgroundColor: colors.accent, borderColor: colors.surface },
                      ]}
                    >
                      <Text style={styles.avatarLetter}>{name.charAt(0).toUpperCase()}</Text>
                    </View>
                  )}
                  <View style={[styles.camBtn, { backgroundColor: colors.ink, borderColor: colors.surface }]}>
                    <Camera size={15} color={colors.surface} />
                  </View>
                </Pressable>

                <View style={styles.photoActions}>
                  {hasPhoto ? (
                    <Pressable
                      onPress={() => {
                        setAvatarFile(null);
                        setRemoveAvatar(true);
                      }}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.photoBtn,
                        { borderColor: colors.line, backgroundColor: pressed ? colors.inset : colors.surface },
                      ]}
                    >
                      <Text style={[styles.photoBtnText, { color: colors.badFg }]}>Remove photo</Text>
                    </Pressable>
                  ) : null}
                  {removeAvatar ? (
                    <Pressable
                      onPress={() => setRemoveAvatar(false)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.photoBtn,
                        { borderColor: colors.line, backgroundColor: pressed ? colors.inset : colors.surface },
                      ]}
                    >
                      <Text style={[styles.photoBtnText, { color: colors.accent }]}>Keep current photo</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>

              <Text style={[styles.nameText, { color: colors.ink }]} numberOfLines={1}>
                {name}
              </Text>
              <Text style={[styles.handleText, { color: colors.muted }]}>@{user?.username}</Text>
              {avatarFile ? (
                <Text style={[styles.pendingText, { color: colors.brandFg }]}>
                  New photo selected. Save to apply it.
                </Text>
              ) : null}

              <View style={styles.badges}>
                <Badge tone="brand">{roleLabel[user?.role] || 'Student'}</Badge>
                {user?.college ? (
                  <Badge>
                    <GraduationCap size={12} color={colors.body} style={{ marginRight: 4 }} />
                    {user.college}
                  </Badge>
                ) : null}
                {user?.createdAt ? <Badge>Joined {fmtDate(user.createdAt)}</Badge> : null}
              </View>
            </View>
          </Card>
        </FadeIn>

        {/* Admin tools */}
        {user?.role === 'admin' ? (
          <FadeIn delay={90}>
            <Pressable
              onPress={() => navigate('/admin/users')}
              accessibilityRole="button"
              accessibilityLabel="Open admin tools, manage users"
              style={({ pressed }) => [
                styles.adminRow,
                { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
              ]}
            >
              <View style={[styles.headTile, { backgroundColor: colors.accent }]}>
                <ShieldCheck size={18} color="#FFFFFF" />
              </View>
              <View style={styles.headMeta}>
                <Text style={[styles.secHeading, { color: colors.ink }]}>Admin tools</Text>
                <Text style={[styles.secSub, { color: colors.muted }]} numberOfLines={1}>
                  Users, roles, resets and access
                </Text>
              </View>
              <ChevronRight size={18} color={colors.faint} />
            </Pressable>
          </FadeIn>
        ) : null}

        {/* Personal details */}
        <FadeIn delay={130}>
          <Card style={styles.card}>
            <SectionHead
              icon={UserRound}
              title="Personal details"
              sub="How you appear in OneCampus"
              colors={colors}
              right={
                dirty ? (
                  <View style={[styles.dirtyPill, { backgroundColor: colors.brandBg, borderColor: colors.brandLine }]}>
                    <View style={[styles.dirtyDot, { backgroundColor: colors.accent }]} />
                    <Text style={[styles.dirtyText, { color: colors.brandFg }]}>Unsaved</Text>
                  </View>
                ) : null
              }
            />

            <View style={styles.formGap}>
              {msg.text ? <Alert type={msg.type || 'info'}>{msg.text}</Alert> : null}

              {/* College is fixed */}
              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { color: colors.body }]}>College</Text>
                <View style={[styles.lockedRow, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                  <View style={[styles.iconTile, { backgroundColor: colors.surface }]}>
                    <Building2 size={16} color={colors.muted} />
                  </View>
                  <Text style={[styles.lockedText, { color: colors.body }]} numberOfLines={1}>
                    {user?.college || 'Not set'}
                  </Text>
                  <Lock size={14} color={colors.faint} />
                </View>
                <Text style={[styles.hintText, { color: colors.muted }]}>Your college cannot be changed here.</Text>
              </View>

              {FIELDS.map((f) => (
                <AuthInput
                  key={f.name}
                  ref={fieldRefs[f.name]}
                  label={f.label}
                  optional={f.optional}
                  icon={f.icon}
                  placeholder={f.placeholder}
                  hint={f.hint}
                  value={form[f.name]}
                  onChangeText={set(f.name)}
                  onBlur={f.name === 'mobile' ? () => setMobileTouched(true) : undefined}
                  autoCapitalize={f.autoCapitalize || 'none'}
                  autoCorrect={false}
                  keyboardType={f.keyboardType || 'default'}
                  returnKeyType={f.name === 'rollNo' ? 'done' : 'next'}
                  blurOnSubmit={f.name === 'rollNo'}
                  onSubmitEditing={f.name === 'rollNo' ? undefined : () => fieldNext[f.name]?.current?.focus()}
                  error={
                    f.name === 'mobile' && mobileBad
                      ? 'Enter a 10-digit mobile number, for example 9876543210.'
                      : undefined
                  }
                />
              ))}

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { color: colors.body }]}>Branch</Text>
                <View style={styles.chipWrap}>
                  {branchOptions.map((b) => (
                    <Chip key={b} label={b} selected={form.branch === b} onPress={() => set('branch')(b)} colors={colors} />
                  ))}
                </View>
              </View>

              <View style={styles.fieldWrap}>
                <Text style={[styles.label, { color: colors.body }]}>Section</Text>
                <View style={styles.sectionRow}>
                  {sectionOptions.map((o) => (
                    <Chip key={o} label={o} flex selected={form.section === o} onPress={() => set('section')(o)} colors={colors} />
                  ))}
                </View>
              </View>

              <View style={styles.actions}>
                {dirty ? (
                  <Pressable
                    onPress={reset}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel="Discard changes"
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
                    ]}
                  >
                    <Text style={[styles.secondaryText, { color: colors.ink }]}>Discard</Text>
                  </Pressable>
                ) : null}
                <Button onPress={saveProfile} loading={saving} disabled={!dirty} style={styles.primaryBtn}>
                  <Text style={styles.primaryText}>Save changes</Text>
                </Button>
              </View>
            </View>
          </Card>
        </FadeIn>

        {/* Security */}
        <FadeIn delay={170}>
          <Card style={styles.card}>
            <Pressable
              onPress={() => setPwOpen((o) => !o)}
              accessibilityRole="button"
              accessibilityState={{ expanded: pwOpen }}
              accessibilityLabel="Change password"
              style={styles.toggleRow}
            >
              <SectionHead
                icon={KeyRound}
                title="Change password"
                sub="Other devices will be signed out"
                colors={colors}
                right={
                  pwOpen ? (
                    <ChevronUp size={18} color={colors.faint} />
                  ) : (
                    <ChevronDown size={18} color={colors.faint} />
                  )
                }
              />
            </Pressable>

            {pwOpen ? (
              <FadeIn style={styles.formGap}>
                {pwMsg.text ? <Alert type={pwMsg.type || 'info'}>{pwMsg.text}</Alert> : null}
                <AuthInput
                  label="Current password"
                  icon={Lock}
                  value={pw.current}
                  onChangeText={(v) => setPw({ ...pw, current: v })}
                  secureTextEntry={!showPw}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  blurOnSubmit={false}
                  onSubmitEditing={() => newPwRef.current?.focus()}
                  trailing={eye}
                />
                <View>
                  <AuthInput
                    ref={newPwRef}
                    label="New password"
                    icon={KeyRound}
                    placeholder="At least 8 characters"
                    value={pw.next}
                    onChangeText={(v) => setPw({ ...pw, next: v })}
                    secureTextEntry={!showPw}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onSubmitEditing={() => confirmPwRef.current?.focus()}
                  />
                  {pw.next ? (
                    <View style={styles.strengthWrap}>
                      <View style={styles.strengthBars}>
                        {[1, 2, 3, 4].map((n) => (
                          <View
                            key={n}
                            style={[
                              styles.strengthBar,
                              { backgroundColor: n <= pwStrength.level ? strengthColors[pwStrength.level] : colors.track },
                            ]}
                          />
                        ))}
                      </View>
                      <Text style={[styles.hintText, { color: colors.muted }]}>
                        Password strength: {pwStrength.label}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <AuthInput
                  ref={confirmPwRef}
                  label="Confirm new password"
                  icon={KeyRound}
                  placeholder="Type it again"
                  value={pw.confirm}
                  onChangeText={(v) => setPw({ ...pw, confirm: v })}
                  secureTextEntry={!showPw}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="go"
                  onSubmitEditing={savePassword}
                  error={pwMismatch ? "These passwords don't match yet." : undefined}
                />
                <View style={styles.reqs}>
                  <Req ok={pwLenOk} label="At least 8 characters" colors={colors} />
                  <Req ok={pwMatchOk} label="Both passwords match" colors={colors} />
                </View>
                <View style={styles.actions}>
                  <Button onPress={savePassword} loading={pwSaving} style={styles.primaryBtn}>
                    <Text style={styles.primaryText}>Update password</Text>
                  </Button>
                </View>
              </FadeIn>
            ) : null}
          </Card>
        </FadeIn>

        {/* Danger zone */}
        <FadeIn delay={210}>
          <Card style={[styles.card, { borderColor: colors.badLine }]}>
            <Pressable
              onPress={() => setDangerOpen((o) => !o)}
              accessibilityRole="button"
              accessibilityState={{ expanded: dangerOpen }}
              accessibilityLabel="Delete account options"
              style={styles.toggleRow}
            >
              <SectionHead
                icon={Trash2}
                tone="bad"
                title="Delete account"
                sub="Deactivates it right away"
                colors={colors}
                right={
                  dangerOpen ? (
                    <ChevronUp size={18} color={colors.faint} />
                  ) : (
                    <ChevronDown size={18} color={colors.faint} />
                  )
                }
              />
            </Pressable>

            {dangerOpen ? (
              <FadeIn style={styles.formGap}>
                <Text style={[styles.dangerText, { color: colors.body }]}>
                  Your account is deactivated right away. If you log in again within the grace period, it is
                  restored with your data.
                </Text>
                <Pressable
                  onPress={() => {
                    setDelConfirm('');
                    setDelError('');
                    setDelOpen(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Delete my account"
                  style={({ pressed }) => [
                    styles.dangerBtn,
                    { borderColor: colors.badLine, backgroundColor: pressed ? colors.inset : colors.surface },
                  ]}
                >
                  <Trash2 size={16} color={colors.badIcon} />
                  <Text style={[styles.dangerBtnText, { color: colors.badFg }]}>Delete my account</Text>
                </Pressable>
              </FadeIn>
            ) : null}
          </Card>
        </FadeIn>
      </View>

      <Modal open={delOpen} onClose={() => !deleting && setDelOpen(false)} title="Delete your account?">
        <View style={styles.formGap}>
          <Text style={[styles.dangerText, { color: colors.body }]}>
            Type your username <Text style={{ fontWeight: '700', color: colors.ink }}>{user?.username}</Text> to
            confirm.
          </Text>
          {delError ? <Alert type="error">{delError}</Alert> : null}
          <AuthInput
            label="Username"
            icon={User}
            value={delConfirm}
            onChangeText={setDelConfirm}
            placeholder={user?.username}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <View style={styles.btnRow}>
            <Button
              variant="danger"
              loading={deleting}
              disabled={delConfirm !== user?.username}
              onPress={deleteAccount}
            >
              Delete account
            </Button>
            <Button variant="glass" disabled={deleting} onPress={() => setDelOpen(false)}>
              Cancel
            </Button>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 16,
  },
  header: { gap: 4, paddingTop: 4 },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { fontSize: 14.5, lineHeight: 21 },
  stack: { gap: 14 },

  identityCard: { padding: 0, borderRadius: 20, overflow: 'hidden' },
  cover: { height: 92, overflow: 'hidden' },
  ring: { position: 'absolute', borderWidth: 1.5, borderRadius: 999 },
  ringA: { width: 170, height: 170, top: -70, right: -50, opacity: 0.7 },
  ringB: { width: 110, height: 110, top: -30, right: 10, opacity: 0.5 },
  ringC: { width: 80, height: 80, bottom: -30, left: 120, opacity: 0.4 },
  identityBody: { paddingHorizontal: 18, paddingBottom: 18 },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: -44,
    marginBottom: 12,
  },
  avatarWrap: { position: 'relative' },
  avatarImg: { width: 88, height: 88, borderRadius: 44, borderWidth: 4 },
  avatarFallback: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { fontSize: 32, fontWeight: '800', color: '#FFFFFF' },
  camBtn: {
    position: 'absolute',
    bottom: 0,
    right: -2,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoActions: { paddingBottom: 4 },
  photoBtn: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBtnText: { fontSize: 13, fontWeight: '600' },
  nameText: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  handleText: { fontSize: 13.5, marginTop: 2 },
  pendingText: { fontSize: 12.5, fontWeight: '600', marginTop: 8 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },

  adminRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    padding: 12,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },

  card: { padding: 16, borderRadius: 20, gap: 16 },
  toggleRow: { minHeight: 44, justifyContent: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  headTile: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  headMeta: { flex: 1, minWidth: 0 },
  secHeading: { fontSize: 15.5, fontWeight: '700' },
  secSub: { fontSize: 12, marginTop: 1 },

  dirtyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dirtyDot: { width: 6, height: 6, borderRadius: 3 },
  dirtyText: { fontSize: 12, fontWeight: '700' },

  formGap: { gap: 14 },
  fieldWrap: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  hintText: { fontSize: 12, marginTop: 2 },
  lockedRow: {
    height: 50,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingRight: 14,
  },
  iconTile: { width: 32, height: 32, borderRadius: 10, marginLeft: 8, alignItems: 'center', justifyContent: 'center' },
  lockedText: { flex: 1, fontSize: 15 },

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

  actions: { flexDirection: 'row', gap: 10, marginTop: 2 },
  primaryBtn: { flex: 1, height: 48, borderRadius: 14 },
  primaryText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },
  secondaryBtn: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 14.5, fontWeight: '600' },

  eyeBtn: {
    position: 'absolute',
    right: 4,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyeText: { fontSize: 13, fontWeight: '700' },

  strengthWrap: { marginTop: 8, gap: 4 },
  strengthBars: { flexDirection: 'row', gap: 6 },
  strengthBar: { flex: 1, height: 5, borderRadius: 999 },
  reqs: { gap: 8 },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reqDot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  reqText: { fontSize: 13, fontWeight: '500' },

  dangerText: { fontSize: 13.5, lineHeight: 20 },
  dangerBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dangerBtnText: { fontSize: 14.5, fontWeight: '700' },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
});

export default Profile;