import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert as RNAlert, Animated, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Clock, KeyRound, LogOut, RefreshCw, RotateCcw, Search,
  ShieldCheck, SlidersHorizontal, Trash2, UserCheck, UserX, Users, X,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Navigate, useNavigate } from '@/lib/router';
import { usePullToRefresh } from '@/ScrollToTop';
import { adminUsersApi, errMsg } from '@/api/endpoints';
import { Alert, Badge, Button, Modal, PageSpinner, fmtDate } from '@/components/Ui';
import { AuthInput, FadeIn } from '@/components/AuthKit';
import { useThemeTokens } from '@/styles/darkTheme';
import * as GlassModule from '@/components/Glass';

/* ---------- Liquid Glass ---------- */
const HAIR = StyleSheet.hairlineWidth;
const DARK = {
  card: '#0D1017', fill: '#0C1018', press: '#141A28', line: 'rgba(255,255,255,0.10)',
  rim: 'rgba(255,255,255,0.18)',
};
const flat = ({ pressed } = {}) => ({
  backgroundColor: pressed ? DARK.press : DARK.fill, borderWidth: 1, borderColor: DARK.line, borderTopColor: 'rgba(255,255,255,0.15)',
});
const alpha = (c, a, fallback) => {
  const m = typeof c === 'string' && /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const tinted = (color, dark, pressed) => ({
  backgroundColor: alpha(color, dark ? (pressed ? 0.22 : 0.14) : pressed ? 0.14 : 0.08, dark ? DARK.press : '#F1F5F9'),
  borderWidth: dark ? 1 : HAIR,
  borderColor: alpha(color, dark ? 0.36 : 0.24, DARK.line),
  ...(dark ? { borderTopColor: alpha(color, 0.48, DARK.rim) } : {}),
});
const neutral = (colors, dark, pressed) =>
  dark ? flat({ pressed }) : { backgroundColor: pressed ? colors.inset : colors.surface, borderWidth: HAIR, borderColor: colors.line };

const GlassCard = GlassModule.default || GlassModule.GlassCard;

const Panel = ({ style, children }) => {
  const { colors, dark } = useThemeTokens();
  const body = (
    <View
      style={[
        !GlassCard && {
          backgroundColor: dark ? DARK.card : colors.surface,
          borderWidth: dark ? 1 : HAIR,
          borderColor: dark ? DARK.line : colors.line,
          ...(dark ? { borderTopColor: DARK.rim } : {}),
        },
        style,
        { borderRadius: 22, overflow: 'hidden' },
        GlassCard && !dark && { backgroundColor: alpha(colors.accent, 0.025, 'transparent') },
      ]}
    >
      {children}
    </View>
  );
  return GlassCard ? <GlassCard radius={22}>{body}</GlassCard> : body;
};

/* ---------- constants ---------- */
const ROLES = ['student', 'cr', 'moderator', 'admin'];
const roleLabel = { student: 'Student', cr: 'CR', moderator: 'Moderator', admin: 'Admin' };
const PAGE_SIZE = 20;
const STATUS = [['', 'Any'], ['true', 'Active'], ['false', 'Inactive']];
const FOLLOW_FILTERS = [['', 'All schedules'], ['true', 'Following official'], ['false', 'Personal only']];
const SCHED_TONE = { published: 'green', draft: 'amber', archived: 'neutral' };
const SCHED_LABEL = { published: 'Live', draft: 'Draft', archived: 'Archived' };

const isActiveRole = (r) => String(r.status).toLowerCase() === 'active';
const scheduleRoleText = (r) => {
  const kind = String(r.role).toLowerCase() === 'cr' ? 'CR' : 'College admin';
  const scope = r.branch && r.section ? ` ${r.branch}-${r.section}` : '';
  return `${kind}${scope}${isActiveRole(r) ? '' : ' (pending)'}`;
};
const confirmAction = (title, message, onPress, destructive) =>
  RNAlert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', style: destructive ? 'destructive' : 'default', onPress },
  ]);

/* ---------- building blocks ---------- */
const Avatar = ({ u, size = 34 }) => {
  const { colors } = useThemeTokens();
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (typeof u.avatar === 'string' && u.avatar) return <Image source={{ uri: u.avatar }} style={box} />;
  return (
    <View style={[box, styles.center, { backgroundColor: alpha(colors.accent, 0.18, colors.brandBg) }]}>
      <Text style={{ color: colors.accent, fontSize: size * 0.4, fontWeight: '800' }}>
        {(u.fullName || u.username || '?').charAt(0).toUpperCase()}
      </Text>
    </View>
  );
};

