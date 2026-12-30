import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import {
  AtSign,
  Bell,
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
import { useNavigate, useSearchParams } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { changePassword } from '@/api/axios';
import { collegesApi, profileApi, errMsg } from '@/api/endpoints';
import { isNetworkOfflineError } from '@/lib/offlineQueue';
import {
  getEveningNudgeEnabled,
  getNotificationDiagnostics,
  getPreClassRemindersEnabled,
  openBatterySettings,
  openExactAlarmSettings,
  requestNotificationPermission,
  sendTestNotification,
  setEveningNudgeEnabled,
  setPreClassRemindersEnabled,
} from '@/lib/notifications';
import { Alert, Badge, Button, Modal, fmtDate } from '@/components/Ui';
import ConfirmDeleteCountdown, { DELETE_DELAY_SECONDS } from '@/components/ConfirmDeleteCountdown';
import SearchSelect from '@/components/SearchSelect';
import SyncStatusPill from '@/components/SyncStatusPill';
import { AuthInput, FadeIn } from '@/components/AuthKit';
import { useThemeTokens } from '@/styles/darkTheme';
import {
  BRANCHES,
  GENERAL_PROGRAM_OPTIONS,
  GENERAL_SECTION_OPTIONS,
  POPULAR_COLLEGES,
  SECTIONS,
  SECTION_HINT,
} from '@/lib/academic';
// Namespace import works with both default and named exports
import * as GlassModule from '@/components/Glass';

/* ---------- Liquid Glass tokens + helpers ---------- */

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

const GlassCard = GlassModule.default || GlassModule.GlassCard;

const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  const { padding, ...rest } = StyleSheet.flatten(style) || {};
  const body = (
    <View
      style={[
        { borderRadius: 22, overflow: 'hidden' },
        !GlassCard && {
          backgroundColor: dark ? DARK.card : colors.surface,
          borderWidth: dark ? 1 : HAIR,
          borderColor: dark ? DARK.line : colors.line,
        },
        rest,
        { borderRadius: 22, padding: padding ?? 0 },
        GlassCard && !dark && { backgroundColor: alpha(colors.accent, 0.025, 'transparent') },
      ]}
    >
      {children}
    </View>
  );
  return GlassCard ? <GlassCard radius={22}>{body}</GlassCard> : body;
};

/* The one primary action: solid accent in light, tinted glass in dark. Shows a spinner while loading. */
const PrimaryBtn = ({ label, icon: Icon, iconAfter, onPress, loading, disabled, style }) => {
  const { colors, dark } = useThemeTokens();
  const off = Boolean(disabled || loading);
  const text = dark ? colors.ink : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: Boolean(loading) }}
      style={({ pressed }) => [
        gk.btn,
        dark ? tinted(colors.accent, true, pressed) : { backgroundColor: colors.accent, opacity: pressed ? 0.88 : 1 },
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

/* Soft wash button. color defaults to the accent. */
const SoftBtn = ({ label, icon: Icon, onPress, disabled, color, style }) => {
  const { colors, dark } = useThemeTokens();
  const c = color || colors.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [gk.btn, tinted(c, dark, pressed), disabled && { opacity: 0.5 }, style]}
    >
      {Icon ? <Icon size={15} color={c} /> : null}
      <Text numberOfLines={1} style={[gk.btnText, { color: dark ? colors.ink : c }]}>{label}</Text>
    </Pressable>
  );
};

