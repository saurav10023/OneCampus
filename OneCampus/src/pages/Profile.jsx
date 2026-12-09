import React, { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { Camera, GraduationCap, ShieldCheck, Trash2 } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from '@/lib/router';
import { changePassword } from '@/api/axios';
import { profileApi, errMsg } from '@/api/endpoints';
import { Alert, Badge, Button, Card, Field, Modal, PageHeader, fmtDate } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const FIELDS = [
  { name: 'fullName', label: 'Full name', type: 'text', placeholder: 'Your name', required: true },
  { name: 'username', label: 'Username', type: 'text', placeholder: 'yourname', required: true },
  { name: 'mobile', label: 'Mobile number', type: 'tel', placeholder: '9876543210', required: true, hint: '10-digit Indian mobile number' },
  { name: 'email', label: 'Email', type: 'email', placeholder: 'you@college.edu' },
  { name: 'branch', label: 'Branch', type: 'text', placeholder: 'CSE' },
  { name: 'section', label: 'Section', type: 'text', placeholder: 'A' },
  { name: 'rollNo', label: 'Roll number', type: 'text', placeholder: '2023UGCS001' },
];

const fromUser = (u) =>
  Object.fromEntries(FIELDS.map((f) => [f.name, u?.[f.name] != null ? String(u[f.name]) : '']));

const avatarOf = (u) => (typeof u?.avatar === 'string' ? u.avatar : u?.avatar?.url) || '';

const roleLabel = {
  student: 'Student',
  cr: 'Class Representative',
  moderator: 'Moderator',
  admin: 'Admin',
};

const Profile = () => {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const { colors } = useThemeTokens();

  const base = useMemo(() => fromUser(user), [user]);
  const [form, setForm] = useState(base);
  const [avatarFile, setAvatarFile] = useState(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  useEffect(() => {
    setForm(base);
  }, [base]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const changes = useMemo(() => {
    const out = {};
    FIELDS.forEach(({ name }) => {
      const v = (form[name] || '').trim();
      if (v !== base[name]) out[name] = v;
    });
    return out;
  }, [form, base]);

  const dirty = Object.keys(changes).length > 0 || Boolean(avatarFile) || removeAvatar;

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
    setMsg({ type: '', text: '' });
  };

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState({ type: '', text: '' });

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

  return (
    <View style={styles.page}>
      <PageHeader title="Your account" subtitle="Update your details, photo and password." />

      <View style={styles.stack}>
        <Card style={styles.card}>
          <View style={styles.identityRow}>
            <View style={styles.avatarWrap}>
              {shownAvatar ? (
                <Image
                  source={{ uri: shownAvatar }}
                  style={[styles.avatarImg, { borderColor: colors.line }]}
                />
              ) : (
                <View style={[styles.avatarFallback, { backgroundColor: colors.accent }]}>
                  <Text style={styles.avatarLetter}>{name.charAt(0).toUpperCase()}</Text>
                </View>
              )}
              <TouchableOpacity
                onPress={pickFile}
                activeOpacity={0.8}
                accessibilityLabel="Change photo"
                style={[styles.camBtn, { backgroundColor: colors.ink, borderColor: colors.surface }]}
              >
                <Camera size={16} color={colors.surface} />
              </TouchableOpacity>
            </View>

            <View style={styles.identityMeta}>
              <Text style={[styles.nameText, { color: colors.ink }]} numberOfLines={1}>
                {name}
              </Text>
              <Text style={[styles.handleText, { color: colors.muted }]}>@{user?.username}</Text>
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

              {(avatarOf(user) || avatarFile) && !removeAvatar ? (
                <TouchableOpacity
                  onPress={() => {
                    setAvatarFile(null);
                    setRemoveAvatar(true);
                  }}
                  style={styles.photoLink}
                >
                  <Text style={[styles.removePhoto, { color: colors.badFg }]}>Remove photo</Text>
                </TouchableOpacity>
              ) : null}

              {removeAvatar ? (
                <TouchableOpacity onPress={() => setRemoveAvatar(false)} style={styles.photoLink}>
                  <Text style={[styles.keepPhoto, { color: colors.accent }]}>Keep current photo</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </Card>

        {user?.role === 'admin' ? (
          <Card style={styles.card}>
            <View style={styles.adminRow}>
              <View style={styles.adminLeft}>
                <View style={[styles.adminIcon, { backgroundColor: colors.brandBg }]}>
                  <ShieldCheck size={20} color={colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.secHeading, { color: colors.ink }]}>Admin tools</Text>
                  <Text style={[styles.secSub, { color: colors.muted }]}>
                    Search users, change roles, reset passwords and manage account access.
                  </Text>
                </View>
              </View>
              <View style={styles.adminLink}>
                <Button onPress={() => navigate('/admin/users')}>Manage users</Button>
              </View>
            </View>
          </Card>
        ) : null}

        <Card style={styles.card}>
          <Text style={[styles.secHeading, { color: colors.ink }]}>Personal details</Text>
          <Text style={[styles.secSub, { color: colors.muted, marginBottom: 14 }]}>
            Your college cannot be changed here.
          </Text>

          <View style={styles.formGap}>
            {msg.text ? <Alert type={msg.type || 'info'}>{msg.text}</Alert> : null}
            <Field label="College" value={user?.college || ''} disabled readOnly />
            {FIELDS.map((f) => (
              <Field
                key={f.name}
                label={f.label}
                type={f.type}
                placeholder={f.placeholder}
                hint={f.hint}
                value={form[f.name]}
                onChangeText={set(f.name)}
                required={f.required}
              />
            ))}

            <View style={styles.btnRow}>
              <Button onPress={saveProfile} loading={saving} disabled={!dirty}>
                Save changes
              </Button>
              {dirty ? (
                <Button variant="ghost" onPress={reset} disabled={saving}>
                  Discard
                </Button>
              ) : null}
            </View>
          </View>
        </Card>

        <Card style={styles.card}>
          <Text style={[styles.secHeading, { color: colors.ink }]}>Change password</Text>
          <Text style={[styles.secSub, { color: colors.muted, marginBottom: 14 }]}>
            At least 8 characters. Your other devices will be signed out.
          </Text>

          <View style={styles.formGap}>
            {pwMsg.text ? <Alert type={pwMsg.type || 'info'}>{pwMsg.text}</Alert> : null}
            <Field
              label="Current password"
              type="password"
              value={pw.current}
              onChangeText={(v) => setPw({ ...pw, current: v })}
              required
            />
            <Field
              label="New password"
              type="password"
              value={pw.next}
              onChangeText={(v) => setPw({ ...pw, next: v })}
              required
            />
            <Field
              label="Confirm new password"
              type="password"
              value={pw.confirm}
              onChangeText={(v) => setPw({ ...pw, confirm: v })}
              required
            />
            <View style={styles.btnRow}>
              <Button onPress={savePassword} loading={pwSaving}>
                Update password
              </Button>
            </View>
          </View>
        </Card>

        <Card style={[styles.card, { borderColor: colors.badLine }]}>
          <View style={styles.dangerHdr}>
            <Trash2 size={18} color={colors.badFg} />
            <Text style={[styles.secHeading, { color: colors.badFg }]}>Delete account</Text>
          </View>
          <Text style={[styles.secSub, { color: colors.muted, marginBottom: 14 }]}>
            Your account is deactivated right away. If you log in again within the grace period, it is restored with your data.
          </Text>
          <View style={styles.btnRow}>
            <Button
              variant="danger"
              onPress={() => {
                setDelConfirm('');
                setDelError('');
                setDelOpen(true);
              }}
            >
              Delete my account
            </Button>
          </View>
        </Card>
      </View>

      <Modal
        open={delOpen}
        onClose={() => !deleting && setDelOpen(false)}
        title="Delete your account?"
      >
        <View style={styles.formGap}>
          <Text style={[styles.delPrompt, { color: colors.body }]}>
            Type your username <Text style={{ fontWeight: '700', color: colors.ink }}>{user?.username}</Text> to confirm.
          </Text>
          {delError ? <Alert type="error">{delError}</Alert> : null}
          <Field
            value={delConfirm}
            onChangeText={setDelConfirm}
            placeholder={user?.username}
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
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 20,
  },
  stack: {
    gap: 14,
  },
  card: {
    padding: 16,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarWrap: {
    position: 'relative',
    alignSelf: 'flex-start',
  },
  avatarImg: {
    width: 86,
    height: 86,
    borderRadius: 999,
    borderWidth: 1,
  },
  avatarFallback: {
    width: 86,
    height: 86,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: 32,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  camBtn: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityMeta: {
    flex: 1,
    minWidth: 0,
  },
  nameText: {
    fontSize: 20,
    fontWeight: '700',
  },
  handleText: {
    fontSize: 13.5,
    marginTop: 2,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  photoLink: {
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  removePhoto: {
    fontSize: 13,
    fontWeight: '500',
  },
  keepPhoto: {
    fontSize: 13,
    fontWeight: '500',
  },
  adminRow: {
    gap: 12,
  },
  adminLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  adminIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminLink: {
    alignSelf: 'flex-start',
  },
  secHeading: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  secSub: {
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 2,
  },
  formGap: {
    gap: 12,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  dangerHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  delPrompt: {
    fontSize: 14,
    lineHeight: 20,
  },
});

export default Profile;
