import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert as RNAlert,
  Animated,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Navigate } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { adminUsersApi, errMsg } from '@/api/endpoints';
import { Alert, Badge, Button, Card, Modal, PageSpinner, fmtDate } from '@/components/Ui';
import { AuthInput, FadeIn } from '@/components/AuthKit';
import { useThemeTokens } from '@/styles/darkTheme';

const ROLES = ['student', 'cr', 'moderator', 'admin'];
const roleLabel = { student: 'Student', cr: 'CR', moderator: 'Moderator', admin: 'Admin' };
const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: '', label: 'Any' },
  { value: 'true', label: 'Active' },
  { value: 'false', label: 'Inactive' },
];

const isActiveRole = (r) => String(r.status).toLowerCase() === 'active';
const scheduleRoleText = (r) => {
  const kind = String(r.role).toLowerCase() === 'cr' ? 'CR' : 'College admin';
  const scope = r.branch && r.section ? ` ${r.branch}-${r.section}` : '';
  return `${kind}${scope}${isActiveRole(r) ? '' : ' (pending)'}`;
};

const confirmAction = (title, message, onConfirm, destructive = false) => {
  RNAlert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
};

const Avatar = ({ u, size = 42, colors }) =>
  typeof u.avatar === 'string' && u.avatar ? (
    <Image source={{ uri: u.avatar }} style={{ width: size, height: size, borderRadius: size / 2 }} />
  ) : (
    <View
      style={[
        styles.avatarFallback,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.brandBg,
          borderColor: colors.brandRing,
        },
      ]}
    >
      <Text style={[styles.avatarLetter, { color: colors.brandFg, fontSize: size * 0.38 }]}>
        {(u.fullName || u.username || '?').charAt(0).toUpperCase()}
      </Text>
    </View>
  );

const Chip = ({ label, selected, onPress, colors, icon: Icon }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityState={{ selected }}
    style={({ pressed }) => [
      styles.chip,
      selected
        ? { backgroundColor: colors.accent, borderColor: colors.accent }
        : { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
    ]}
  >
    {selected && !Icon ? <Check size={13} color="#FFFFFF" /> : null}
    {Icon ? <Icon size={14} color={selected ? '#FFFFFF' : colors.body} /> : null}
    <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : colors.body }]}>{label}</Text>
  </Pressable>
);

const Skel = ({ colors }) => {
  const v = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View
      style={[styles.skelRow, { backgroundColor: colors.inset, borderColor: colors.lineSoft, opacity: v }]}
    >
      <View style={[styles.skelDot, { backgroundColor: colors.line }]} />
      <View style={{ flex: 1, gap: 8 }}>
        <View style={[styles.skelBar, { width: '55%', backgroundColor: colors.line }]} />
        <View style={[styles.skelBar, { width: '35%', backgroundColor: colors.line }]} />
      </View>
    </Animated.View>
  );
};