const Chip = ({ label, on, onPress, icon: Icon }) => {
  const { colors, dark } = useThemeTokens();
  const fg = on ? (dark ? colors.ink : '#FFFFFF') : colors.body;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        styles.chip,
        on ? (dark ? tinted(colors.accent, true, pressed) : { backgroundColor: colors.accent, borderColor: colors.accent, borderWidth: HAIR })
          : neutral(colors, dark, pressed),
      ]}
    >
      {Icon ? <Icon size={12} color={fg} /> : null}
      <Text style={[styles.chipText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

const IconBtn = ({ icon: Icon, label, onPress, disabled, active }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.iconBtn,
        active || !dark ? tinted(colors.accent, dark, pressed) : flat({ pressed }),
        { opacity: disabled ? 0.4 : 1 },
      ]}
    >
      <Icon size={15} color={dark ? colors.ink : colors.accent} />
    </Pressable>
  );
};

const ActionTile = ({ icon: Icon, label, color, onPress, disabled }) => {
  const { colors, dark } = useThemeTokens();
  const c = color || colors.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.action, tinted(c, dark, pressed), { opacity: disabled ? 0.5 : 1 }]}
    >
      <Icon size={17} color={c} />
      <Text style={[styles.actionText, { color: colors.ink }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
};

const Skel = () => {
  const { colors, dark } = useThemeTokens();
  const v = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const step = (toValue) => Animated.timing(v, { toValue, duration: 700, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0.5)]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[styles.skel, neutral(colors, dark), { opacity: v }]} />;
};