const gk = StyleSheet.create({
  btn: { minHeight: 46, borderRadius: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  btnText: { flexShrink: 1, fontSize: 14, fontWeight: '700' },
  chip: { minHeight: 42, minWidth: 60, paddingHorizontal: 14, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  chipText: { fontSize: 14, fontWeight: '700' },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reqDot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  reqText: { fontSize: 13, fontWeight: '500' },
});


/* ---------- shared form pieces ---------- */

const strengthOf = (pw) => {
  if (!pw) return { level: 0, label: '' };
  if (pw.length < 8) return { level: 1, label: 'Too short' };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (pw.length >= 12 && kinds >= 3) return { level: 4, label: 'Strong' };
  if (pw.length >= 10 || kinds >= 3) return { level: 3, label: 'Good' };
  return { level: 2, label: 'Okay' };
};

/* Selected = solid accent (tinted glass in dark). Rest = neutral well. */
const Chip = ({ label, selected, onPress, flex, style }) => {
  const { colors, dark } = useThemeTokens();
  const fg = selected ? (dark ? colors.ink : '#FFFFFF') : colors.body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        gk.chip,
        flex && { flex: 1, minWidth: 0 },
        style,
        selected
          ? dark
            ? tinted(colors.accent, true)
            : { backgroundColor: colors.accent }
          : well(colors, dark, pressed),
      ]}
    >
      {selected ? <Check size={14} color={fg} /> : null}
      <Text style={[gk.chipText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

const Req = ({ ok, label }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={gk.reqRow}>
      <View style={[gk.reqDot, ok ? { backgroundColor: colors.okSolid } : well(colors, dark)]}>
        {ok ? <Check size={11} color="#FFFFFF" /> : null}
      </View>
      <Text style={[gk.reqText, { color: ok ? colors.ink : colors.muted }]}>{label}</Text>
    </View>
  );
};


// Text fields only. Branch and section are chip pickers below.
const FIELDS = [
  { name: 'fullName', label: 'Full name', placeholder: 'Your name', icon: User, autoCapitalize: 'words' },
  { name: 'username', label: 'Username', placeholder: 'yourname', icon: AtSign, autoCapitalize: 'none' },
  { name: 'mobile', label: 'Mobile number', placeholder: '9876543210', icon: Phone, keyboardType: 'phone-pad' },
  { name: 'email', label: 'Email', placeholder: 'you@college.edu', icon: Mail, keyboardType: 'email-address', autoCapitalize: 'none', optional: true },
  { name: 'rollNo', label: 'Roll number', placeholder: '2023UGCS001', icon: Hash, autoCapitalize: 'characters', optional: true },
];
const ALL_NAMES = [...FIELDS.map((f) => f.name), 'college', 'branch', 'section'];

const fromUser = (u) =>
  Object.fromEntries(ALL_NAMES.map((n) => [n, u?.[n] != null ? String(u[n]) : '']));

const avatarOf = (u) => (typeof u?.avatar === 'string' ? u.avatar : u?.avatar?.url) || '';

const roleLabel = {
  student: 'Student',
  cr: 'Class Representative',
  moderator: 'Moderator',
  admin: 'Admin',
};

const SectionHead = ({ icon: Icon, title, sub, tone = 'brand', right }) => {
  const { colors, dark } = useThemeTokens();
  const bad = tone === 'bad';
  const c = bad ? colors.badSolid : colors.accent;
  return (
    <View style={styles.sectionHead}>
      <View style={[styles.headTile, tinted(c, dark)]}>
        <Icon size={17} color={bad ? colors.badIcon : colors.accent} />
      </View>
      <View style={styles.headMeta}>
        <Text style={[styles.secHeading, { color: bad ? colors.badFg : colors.ink }]} numberOfLines={1}>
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
};

const Profile = () => {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { colors, dark } = useThemeTokens();
  const [syncing, setSyncing] = useState(false);
  const [offline, setOffline] = useState(false);

  const syncProfile = async () => {
    setSyncing(true);
    try {
      await refreshUser();
      setOffline(false);
    } catch (err) {
      if (isNetworkOfflineError(err)) setOffline(true);
    } finally {
      setSyncing(false);
    }
  };
  usePullToRefresh(syncProfile);

  const isGeneral = user?.campusMode === 'general';
  const [extraColleges, setExtraColleges] = useState([]);

  useEffect(() => {
    if (!isGeneral) return undefined;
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
  }, [isGeneral]);

  const collegeOptions = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const c of [...extraColleges, ...POPULAR_COLLEGES, user?.college]) {
      const name = String(c || '').trim();
      if (!name) continue;
      const k = name.toLowerCase();
      if (k === 'bit mesra, ranchi' || k === 'bit mesra' || seen.has(k)) continue;
      seen.add(k);
      out.push(name);
    }
    return out;
  }, [extraColleges, user?.college]);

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
      if (name === 'college' && !isGeneral) return;
      const v = (form[name] || '').trim();
      if (v !== base[name]) out[name] = v;
    });
    return out;
  }, [form, base, isGeneral]);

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
      setOffline(false);
      setAvatarFile(null);
      setRemoveAvatar(false);
      setMsg({ type: 'success', text: 'Profile updated.' });
    } catch (err) {
      const netOff = isNetworkOfflineError(err);
      if (netOff) setOffline(true);
      setMsg({
        type: 'error',
        text: netOff
          ? 'You are offline — reconnect to update your profile.'
          : errMsg(err, 'Could not update the profile'),
      });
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
  const [preClassOn, setPreClassOn] = useState(() => getPreClassRemindersEnabled());
  const [eveningNudgeOn, setEveningNudgeOn] = useState(() => getEveningNudgeEnabled());
  const [notifDiag, setNotifDiag] = useState(null);
  const [testAlertMsg, setTestAlertMsg] = useState('');

  const refreshNotifDiag = useCallback(async () => {
    const diag = await getNotificationDiagnostics();
    setNotifDiag(diag);
  }, []);

  useEffect(() => {
    refreshNotifDiag();
    const sub = AppState.addEventListener?.('change', (state) => {
      if (state === 'active') refreshNotifDiag();
    });
    return () => sub?.remove?.();
  }, [refreshNotifDiag]);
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
      setOffline(false);
      setPw({ current: '', next: '', confirm: '' });
      setPwMsg({ type: 'success', text: 'Password changed. Other devices have been signed out.' });
    } catch (err) {
      const netOff = isNetworkOfflineError(err);
      if (netOff) setOffline(true);
      setPwMsg({
        type: 'error',
        text: netOff
          ? 'You are offline — reconnect to change your password.'
          : errMsg(err, 'Could not change the password'),
      });
    } finally {
      setPwSaving(false);
    }
  };

  // Delete
  const [dangerOpen, setDangerOpen] = useState(false);

  useEffect(() => {
    const sec = searchParams.get('section');
    if (sec !== 'password' && sec !== 'danger') return;
    if (sec === 'password') setPwOpen(true);
    if (sec === 'danger') setDangerOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('section');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const [delOpen, setDelOpen] = useState(false);
  const [delStep, setDelStep] = useState('confirm'); // 'confirm' | 'counting' | 'deleting'
  const [delError, setDelError] = useState('');

  const deleteAccount = async () => {
    setDelStep('deleting');
    setDelError('');
    try {
      await profileApi.requestDeletion();
      await logout({ preserveOfflineData: false });
    } catch (err) {
      const netOff = isNetworkOfflineError(err);
      if (netOff) setOffline(true);
      setDelError(
        netOff
          ? 'You are offline — reconnect to delete your account.'
          : errMsg(err, 'Could not delete the account')
      );
      setDelStep('confirm');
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
      <Text style={[styles.eyeText, { color: dark ? colors.ink : colors.accent }]}>{showPw ? 'Hide' : 'Show'}</Text>
    </Pressable>
  );

  // Branch / section: keep an unusual saved value selectable.
  const branchOptions = form.branch && !BRANCHES.includes(form.branch) ? [...BRANCHES, form.branch] : BRANCHES;
  const sectionOptions = form.section && !SECTIONS.includes(form.section) ? [...SECTIONS, form.section] : SECTIONS;

  const chevron = (open) =>
    open ? <ChevronUp size={18} color={colors.faint} /> : <ChevronDown size={18} color={colors.faint} />;

  return (
    <View style={styles.page}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink, marginBottom: 0 }]}>Your account</Text>
        <SyncStatusPill syncing={syncing} offline={offline} onRetry={syncProfile} />
      </View>

      <View style={styles.stack}>
        {/* Identity */}
        <FadeIn delay={50}>
          <Panel style={styles.identityCard}>
            <View style={styles.idRow}>
              <Pressable
                onPress={pickFile}
                accessibilityRole="button"
                accessibilityLabel="Change photo"
                style={styles.avatarWrap}
              >
                {shownAvatar ? (
                  <Image source={{ uri: shownAvatar }} style={styles.avatarImg} />
                ) : (
                  <View style={[styles.avatarImg, styles.avatarFallback, { backgroundColor: colors.accent }]}>
                    <Text style={styles.avatarLetter}>{name.charAt(0).toUpperCase()}</Text>
                  </View>
                )}
                <View style={[styles.camBtn, { backgroundColor: colors.ink, borderColor: colors.surface }]}>
                  <Camera size={11} color={colors.surface} />
                </View>
              </Pressable>

              <View style={styles.idMeta}>
                <Text style={[styles.nameText, { color: colors.ink }]} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={[styles.handleText, { color: colors.muted }]} numberOfLines={1}>
                  @{user?.username}
                </Text>
                {avatarFile ? (
                  <Text style={[styles.pendingText, { color: dark ? colors.ink : colors.brandFg }]} numberOfLines={1}>
                    New photo selected. Save to apply.
                  </Text>
                ) : null}
              </View>

              {hasPhoto ? (
                <SoftBtn
                  label="Remove"
                  color={colors.badSolid}
                  style={styles.photoBtn}
                  onPress={() => {
                    setAvatarFile(null);
                    setRemoveAvatar(true);
                  }}
                />
              ) : null}
              {removeAvatar ? (
                <SoftBtn label="Keep photo" style={styles.photoBtn} onPress={() => setRemoveAvatar(false)} />
              ) : null}
            </View>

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
          </Panel>
        </FadeIn>

        {/* Admin tools */}
        {user?.role === 'admin' ? (
          <FadeIn delay={90}>
            <Pressable
              onPress={() => navigate('/admin/users')}
              accessibilityRole="button"
              accessibilityLabel="Open admin tools, manage users"
              style={({ pressed }) => [styles.adminRow, tinted(colors.accent, dark, pressed)]}
            >
              <View style={[styles.edge, { backgroundColor: colors.accent }]} />
              <View style={[styles.headTile, { backgroundColor: colors.accent }]}>
                <ShieldCheck size={17} color="#FFFFFF" />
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
          <Panel style={styles.card}>
            <SectionHead
              icon={UserRound}
              title="Personal details"
              sub="How you appear to others"
              right={
                dirty ? (
                  <View style={[styles.dirtyPill, tinted(colors.accent, dark)]}>
                    <View style={[styles.dirtyDot, { backgroundColor: colors.accent }]} />
                    <Text style={[styles.dirtyText, { color: dark ? colors.ink : colors.brandFg }]}>Unsaved</Text>
                  </View>
                ) : null
              }
            />

            <View style={styles.formGap}>
              {msg.text ? <Alert type={msg.type || 'info'}>{msg.text}</Alert> : null}

              {isGeneral ? (
                <SearchSelect
                  label="College / University"
                  value={form.college}
                  onChange={set('college')}
                  options={collegeOptions}
                  placeholder="Select or add your college…"
                  searchPlaceholder="Type college name…"
                  allowCustom
                  customPrompt="Add college"
                />
              ) : (
                <View style={styles.fieldWrap}>
                  <Text style={[styles.label, { color: colors.body }]}>College</Text>
                  <View style={[styles.lockedRow, well(colors, dark)]}>
                    <View style={[styles.iconTile, { backgroundColor: dark ? DARK.fill : colors.surface }]}>
                      <Building2 size={16} color={colors.muted} />
                    </View>
                    <Text style={[styles.lockedText, { color: colors.body }]} numberOfLines={1}>
                      {user?.college || 'Not set'}
                    </Text>
                    <Lock size={14} color={colors.faint} />
                  </View>
                </View>
              )}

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

              {isGeneral ? (
                <>
                  <SearchSelect
                    label="Degree / Program / Branch"
                    value={form.branch}
                    onChange={set('branch')}
                    options={GENERAL_PROGRAM_OPTIONS}
                    placeholder="Select degree or branch…"
                    searchPlaceholder="Search degree or branch…"
                  />
                  <SearchSelect
                    label="Section / Batch (optional)"
                    value={form.section || 'None'}
                    onChange={set('section')}
                    options={GENERAL_SECTION_OPTIONS}
                    placeholder="No Section / Single Batch"
                    searchPlaceholder="Search section, batch, group…"
                  />
                </>
              ) : (
                <>
                  <View style={styles.fieldWrap}>
                    <Text style={[styles.label, { color: colors.body }]}>Branch</Text>
                    <View style={styles.chipWrap}>
                      {branchOptions.map((b) => (
                        <Chip key={b} label={b} style={styles.chipSm} selected={form.branch === b} onPress={() => set('branch')(b)} />
                      ))}
                    </View>
                  </View>

                  <View style={styles.fieldWrap}>
                    <Text style={[styles.label, { color: colors.body }]}>Section</Text>
                    <View style={styles.sectionRow}>
                      {sectionOptions.map((o) => (
                        <Chip key={o} label={o} flex style={styles.chipSm} selected={form.section === o} onPress={() => set('section')(o)} />
                      ))}
                    </View>
                    <Text style={[styles.hintText, { color: colors.muted }]}>{SECTION_HINT}</Text>
                  </View>
                </>
              )}

              <View style={styles.actions}>
                {dirty ? (
                  <SoftBtn label="Discard" color={colors.muted} disabled={saving} onPress={reset} />
                ) : null}
                <PrimaryBtn
                  label="Save changes"
                  onPress={saveProfile}
                  loading={saving}
                  disabled={!dirty}
                  style={styles.primaryBtn}
                />
              </View>
            </View>
          </Panel>
        </FadeIn>

        {/* Reminders */}
        <FadeIn delay={150}>
          <Panel style={styles.card}>
            <SectionHead
              icon={Bell}
              title="Reminders"
              sub="Choose which local alerts to receive"
            />
            <View style={{ borderTopWidth: HAIR, borderTopColor: dark ? 'rgba(255,255,255,0.08)' : colors.lineSoft, paddingTop: 10, gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.ink }}>10-min pre-class alert</Text>
                  <Text style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>Before each scheduled class</Text>
                </View>
                <Switch
                  value={preClassOn}
                  onValueChange={(next) => {
                    setPreClassOn(next);
                    setPreClassRemindersEnabled(next, user?.activeSetupId);
                  }}
                  accessibilityLabel="10-min pre-class alert"
                  trackColor={{ false: colors.line, true: colors.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.ink }}>8:30 PM unmarked nudge</Text>
                  <Text style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>If any class today is still pending</Text>
                </View>
                <Switch
                  value={eveningNudgeOn}
                  onValueChange={(next) => {
                    setEveningNudgeOn(next);
                    setEveningNudgeEnabled(next, user?.activeSetupId).finally(refreshNotifDiag);
                  }}
                  accessibilityLabel="8:30 PM unmarked nudge"
                  trackColor={{ false: colors.line, true: colors.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {notifDiag?.supported ? (
                <View style={{ borderTopWidth: HAIR, borderTopColor: dark ? 'rgba(255,255,255,0.08)' : colors.lineSoft, paddingTop: 10, gap: 8 }}>
                  {!notifDiag.authorized ? (
                    <Alert type="warning">
                      Notifications are turned off in Android settings. Enable them to receive class alerts.
                    </Alert>
                  ) : null}

                  {notifDiag.authorized && (!notifDiag.exactAlarm || notifDiag.batteryOptimized) ? (
                    <Text style={{ fontSize: 12, color: colors.muted }}>
                      {!notifDiag.exactAlarm
                        ? 'Tip: Allow "Alarms & reminders" for exact 10-min class alerts.'
                        : 'Tip: Set battery usage to Unrestricted so your phone does not delay alerts.'}
                    </Text>
                  ) : null}

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    {!notifDiag.authorized ? (
                      <Button
                        size="sm"
                        onPress={async () => {
                          await requestNotificationPermission(user?.activeSetupId);
                          await refreshNotifDiag();
                        }}
                      >
                        Enable notifications
                      </Button>
                    ) : null}

                    {notifDiag.authorized && !notifDiag.exactAlarm ? (
                      <Button size="sm" variant="glass" onPress={openExactAlarmSettings}>
                        Allow exact alarms
                      </Button>
                    ) : null}

                    {notifDiag.authorized && notifDiag.batteryOptimized ? (
                      <Button size="sm" variant="glass" onPress={openBatterySettings}>
                        Unrestrict battery
                      </Button>
                    ) : null}

                    <Button
                      size="sm"
                      variant="glass"
                      onPress={async () => {
                        setTestAlertMsg('');
                        const res = await sendTestNotification();
                        if (res.ok) {
                          setTestAlertMsg('Test notification sent!');
                        } else if (res.reason === 'denied') {
                          setTestAlertMsg('Permission denied — tap Enable notifications.');
                        } else {
                          setTestAlertMsg('Could not send test alert on this device.');
                        }
                        refreshNotifDiag();
                      }}
                    >
                      Send test alert
                    </Button>

                    {notifDiag.scheduledCount > 0 ? (
                      <Text style={{ fontSize: 11.5, color: colors.muted }}>
                        {notifDiag.scheduledCount} scheduled
                      </Text>
                    ) : null}
                  </View>

                  {testAlertMsg ? (
                    <Text style={{ fontSize: 12, color: colors.accent, fontWeight: '600' }}>
                      {testAlertMsg}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          </Panel>
        </FadeIn>

        {/* Security */}
        <FadeIn delay={170}>
          <Panel style={styles.card}>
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
                right={chevron(pwOpen)}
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
                              {
                                backgroundColor:
                                  n <= pwStrength.level ? strengthColors[pwStrength.level] : dark ? DARK.line : colors.track,
                              },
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
                  <Req ok={pwLenOk} label="At least 8 characters" />
                  <Req ok={pwMatchOk} label="Both passwords match" />
                </View>
                <View style={styles.actions}>
                  <PrimaryBtn label="Update password" onPress={savePassword} loading={pwSaving} style={styles.primaryBtn} />
                </View>
              </FadeIn>
            ) : null}
          </Panel>
        </FadeIn>

        {/* Danger zone */}
        <FadeIn delay={210}>
          <Panel style={[styles.card, { borderWidth: HAIR, borderColor: alpha(colors.badSolid, 0.4, colors.badLine) }]}>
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
                right={chevron(dangerOpen)}
              />
            </Pressable>

            {dangerOpen ? (
              <FadeIn style={styles.formGap}>
                <Text style={[styles.dangerText, { color: colors.body }]}>
                  Your account is deactivated right away. If you log in again within the grace period, it is
                  restored with your data.
                </Text>
                <SoftBtn
                  icon={Trash2}
                  label="Delete my account"
                  color={colors.badSolid}
                  onPress={() => {
                    setDelStep('confirm');
                    setDelError('');
                    setDelOpen(true);
                  }}
                />
              </FadeIn>
            ) : null}
          </Panel>
        </FadeIn>
      </View>

      <Modal
        open={delOpen}
        onClose={() => delStep !== 'deleting' && setDelOpen(false)}
        title={delStep === 'confirm' ? 'Delete your account?' : 'Deleting your account'}
      >
        {delStep === 'confirm' ? (
          <View style={styles.formGap}>
            <Text style={[styles.dangerText, { color: colors.body }]}>
              Your account (<Text style={{ fontWeight: '700', color: colors.ink }}>@{user?.username}</Text>) will be
              deactivated right away. You can restore it by logging back in within the grace period.
            </Text>
            {delError ? <Alert type="error">{delError}</Alert> : null}
            <View style={styles.btnRow}>
              <Button
                variant="danger"
                onPress={() => {
                  setDelError('');
                  setDelStep('counting');
                }}
              >
                Confirm delete ({DELETE_DELAY_SECONDS}s timer)
              </Button>
              <Button variant="glass" onPress={() => setDelOpen(false)}>
                Cancel
              </Button>
            </View>
          </View>
        ) : (
          <ConfirmDeleteCountdown
            seconds={DELETE_DELAY_SECONDS}
            busy={delStep === 'deleting'}
            itemLabel="my account"
            onStop={() => setDelOpen(false)}
            onComplete={deleteAccount}
          />
        )}
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 24, gap: 8 },
  title: { fontSize: 20, lineHeight: 24, fontWeight: '700', letterSpacing: -0.5, paddingHorizontal: 2 },
  stack: { gap: 8 },

  identityCard: { padding: 12, gap: 10 },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarWrap: { position: 'relative' },
  avatarImg: { width: 56, height: 56, borderRadius: 28 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  camBtn: { position: 'absolute', bottom: -2, right: -2, width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  idMeta: { flex: 1, minWidth: 0 },
  nameText: { fontSize: 16, lineHeight: 20, fontWeight: '700', letterSpacing: -0.3 },
  handleText: { fontSize: 12, marginTop: 1 },
  pendingText: { fontSize: 11, fontWeight: '600', marginTop: 3 },
  photoBtn: { minHeight: 32, paddingHorizontal: 11 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },

  adminRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 8, paddingLeft: 14, paddingRight: 12, borderRadius: 18, overflow: 'hidden' },
  edge: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },

  card: { padding: 14, gap: 10 },
  toggleRow: { minHeight: 40, justifyContent: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  headTile: { width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  headMeta: { flex: 1, minWidth: 0 },
  secHeading: { fontSize: 14.5, fontWeight: '700', letterSpacing: -0.2 },
  secSub: { fontSize: 11.5, marginTop: 1 },

  dirtyPill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 22, paddingHorizontal: 9, borderRadius: 999 },
  dirtyDot: { width: 6, height: 6, borderRadius: 3 },
  dirtyText: { fontSize: 11, fontWeight: '700' },

  formGap: { gap: 8 },
  fieldWrap: { gap: 4 },
  label: { fontSize: 12, fontWeight: '700' },
  hintText: { fontSize: 12, marginTop: 2 },
  lockedRow: { height: 44, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 12 },
  iconTile: { width: 28, height: 28, borderRadius: 9, marginLeft: 8, alignItems: 'center', justifyContent: 'center' },
  lockedText: { flex: 1, fontSize: 14 },

  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipSm: { minHeight: 36, minWidth: 46, paddingHorizontal: 12, borderRadius: 12 },
  sectionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },

  actions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  primaryBtn: { flex: 1, minHeight: 44 },

  eyeBtn: { position: 'absolute', right: 4, height: 40, paddingHorizontal: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  eyeText: { fontSize: 13, fontWeight: '700' },

  strengthWrap: { marginTop: 6, gap: 3 },
  strengthBars: { flexDirection: 'row', gap: 6 },
  strengthBar: { flex: 1, height: 4, borderRadius: 999 },
  reqs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },

  dangerText: { fontSize: 13, lineHeight: 19 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
});

export default Profile;