const ActionRow = ({ icon: Icon, title, hint, tone, onPress, disabled, colors }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={title}
    style={({ pressed }) => [
      styles.actionRow,
      { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line, opacity: disabled ? 0.5 : 1 },
    ]}
  >
    <View style={[styles.actionTile, { backgroundColor: tone === 'bad' ? colors.inset : colors.brandBg }]}>
      <Icon size={17} color={tone === 'bad' ? colors.badIcon : colors.accent} />
    </View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={[styles.actionTitle, { color: tone === 'bad' ? colors.badFg : colors.ink }]}>{title}</Text>
      {hint ? (
        <Text style={[styles.actionHint, { color: colors.muted }]} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </View>
    <ChevronRight size={17} color={colors.faint} />
  </Pressable>
);

const AdminUsers = () => {
  const { user: me } = useAuth();
  const { colors } = useThemeTokens();

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState({ type: '', text: '' });

  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [deleted, setDeleted] = useState(false);
  const [page, setPage] = useState(1);

  const [busy, setBusy] = useState('');
  const [manageFor, setManageFor] = useState(null);
  const [resetFor, setResetFor] = useState(null);
  const [customPw, setCustomPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [resetResult, setResetResult] = useState(null);
  const [resetError, setResetError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  const loadStats = useCallback(async () => {
    try {
      setStats(await adminUsersApi.stats());
    } catch {
      /* stats optional */
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const d = await adminUsersApi.list({
        q: q || undefined,
        role: role || undefined,
        isActive: status || undefined,
        isDeleted: deleted ? 'true' : 'false',
        page,
        limit: PAGE_SIZE,
      });
      setUsers(d.users || []);
      setPagination(d.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setFlash({ type: 'error', text: errMsg(err, 'Could not load users') });
    } finally {
      setLoading(false);
    }
  }, [q, role, status, deleted, page]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const refresh = useCallback(async () => {
    await Promise.all([loadUsers(), loadStats()]);
  }, [loadUsers, loadStats]);

  usePullToRefresh(refresh);

  if (me && me.role !== 'admin') return <Navigate to="/" replace />;

  const filtered = Boolean(q || role || status || deleted);
  const clearFilters = () => {
    setSearch('');
    setQ('');
    setRole('');
    setStatus('');
    setDeleted(false);
    setPage(1);
  };

  const run = async (key, fn, okText) => {
    setBusy(key);
    setFlash({ type: '', text: '' });
    try {
      await fn();
      setFlash({ type: 'success', text: okText });
      refresh();
    } catch (err) {
      setFlash({ type: 'error', text: errMsg(err, 'Action failed') });
    } finally {
      setBusy('');
    }
  };

  const changeRole = (u, next) => {
    if (next === u.role) return;
    setManageFor(null);
    confirmAction(
      'Change role',
      `Change ${u.username} from ${roleLabel[u.role]} to ${roleLabel[next]}?`,
      () =>
        run(
          `role-${u.username}`,
          () => adminUsersApi.setRole(u.username, next),
          `${u.username} is now ${roleLabel[next]}.`
        )
    );
  };

  const toggleActive = (u) => {
    const next = !u.isActive;
    const text = next
      ? `Activate ${u.username}?`
      : `Deactivate ${u.username}? They will be signed out everywhere.`;
    setManageFor(null);
    confirmAction(
      next ? 'Activate user' : 'Deactivate user',
      text,
      () =>
        run(
          `status-${u.username}`,
          () => adminUsersApi.setStatus(u.username, next),
          next ? 'Account activated.' : 'Account deactivated.'
        ),
      !next
    );
  };

  const forceLogout = (u) => {
    setManageFor(null);
    confirmAction(
      'Force sign out',
      `Sign ${u.username} out of all devices?`,
      () =>
        run(
          `logout-${u.username}`,
          () => adminUsersApi.forceLogout(u.username),
          'User signed out from all devices.'
        ),
      true
    );
  };

  const restore = (u) => {
    setManageFor(null);
    run(`restore-${u.username}`, () => adminUsersApi.restore(u.username), 'Account restored.');
  };

  const openReset = (u) => {
    setManageFor(null);
    setResetFor(u);
    setCustomPw('');
    setShowPw(false);
    setResetResult(null);
    setResetError('');
  };

  const closeReset = () => {
    if (busy.startsWith('reset-')) return;
    setResetFor(null);
    setResetResult(null);
  };

  const submitReset = async () => {
    const pw = customPw.trim();
    if (pw && pw.length < 8) {
      setResetError('Password must be at least 8 characters, or leave it empty to generate one.');
      return;
    }
    setBusy(`reset-${resetFor.username}`);
    setResetError('');
    try {
      const d = await adminUsersApi.resetPassword(resetFor.username, pw || undefined);
      setResetResult(d);
      loadUsers();
    } catch (err) {
      setResetError(errMsg(err, 'Could not reset the password'));
    } finally {
      setBusy('');
    }
  };

  const statCards = stats
    ? [
        { label: 'Total users', value: stats.total, icon: Users, onPress: clearFilters, hero: true },
        { label: 'Active', value: stats.active, icon: UserCheck, onPress: () => { setStatus('true'); setDeleted(false); setPage(1); } },
        { label: 'Inactive', value: stats.inactive, icon: UserX, onPress: () => { setStatus('false'); setDeleted(false); setPage(1); } },
        { label: 'New this week', value: stats.newThisWeek, icon: UserPlus },
        { label: 'Pending deletion', value: stats.pendingDeletion, icon: Clock, onPress: () => { setDeleted(true); setPage(1); } },
      ]
    : [];

  const selected = manageFor;
  const selSelf = selected && selected.username === me?.username;
  const selProtected = selected && selected.role === 'admin' && !selSelf;
  const selBusy = selected && busy.endsWith(`-${selected.username}`);

  const resetEye = (
    <Pressable
      onPress={() => setShowPw((s) => !s)}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={showPw ? 'Hide password' : 'Show password'}
      style={({ pressed }) => [styles.eyeBtn, pressed && { backgroundColor: colors.inset }]}
    >
      <Text style={[styles.eyeText, { color: colors.accent }]}>{showPw ? 'Hide' : 'Show'}</Text>
    </Pressable>
  );

  return (
    <View style={styles.page}>
      <FadeIn>
        <View style={styles.headerRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.title, { color: colors.ink }]}>Manage users</Text>
            <Text style={[styles.subtitle, { color: colors.muted }]}>
              Search accounts, change roles, reset passwords and control access.
            </Text>
          </View>
          <Pressable
            onPress={refresh}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Refresh users"
            style={({ pressed }) => [
              styles.iconBtn,
              { backgroundColor: pressed ? colors.line : colors.inset },
            ]}
          >
            <RefreshCw size={18} color={colors.ink} />
          </Pressable>
        </View>
      </FadeIn>

      <View style={{ gap: 14 }}>
        {stats ? (
          <FadeIn delay={50}>
            <View style={styles.statsGrid}>
              {statCards.map((s) => {
                const Icon = s.icon;
                const body = (
                  <>
                    <View
                      style={[
                        styles.statTile,
                        { backgroundColor: s.hero ? colors.accent : colors.brandBg },
                      ]}
                    >
                      <Icon size={16} color={s.hero ? '#FFFFFF' : colors.accent} />
                    </View>
                    <Text style={[styles.statValue, { color: colors.ink }]}>{s.value}</Text>
                    <Text style={[styles.statLabel, { color: colors.muted }]} numberOfLines={1}>
                      {s.label}
                    </Text>
                  </>
                );
                return s.onPress ? (
                  <Pressable
                    key={s.label}
                    onPress={s.onPress}
                    accessibilityRole="button"
                    accessibilityLabel={`${s.label}: ${s.value}. Tap to filter.`}
                    style={({ pressed }) => [
                      styles.statCard,
                      { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
                    ]}
                  >
                    {body}
                  </Pressable>
                ) : (
                  <View
                    key={s.label}
                    style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.line }]}
                  >
                    {body}
                  </View>
                );
              })}
            </View>
          </FadeIn>
        ) : null}

        <FadeIn delay={100}>
          <Card style={styles.mainCard}>
            {/* Search */}
            <View
              style={[
                styles.searchBox,
                {
                  backgroundColor: colors.surface,
                  borderColor: searchFocused ? colors.accent : colors.line,
                  borderWidth: searchFocused ? 1.5 : StyleSheet.hairlineWidth,
                },
              ]}
            >
              <Search size={17} color={searchFocused ? colors.accent : colors.faint} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder="Search name, username, mobile, email or roll no"
                placeholderTextColor={colors.faint}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={[styles.searchInput, { color: colors.ink }]}
              />
              {search ? (
                <Pressable
                  onPress={() => setSearch('')}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  style={({ pressed }) => [styles.clearBtn, pressed && { backgroundColor: colors.inset }]}
                >
                  <X size={16} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>

            {/* Role filter */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              <Chip label="All roles" selected={role === ''} onPress={() => { setRole(''); setPage(1); }} colors={colors} />
              {ROLES.map((r) => (
                <Chip
                  key={r}
                  label={roleLabel[r]}
                  selected={role === r}
                  onPress={() => { setRole(r); setPage(1); }}
                  colors={colors}
                />
              ))}
            </ScrollView>

            {/* Status + deletion */}
            <View style={styles.filterRow}>
              <View style={[styles.segment, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                {STATUS_OPTIONS.map((o) => {
                  const on = status === o.value;
                  return (
                    <Pressable
                      key={o.label}
                      onPress={() => { setStatus(o.value); setPage(1); }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={({ pressed }) => [
                        styles.segItem,
                        on
                          ? { backgroundColor: colors.surface, borderColor: colors.line }
                          : { backgroundColor: pressed ? colors.line : 'transparent', borderColor: 'transparent' },
                      ]}
                    >
                      <Text style={[styles.segText, { color: on ? colors.ink : colors.muted, fontWeight: on ? '700' : '600' }]}>
                        {o.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Chip
                label="Pending deletion"
                icon={Trash2}
                selected={deleted}
                onPress={() => { setDeleted((d) => !d); setPage(1); }}
                colors={colors}
              />
            </View>

            {flash.text ? <Alert type={flash.type || 'info'}>{flash.text}</Alert> : null}

            <View style={styles.countRow}>
              <Text style={[styles.countText, { color: colors.muted }]}>
                {pagination.total} user{pagination.total === 1 ? '' : 's'}
                {filtered ? ' match your filters' : ''}
              </Text>
              {filtered ? (
                <Pressable onPress={clearFilters} hitSlop={8} accessibilityRole="button">
                  <Text style={[styles.clearLink, { color: colors.accent }]}>Clear filters</Text>
                </Pressable>
              ) : null}
            </View>

            {/* List */}
            {loading ? (
              <PageSpinner compact label="Loading accounts" sub="Fetching user accounts and stats…">
                <View style={{ gap: 8 }}>
                  {[0, 1, 2].map((i) => (
                    <Skel key={i} colors={colors} />
                  ))}
                </View>
              </PageSpinner>
            ) : users.length === 0 ? (
              <View style={[styles.emptyBox, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                <View style={[styles.emptyTile, { backgroundColor: colors.brandBg }]}>
                  <Users size={20} color={colors.accent} />
                </View>
                <Text style={[styles.emptyTitle, { color: colors.ink }]}>No users found</Text>
                <Text style={[styles.emptySub, { color: colors.muted }]}>
                  {filtered ? 'Try a different search or clear your filters.' : 'Accounts will show up here.'}
                </Text>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {users.map((u) => {
                  const self = u.username === me?.username;
                  const rowBusy = busy.endsWith(`-${u.username}`);
                  const meta = [u.branch, u.section, u.rollNo].filter(Boolean).join(' · ');

                  return (
                    <Pressable
                      key={u._id || u.username}
                      onPress={() => (self ? null : setManageFor(u))}
                      disabled={self || rowBusy}
                      accessibilityRole={self ? undefined : 'button'}
                      accessibilityLabel={self ? undefined : `Manage ${u.fullName || u.username}`}
                      style={({ pressed }) => [
                        styles.userRow,
                        {
                          backgroundColor: pressed ? colors.line : colors.inset,
                          borderColor: colors.lineSoft,
                          opacity: rowBusy ? 0.6 : 1,
                        },
                      ]}
                    >
                      <View style={styles.userTop}>
                        <Avatar u={u} colors={colors} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.userName, { color: colors.ink }]} numberOfLines={1}>
                            {u.fullName}
                            {self ? ' (you)' : ''}
                          </Text>
                          <Text style={[styles.userMeta, { color: colors.muted }]} numberOfLines={1}>
                            @{u.username} · {u.mobile}
                          </Text>
                          <Text style={[styles.userMeta, { color: colors.muted }]} numberOfLines={1}>
                            {meta ? `${meta} · ` : ''}
                            {u.lastLoginAt ? `Last login ${fmtDate(u.lastLoginAt)}` : 'Never logged in'}
                          </Text>
                        </View>
                        {self ? <Lock size={16} color={colors.faint} /> : <ChevronRight size={18} color={colors.faint} />}
                      </View>

                      <View style={styles.badges}>
                        <Badge tone="brand">{roleLabel[u.role]}</Badge>
                        {u.isDeleted ? (
                          <Badge tone="red">Deleted {u.deletedAt ? fmtDate(u.deletedAt) : ''}</Badge>
                        ) : u.isActive ? (
                          <Badge tone="green">Active</Badge>
                        ) : (
                          <Badge>Inactive</Badge>
                        )}
                        {(u.scheduleRoles || []).map((r) => (
                          <Badge key={r._id} tone={isActiveRole(r) ? 'brand' : 'amber'}>
                            {scheduleRoleText(r)}
                          </Badge>
                        ))}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Pager */}
            <View style={[styles.pager, { borderTopColor: colors.lineSoft }]}>
              <Pressable
                onPress={() => setPage((p) => p - 1)}
                disabled={page <= 1 || loading}
                accessibilityRole="button"
                accessibilityLabel="Previous page"
                style={({ pressed }) => [
                  styles.pagerBtn,
                  {
                    backgroundColor: pressed ? colors.inset : colors.surface,
                    borderColor: colors.line,
                    opacity: page <= 1 || loading ? 0.45 : 1,
                  },
                ]}
              >
                <ChevronLeft size={18} color={colors.ink} />
              </Pressable>
              <Text style={[styles.pagerInfo, { color: colors.muted }]}>
                Page {pagination.page} of {pagination.totalPages}
              </Text>
              <Pressable
                onPress={() => setPage((p) => p + 1)}
                disabled={page >= pagination.totalPages || loading}
                accessibilityRole="button"
                accessibilityLabel="Next page"
                style={({ pressed }) => [
                  styles.pagerBtn,
                  {
                    backgroundColor: pressed ? colors.inset : colors.surface,
                    borderColor: colors.line,
                    opacity: page >= pagination.totalPages || loading ? 0.45 : 1,
                  },
                ]}
              >
                <ChevronRight size={18} color={colors.ink} />
              </Pressable>
            </View>
          </Card>
        </FadeIn>
      </View>

      {/* Manage sheet */}
      <Modal open={Boolean(selected)} onClose={() => setManageFor(null)} title="Manage user">
        {selected ? (
          <View style={{ gap: 16 }}>
            <View style={[styles.sheetUser, { backgroundColor: colors.inset, borderColor: colors.line }]}>
              <Avatar u={selected} size={46} colors={colors} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.userName, { color: colors.ink }]} numberOfLines={1}>
                  {selected.fullName}
                </Text>
                <Text style={[styles.userMeta, { color: colors.muted }]} numberOfLines={1}>
                  @{selected.username} · {selected.mobile}
                </Text>
              </View>
              {selected.isDeleted ? (
                <Badge tone="red">Deleted</Badge>
              ) : selected.isActive ? (
                <Badge tone="green">Active</Badge>
              ) : (
                <Badge>Inactive</Badge>
              )}
            </View>

            {!selected.isDeleted ? (
              <View style={{ gap: 8 }}>
                <Text style={[styles.sectionLabel, { color: colors.muted }]}>Role</Text>
                <View style={styles.roleWrap}>
                  {ROLES.map((r) => (
                    <Chip
                      key={r}
                      label={roleLabel[r]}
                      selected={selected.role === r}
                      onPress={() => changeRole(selected, r)}
                      colors={colors}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              <Text style={[styles.sectionLabel, { color: colors.muted }]}>Actions</Text>
              {selected.isDeleted ? (
                <ActionRow
                  icon={RotateCcw}
                  title="Restore account"
                  hint="Bring this account back with its data"
                  onPress={() => restore(selected)}
                  disabled={selBusy}
                  colors={colors}
                />
              ) : selProtected ? (
                <Text style={[styles.note, { color: colors.muted }]}>
                  Other admins cannot be reset, signed out or deactivated from here.
                </Text>
              ) : (
                <>
                  <ActionRow
                    icon={KeyRound}
                    title="Reset password"
                    hint="Set a new one or generate a temporary password"
                    onPress={() => openReset(selected)}
                    disabled={selBusy}
                    colors={colors}
                  />
                  <ActionRow
                    icon={LogOut}
                    title="Force sign out"
                    hint="End all their sessions"
                    onPress={() => forceLogout(selected)}
                    disabled={selBusy}
                    colors={colors}
                  />
                  <ActionRow
                    icon={selected.isActive ? UserX : UserCheck}
                    tone={selected.isActive ? 'bad' : undefined}
                    title={selected.isActive ? 'Deactivate account' : 'Activate account'}
                    hint={selected.isActive ? 'They will be signed out everywhere' : 'Let them log in again'}
                    onPress={() => toggleActive(selected)}
                    disabled={selBusy}
                    colors={colors}
                  />
                </>
              )}
            </View>
          </View>
        ) : null}
      </Modal>

      {/* Reset password */}
      <Modal
        open={Boolean(resetFor)}
        onClose={closeReset}
        title={`Reset password for @${resetFor?.username || ''}`}
      >
        {resetResult ? (
          <View style={{ gap: 14 }}>
            {resetResult.temporaryPassword ? (
              <>
                <Alert type="success">
                  Password reset. Share this temporary password with the user (long-press to copy). It is not shown again.
                </Alert>
                <View style={[styles.pwBox, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                  <Text selectable style={[styles.pwCode, { color: colors.ink }]}>
                    {resetResult.temporaryPassword}
                  </Text>
                </View>
              </>
            ) : (
              <Alert type="success">Password updated. The user has been signed out everywhere.</Alert>
            )}
            <Button onPress={closeReset} style={styles.primaryBtn}>
              <Text style={styles.primaryText}>Done</Text>
            </Button>
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            <Text style={[styles.modalBody, { color: colors.body }]}>
              Leave the field empty to generate a random temporary password. The user is signed out on all devices.
            </Text>
            {resetError ? <Alert type="error">{resetError}</Alert> : null}
            <AuthInput
              label="New password"
              optional
              icon={KeyRound}
              value={customPw}
              onChangeText={setCustomPw}
              placeholder="Auto-generate"
              secureTextEntry={!showPw}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={submitReset}
              trailing={resetEye}
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={closeReset}
                disabled={busy.startsWith('reset-')}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
                ]}
              >
                <Text style={[styles.secondaryText, { color: colors.ink }]}>Cancel</Text>
              </Pressable>
              <Button loading={busy.startsWith('reset-')} onPress={submitReset} style={[styles.primaryBtn, { flex: 1 }]}>
                <ShieldCheck size={15} color="#FFFFFF" />
                <Text style={styles.primaryText}>Reset password</Text>
              </Button>
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 16,
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 4 },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { fontSize: 14.5, lineHeight: 21, marginTop: 4 },
  iconBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: {
    minWidth: '47%',
    flex: 1,
    padding: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  statTile: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  statValue: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  statLabel: { fontSize: 12 },

  mainCard: { padding: 14, borderRadius: 20, gap: 14 },
  searchBox: {
    height: 48,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: { flex: 1, height: '100%', fontSize: 14.5 },
  clearBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  chipRow: { gap: 8, paddingRight: 4 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  chipText: { fontSize: 13.5, fontWeight: '600' },

  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  segment: {
    flexDirection: 'row',
    flex: 1,
    minWidth: 190,
    padding: 3,
    gap: 3,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segItem: {
    flex: 1,
    height: 34,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: { fontSize: 13 },

  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countText: { fontSize: 12.5, fontWeight: '500' },
  clearLink: { fontSize: 12.5, fontWeight: '700' },

  skelRow: {
    height: 84,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  skelDot: { width: 42, height: 42, borderRadius: 21 },
  skelBar: { height: 10, borderRadius: 5 },

  emptyBox: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 6,
  },
  emptyTile: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 15.5, fontWeight: '700' },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },

  userRow: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 10 },
  userTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarFallback: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontWeight: '800' },
  userName: { fontSize: 15, fontWeight: '700' },
  userMeta: { fontSize: 12, marginTop: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },

  pager: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  pagerBtn: {
    width: 44,
    height: 40,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagerInfo: { fontSize: 13, fontWeight: '500' },

  sheetUser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  roleWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionTile: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  actionTitle: { fontSize: 14.5, fontWeight: '600' },
  actionHint: { fontSize: 12, marginTop: 1 },
  note: { fontSize: 13, lineHeight: 19 },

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
  pwBox: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 14 },
  pwCode: { fontSize: 18, fontWeight: '700', letterSpacing: 1 },
  modalBody: { fontSize: 14, lineHeight: 20 },
  modalActions: { flexDirection: 'row', gap: 10 },
  primaryBtn: { height: 48, borderRadius: 14 },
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
});

export default AdminUsers;