/* ---------- screen ---------- */
const AdminUsers = () => {
  const { user: me } = useAuth();
  const navigate = useNavigate();
  const { colors, dark } = useThemeTokens();

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState({ type: '', text: '' });
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [followingOfficial, setFollowingOfficial] = useState('');
  const [deleted, setDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const [busy, setBusy] = useState('');
  const [selected, setSelected] = useState(null);
  const [resetFor, setResetFor] = useState(null);
  const [customPw, setCustomPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [resetResult, setResetResult] = useState(null);
  const [resetError, setResetError] = useState('');
  const usersReqIdRef = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [search]);

  const loadStats = useCallback(async () => {
    try { setStats(await adminUsersApi.stats()); } catch { /* stats optional */ }
  }, []);

  const loadUsers = useCallback(async () => {
    const reqId = ++usersReqIdRef.current;
    setLoading(true);
    try {
      const d = await adminUsersApi.list({
        q: q || undefined,
        role: role || undefined,
        isActive: status || undefined,
        followingOfficial: followingOfficial || undefined,
        isDeleted: deleted ? 'true' : 'false',
        page,
        limit: PAGE_SIZE,
      });
      if (reqId !== usersReqIdRef.current) return;
      setUsers(d.users || []);
      setPagination(d.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      if (reqId !== usersReqIdRef.current) return;
      setFlash({ type: 'error', text: errMsg(err, 'Could not load users') });
    } finally {
      if (reqId === usersReqIdRef.current) setLoading(false);
    }
  }, [q, role, status, followingOfficial, deleted, page]);

  useEffect(() => { loadUsers(); }, [loadUsers]);
  useEffect(() => { loadStats(); }, [loadStats]);

  const refresh = useCallback(async () => { await Promise.all([loadUsers(), loadStats()]); }, [loadUsers, loadStats]);
  usePullToRefresh(refresh);

  if (me && me.role !== 'admin') return <Navigate to="/" replace />;

  const filtered = Boolean(q || role || status || followingOfficial || deleted);
  const filterCount = [role, status, followingOfficial, deleted].filter(Boolean).length;
  const filter = (s = '', d = false) => { setStatus(s); setDeleted(d); setPage(1); };
  const clearFilters = () => { setSearch(''); setQ(''); setRole(''); setFollowingOfficial(''); filter(); };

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

  // Close the sheet, confirm, then run
  const ask = (title, message, key, fn, okText, destructive) => {
    setSelected(null);
    confirmAction(title, message, () => run(key, fn, okText), destructive);
  };
  const changeRole = (u, next) => {
    if (next === u.role) return;
    ask('Change role', `Change ${u.username} from ${roleLabel[u.role]} to ${roleLabel[next]}?`, `role-${u.username}`,
      () => adminUsersApi.setRole(u.username, next), `${u.username} is now ${roleLabel[next]}.`);
  };
  const toggleActive = (u) => {
    const next = !u.isActive;
    ask(next ? 'Activate user' : 'Deactivate user',
      next ? `Activate ${u.username}?` : `Deactivate ${u.username}? They will be signed out everywhere.`,
      `status-${u.username}`, () => adminUsersApi.setStatus(u.username, next),
      next ? 'Account activated.' : 'Account deactivated.', !next);
  };
  const forceLogout = (u) =>
    ask('Force sign out', `Sign ${u.username} out of all devices?`, `logout-${u.username}`,
      () => adminUsersApi.forceLogout(u.username), 'User signed out from all devices.', true);
  const restore = (u) => {
    setSelected(null);
    run(`restore-${u.username}`, () => adminUsersApi.restore(u.username), 'Account restored.');
  };

  const openReset = (u) => {
    setSelected(null); setResetFor(u); setCustomPw(''); setShowPw(false); setResetResult(null); setResetError('');
  };
  const resetting = busy.startsWith('reset-');
  const closeReset = () => {
    if (resetting) return;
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
      setResetResult(await adminUsersApi.resetPassword(resetFor.username, pw || undefined));
      loadUsers();
    } catch (err) {
      setResetError(errMsg(err, 'Could not reset the password'));
    } finally {
      setBusy('');
    }
  };

  const cells = stats
    ? [
        { label: 'All', value: stats.total, on: !filtered, onPress: clearFilters },
        { label: 'Active', value: stats.active, on: status === 'true' && !deleted, onPress: () => filter('true') },
        { label: 'Inactive', value: stats.inactive, on: status === 'false' && !deleted, onPress: () => filter('false') },
        { label: 'New', value: stats.newThisWeek },
        { label: 'Deleting', value: stats.pendingDeletion, on: deleted, onPress: () => filter('', true) },
      ]
    : [];

  const selProtected = selected && selected.role === 'admin' && selected.username !== me?.username;
  const selBusy = selected && busy.endsWith(`-${selected.username}`);
  const divider = dark ? DARK.line : colors.lineSoft;

  return (
    <View style={styles.page}>
      <FadeIn>
        <Panel style={styles.top}>
          <View style={styles.row}>
            <Text style={[styles.title, { color: colors.ink }]}>Users</Text>
            <View style={[styles.search, neutral(colors, dark)]}>
              <Search size={14} color={colors.faint} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Name, mobile, email, roll"
                placeholderTextColor={colors.faint}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={[styles.input, { color: colors.ink }]}
              />
              {search ? (
                <Pressable onPress={() => setSearch('')} hitSlop={10} accessibilityLabel="Clear search">
                  <X size={14} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>
            <View>
              <IconBtn icon={SlidersHorizontal} label="Filters" active={showFilters || filterCount > 0} onPress={() => setShowFilters((v) => !v)} />
              {filterCount ? <View style={[styles.badgeDot, { backgroundColor: colors.accent }]} /> : null}
            </View>
            <IconBtn icon={RefreshCw} label="Refresh users" onPress={refresh} />
          </View>

          {stats ? (
            <View style={styles.statRow}>
              {cells.map((c) => (
                <Pressable
                  key={c.label}
                  onPress={c.onPress}
                  disabled={!c.onPress}
                  accessibilityLabel={`${c.label}: ${c.value}`}
                  style={[styles.stat, c.on ? tinted(colors.accent, dark) : neutral(colors, dark)]}
                >
                  <Text style={[styles.statValue, { color: c.on && !dark ? colors.accent : colors.ink }]}>{c.value}</Text>
                  <Text style={[styles.statLabel, { color: colors.muted }]} numberOfLines={1}>{c.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {showFilters ? (
            <View style={[styles.filters, { borderTopColor: divider }]}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {['', ...ROLES].map((r) => (
                  <Chip key={r || 'all'} label={r ? roleLabel[r] : 'All roles'} on={role === r} onPress={() => { setRole(r); setPage(1); }} />
                ))}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {STATUS.map(([value, label]) => (
                  <Chip key={label} label={label} on={status === value} onPress={() => { setStatus(value); setPage(1); }} />
                ))}
                <Chip label="Pending deletion" icon={Trash2} on={deleted} onPress={() => { setDeleted((d) => !d); setPage(1); }} />
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {FOLLOW_FILTERS.map(([value, label]) => (
                  <Chip key={label} label={label} on={followingOfficial === value} onPress={() => { setFollowingOfficial(value); setPage(1); }} />
                ))}
              </ScrollView>
            </View>
          ) : null}
        </Panel>
      </FadeIn>

      {flash.text ? <Alert type={flash.type || 'info'}>{flash.text}</Alert> : null}

      <View style={[styles.row, styles.between]}>
        <Text style={[styles.meta, { color: colors.muted }]}>
          {pagination.total} user{pagination.total === 1 ? '' : 's'}{filtered ? ' found' : ''}
        </Text>
        {filtered ? (
          <Pressable onPress={clearFilters} hitSlop={10}>
            <Text style={[styles.link, { color: colors.accent }]}>Clear filters</Text>
          </Pressable>
        ) : null}
      </View>

      {loading ? (
        <PageSpinner compact label="Loading accounts" sub="Fetching user accounts and stats…">
          <View style={styles.list}>{[0, 1, 2, 3].map((i) => <Skel key={i} />)}</View>
        </PageSpinner>
      ) : users.length === 0 ? (
        <View style={[styles.empty, neutral(colors, dark)]}>
          <Users size={20} color={colors.accent} />
          <Text style={[styles.name, { color: colors.ink }]}>No users found</Text>
          <Text style={[styles.meta, { color: colors.muted }]}>
            {filtered ? 'Try a different search or clear your filters.' : 'Accounts will show up here.'}
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {users.map((u) => {
            const self = u.username === me?.username;
            const rowBusy = busy.endsWith(`-${u.username}`);
            const state = u.isDeleted ? colors.badSolid : u.isActive ? colors.okSolid : colors.muted;
            const sched = u.currentOfficialSchedule || null;
            const followedList = Array.isArray(u.followedOfficialSchedules) ? u.followedOfficialSchedules : [];
            const extraFollowed = sched ? followedList.filter((f) => f.setupId !== sched.setupId) : followedList;
            const info = [
              u.branch, u.section, u.rollNo,
              u.isDeleted ? `Deleted ${u.deletedAt ? fmtDate(u.deletedAt) : ''}` : u.isActive ? null : 'Inactive',
              u.lastLoginAt ? `Seen ${fmtDate(u.lastLoginAt)}` : 'Never logged in',
            ].filter(Boolean).join(' · ');
            return (
              <Pressable
                key={u._id || u.username}
                onPress={() => setSelected(u)}
                disabled={self || rowBusy}
                accessibilityLabel={self ? undefined : `Manage ${u.fullName || u.username}`}
                style={({ pressed }) => [styles.userRow, neutral(colors, dark, pressed), { opacity: rowBusy ? 0.5 : 1 }]}
              >
                <View>
                  <Avatar u={u} />
                  <View style={[styles.statusDot, { backgroundColor: state, borderColor: dark ? '#111111' : colors.surface }]} />
                </View>
                <View style={styles.flex}>
                  <View style={styles.row}>
                    <Text style={[styles.name, styles.shrink, { color: colors.ink }]} numberOfLines={1}>
                      {u.fullName}{self ? ' (you)' : ''}
                    </Text>
                    {u.role !== 'student' ? <Badge tone="brand">{roleLabel[u.role]}</Badge> : null}
                  </View>
                  <Text style={[styles.meta, { color: colors.body }]} numberOfLines={1}>@{u.username} · {u.mobile}</Text>
                  <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={1}>{info}</Text>
                  {u.scheduleRoles?.length ? (
                    <View style={styles.badges}>
                      {u.scheduleRoles.map((r) => (
                        <Badge key={r._id} tone={isActiveRole(r) ? 'brand' : 'amber'}>{scheduleRoleText(r)}</Badge>
                      ))}
                    </View>
                  ) : null}
                  {sched ? (
                    <View style={[styles.schedCard, neutral(colors, dark)]}>
                      <View style={styles.row}>
                        <CalendarClock size={12} color={colors.accent} />
                        <Pressable
                          onPress={() => navigate(`/cr-studio/${sched.scheduleId}`)}
                          hitSlop={4}
                          style={styles.flex}
                        >
                          <Text style={[styles.schedTitle, { color: colors.accent }]} numberOfLines={1}>
                            {[sched.branch, sched.section && `Sec ${sched.section}`].filter(Boolean).join(' ') || 'Official schedule'}
                            {sched.semesterLabel ? ` · ${sched.semesterLabel}` : ''}
                          </Text>
                        </Pressable>
                        <Badge tone={SCHED_TONE[sched.status] || 'neutral'}>{SCHED_LABEL[sched.status] || sched.status}</Badge>
                        {sched.inSync ? (
                          <Badge tone="green">Synced</Badge>
                        ) : (
                          <Badge tone="amber">{sched.pendingUpdates} pending · rev {sched.lastSyncedContentRevision ?? 0}</Badge>
                        )}
                      </View>
                      {(sched.groups || []).length > 0 ? (
                        <View style={styles.badges}>
                          {sched.groups.map((g) => (
                            <Badge key={g.key} tone="neutral">{g.label || g.key}</Badge>
                          ))}
                        </View>
                      ) : null}
                      {sched.setupName ? (
                        <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={1}>
                          Active setup: {sched.setupName}
                          {extraFollowed.length > 0 ? ` (+${extraFollowed.length} more followed)` : ''}
                        </Text>
                      ) : null}
                    </View>
                  ) : u.personalSetupsCount > 0 ? (
                    <Text style={[styles.meta, { color: colors.faint }]}>
                      Personal setup ({u.personalSetupsCount}) · Not following official
                    </Text>
                  ) : null}
                </View>
                {self ? null : <ChevronRight size={15} color={colors.faint} />}
              </Pressable>
            );
          })}
        </View>
      )}

      {pagination.totalPages > 1 ? (
        <View style={[styles.row, styles.pager]}>
          <IconBtn icon={ChevronLeft} label="Previous page" disabled={page <= 1 || loading} onPress={() => setPage((p) => p - 1)} />
          <Text style={[styles.meta, { color: colors.muted }]}>{pagination.page} / {pagination.totalPages}</Text>
          <IconBtn icon={ChevronRight} label="Next page" disabled={page >= pagination.totalPages || loading} onPress={() => setPage((p) => p + 1)} />
        </View>
      ) : null}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title="Manage user">
        {selected ? (
          <View style={styles.sheet}>
            <View style={styles.row}>
              <Avatar u={selected} size={40} />
              <View style={styles.flex}>
                <Text style={[styles.name, { color: colors.ink }]} numberOfLines={1}>{selected.fullName}</Text>
                <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={1}>@{selected.username} · {selected.mobile}</Text>
              </View>
              <Badge tone={selected.isDeleted ? 'red' : selected.isActive ? 'green' : undefined}>
                {selected.isDeleted ? 'Deleted' : selected.isActive ? 'Active' : 'Inactive'}
              </Badge>
            </View>

            {selected.currentOfficialSchedule || (selected.followedOfficialSchedules || []).length > 0 ? (
              <View style={[styles.followedBox, neutral(colors, dark)]}>
                <Text style={[styles.statLabel, { color: colors.muted }]}>Official schedule sync</Text>
                {(selected.followedOfficialSchedules?.length
                  ? selected.followedOfficialSchedules
                  : [selected.currentOfficialSchedule]
                ).filter(Boolean).map((fs) => (
                  <Pressable
                    key={fs.setupId || fs.scheduleId}
                    onPress={() => {
                      setSelected(null);
                      navigate(`/cr-studio/${fs.scheduleId}`);
                    }}
                    style={styles.row}
                  >
                    <CalendarClock size={13} color={colors.accent} />
                    <Text style={[styles.schedTitle, styles.flex, { color: colors.accent }]} numberOfLines={1}>
                      {[fs.branch, fs.section && `Sec ${fs.section}`, fs.semesterLabel].filter(Boolean).join(' · ')} ({fs.setupName})
                    </Text>
                    {fs.inSync ? (
                      <CheckCircle2 size={13} color={colors.okSolid} />
                    ) : (
                      <Clock size={13} color={colors.warnSolid} />
                    )}
                  </Pressable>
                ))}
              </View>
            ) : null}

            {selected.isDeleted ? (
              <View style={styles.row}>
                <ActionTile icon={RotateCcw} label="Restore account" onPress={() => restore(selected)} disabled={selBusy} />
              </View>
            ) : (
              <>
                <View style={styles.badges}>
                  {ROLES.map((r) => (
                    <Chip key={r} label={roleLabel[r]} on={selected.role === r} onPress={() => changeRole(selected, r)} />
                  ))}
                </View>
                {selProtected ? (
                  <Text style={[styles.meta, { color: colors.muted }]}>
                    Other admins cannot be reset, signed out or deactivated from here.
                  </Text>
                ) : (
                  <View style={styles.row}>
                    <ActionTile icon={KeyRound} label="Reset password" onPress={() => openReset(selected)} disabled={selBusy} />
                    <ActionTile icon={LogOut} label="Sign out all" color={colors.warnSolid} onPress={() => forceLogout(selected)} disabled={selBusy} />
                    <ActionTile
                      icon={selected.isActive ? UserX : UserCheck}
                      label={selected.isActive ? 'Deactivate' : 'Activate'}
                      color={selected.isActive ? colors.badSolid : colors.okSolid}
                      onPress={() => toggleActive(selected)}
                      disabled={selBusy}
                    />
                  </View>
                )}
              </>
            )}
          </View>
        ) : null}
      </Modal>

      <Modal open={Boolean(resetFor)} onClose={closeReset} title={`Reset password for @${resetFor?.username || ''}`}>
        {resetResult ? (
          <View style={styles.sheet}>
            <Alert type="success">
              {resetResult.temporaryPassword
                ? 'Password reset. Share this temporary password (long-press to copy). It is not shown again.'
                : 'Password updated. The user has been signed out everywhere.'}
            </Alert>
            {resetResult.temporaryPassword ? (
              <View style={[styles.pwBox, neutral(colors, dark)]}>
                <Text selectable style={[styles.pwCode, { color: colors.ink }]}>{resetResult.temporaryPassword}</Text>
              </View>
            ) : null}
            <Button onPress={closeReset} style={styles.btn}>
              <Text style={styles.btnText}>Done</Text>
            </Button>
          </View>
        ) : (
          <View style={styles.sheet}>
            <Text style={[styles.meta, { color: colors.body }]}>
              Leave empty to generate a temporary password. The user is signed out on all devices.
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
              trailing={
                <Pressable onPress={() => setShowPw((s) => !s)} hitSlop={8} style={styles.eye}>
                  <Text style={[styles.link, { color: colors.accent }]}>{showPw ? 'Hide' : 'Show'}</Text>
                </Pressable>
              }
            />
            <View style={styles.row}>
              <Pressable onPress={closeReset} disabled={resetting} style={({ pressed }) => [styles.btn, styles.cancel, neutral(colors, dark, pressed)]}>
                <Text style={[styles.link, { color: colors.ink }]}>Cancel</Text>
              </Pressable>
              <Button loading={resetting} onPress={submitReset} style={[styles.btn, styles.flex]}>
                <ShieldCheck size={14} color="#FFFFFF" />
                <Text style={styles.btnText}>Reset password</Text>
              </Button>
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  between: { justifyContent: 'space-between', paddingHorizontal: 4 },
  center: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  top: { padding: 12, gap: 8 },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4, marginHorizontal: 2 },
  search: { flex: 1, height: 36, borderRadius: 12, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { flex: 1, height: '100%', fontSize: 12.5, paddingVertical: 0 },
  iconBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badgeDot: { position: 'absolute', top: 3, right: 3, width: 7, height: 7, borderRadius: 4 },
  statRow: { flexDirection: 'row', gap: 5 },
  stat: { flex: 1, borderRadius: 14, paddingVertical: 5, alignItems: 'center' },
  statValue: { fontSize: 15, fontWeight: '800' },
  statLabel: { fontSize: 10.5, fontWeight: '600' },
  filters: { borderTopWidth: HAIR, paddingTop: 8, gap: 6 },
  chips: { gap: 6 },
  chip: { height: 28, paddingHorizontal: 11, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 4 },
  chipText: { fontSize: 12, fontWeight: '600' },
  meta: { fontSize: 11.5, lineHeight: 16 },
  link: { fontSize: 12, fontWeight: '700' },
  name: { fontSize: 13.5, fontWeight: '700' },
  list: { gap: 6 },
  skel: { height: 58, borderRadius: 16 },
  empty: { borderRadius: 22, padding: 20, alignItems: 'center', gap: 5 },
  userRow: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusDot: { position: 'absolute', right: -1, bottom: -1, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 3 },
  schedCard: { borderRadius: 12, padding: 8, gap: 4, marginTop: 4 },
  schedTitle: { fontSize: 11.5, fontWeight: '700' },
  followedBox: { borderRadius: 14, padding: 10, gap: 6 },
  pager: { justifyContent: 'center', gap: 14, paddingTop: 2 },
  sheet: { gap: 12 },
  action: { flex: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 4, alignItems: 'center', gap: 4 },
  actionText: { fontSize: 11.5, fontWeight: '600' },
  pwBox: { borderRadius: 12, padding: 12 },
  pwCode: { fontSize: 17, fontWeight: '700', letterSpacing: 1 },
  btn: { height: 40, borderRadius: 12 },
  btnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  cancel: { paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  eye: { position: 'absolute', right: 10 },
});

export default AdminUsers;