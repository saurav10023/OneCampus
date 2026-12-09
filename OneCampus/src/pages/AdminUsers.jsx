import React, { useCallback, useEffect, useState } from 'react';
import { Alert as RNAlert, Image, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  KeyRound,
  LogOut,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { Navigate } from '@/lib/router';
import { adminUsersApi, errMsg } from '@/api/endpoints';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Field,
  Modal,
  PageHeader,
  fmtDate,
} from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const ROLES = ['student', 'cr', 'moderator', 'admin'];
const roleLabel = { student: 'Student', cr: 'CR', moderator: 'Moderator', admin: 'Admin' };
const PAGE_SIZE = 20;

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

const AdminUsers = () => {
  const { user: me } = useAuth();
  const { colors } = useThemeTokens();

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState({ type: '', text: '' });

  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [deleted, setDeleted] = useState(false);
  const [page, setPage] = useState(1);

  const [busy, setBusy] = useState('');
  const [resetFor, setResetFor] = useState(null);
  const [customPw, setCustomPw] = useState('');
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

  if (me && me.role !== 'admin') return <Navigate to="/" replace />;

  const refresh = () => {
    loadUsers();
    loadStats();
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

  const restore = (u) =>
    run(`restore-${u.username}`, () => adminUsersApi.restore(u.username), 'Account restored.');

  const openReset = (u) => {
    setResetFor(u);
    setCustomPw('');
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
        ['Total users', stats.total],
        ['Active', stats.active],
        ['Inactive', stats.inactive],
        ['New this week', stats.newThisWeek],
        ['Pending deletion', stats.pendingDeletion],
      ]
    : [];

  return (
    <View style={styles.page}>
      <PageHeader
        title="Manage users"
        subtitle="Search accounts, change roles, reset passwords and control access."
      />

      <View style={{ gap: 14 }}>
        {stats ? (
          <View style={styles.statsGrid}>
            {statCards.map(([label, value]) => (
              <Card key={label} style={styles.statCard}>
                <Text style={[styles.statLabel, { color: colors.muted }]}>{label}</Text>
                <Text style={[styles.statValue, { color: colors.ink }]}>{value}</Text>
              </Card>
            ))}
          </View>
        ) : null}

        <Card style={styles.mainCard}>
          <View style={{ gap: 10 }}>
            <View
              style={[
                styles.searchBox,
                { backgroundColor: colors.surface, borderColor: colors.line },
              ]}
            >
              <Search size={16} color={colors.faint} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search name, username, mobile, email or roll no"
                placeholderTextColor={colors.faint}
                style={[styles.searchInput, { color: colors.ink }]}
              />
            </View>

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Field
                  as="select"
                  value={role}
                  onChangeText={(v) => {
                    setRole(v);
                    setPage(1);
                  }}
                >
                  <option value="">All roles</option>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {roleLabel[r]}
                    </option>
                  ))}
                </Field>
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  as="select"
                  value={status}
                  onChangeText={(v) => {
                    setStatus(v);
                    setPage(1);
                  }}
                >
                  <option value="">Any status</option>
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </Field>
              </View>
            </View>

            <Checkbox
              checked={deleted}
              onChange={(v) => {
                setDeleted(v);
                setPage(1);
              }}
              label="Pending deletion"
            />
          </View>

          {flash.text ? <Alert type={flash.type || 'info'}>{flash.text}</Alert> : null}

          {loading ? (
            <View style={{ gap: 8 }}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.skelRow, { backgroundColor: colors.lineSoft }]} />
              ))}
            </View>
          ) : users.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: colors.inset }]}>
              <Text style={{ color: colors.muted, fontSize: 14 }}>No users found.</Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {users.map((u) => {
                const self = u.username === me?.username;
                const protectedAdmin = u.role === 'admin' && !self;
                const rowBusy = busy.endsWith(`-${u.username}`);

                return (
                  <View
                    key={u._id || u.username}
                    style={[
                      styles.userRow,
                      { backgroundColor: colors.inset, borderColor: colors.lineSoft },
                    ]}
                  >
                    <View style={styles.userTop}>
                      {typeof u.avatar === 'string' && u.avatar ? (
                        <Image source={{ uri: u.avatar }} style={styles.avatarImg} />
                      ) : (
                        <View style={[styles.avatarFallback, { backgroundColor: colors.accent }]}>
                          <Text style={styles.avatarLetter}>
                            {(u.fullName || u.username || '?').charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.userName, { color: colors.ink }]} numberOfLines={1}>
                          {u.fullName}
                          {self ? ' (you)' : ''}
                        </Text>
                        <Text style={[styles.userMeta, { color: colors.muted }]} numberOfLines={1}>
                          @{u.username} · {u.mobile}
                        </Text>
                        <Text style={[styles.userMeta, { color: colors.muted }]}>
                          {[u.branch, u.section, u.rollNo].filter(Boolean).join(' · ')}
                          {u.lastLoginAt ? ` · Last login ${fmtDate(u.lastLoginAt)}` : ' · Never logged in'}
                        </Text>
                      </View>
                      {u.isDeleted ? (
                        <Badge tone="red">
                          Deleted {u.deletedAt ? fmtDate(u.deletedAt) : ''}
                        </Badge>
                      ) : u.isActive ? (
                        <Badge tone="green">Active</Badge>
                      ) : (
                        <Badge>Inactive</Badge>
                      )}
                    </View>

                    {(u.scheduleRoles || []).length > 0 ? (
                      <View style={styles.badges}>
                        {u.scheduleRoles.map((r) => (
                          <Badge key={r._id} tone={isActiveRole(r) ? 'brand' : 'amber'}>
                            {scheduleRoleText(r)}
                          </Badge>
                        ))}
                      </View>
                    ) : null}

                    <View style={styles.userControls}>
                      {u.isDeleted || self ? (
                        <Badge tone="brand">{roleLabel[u.role]}</Badge>
                      ) : (
                        <View style={{ minWidth: 130 }}>
                          <Field
                            as="select"
                            value={u.role}
                            disabled={rowBusy}
                            onChangeText={(next) => changeRole(u, next)}
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {roleLabel[r]}
                              </option>
                            ))}
                          </Field>
                        </View>
                      )}

                      <View style={styles.actionBtns}>
                        {u.isDeleted ? (
                          <Button variant="glass" size="sm" loading={rowBusy} onPress={() => restore(u)}>
                            <RotateCcw size={14} color={colors.ink} />
                            <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600' }}>
                              Restore
                            </Text>
                          </Button>
                        ) : !self && !protectedAdmin ? (
                          <>
                            <Button
                              variant="glass"
                              size="sm"
                              disabled={rowBusy}
                              onPress={() => openReset(u)}
                            >
                              <KeyRound size={14} color={colors.ink} />
                            </Button>
                            <Button
                              variant="glass"
                              size="sm"
                              disabled={rowBusy}
                              onPress={() => forceLogout(u)}
                            >
                              <LogOut size={14} color={colors.ink} />
                            </Button>
                            <Button
                              variant={u.isActive ? 'danger' : 'glass'}
                              size="sm"
                              disabled={rowBusy}
                              onPress={() => toggleActive(u)}
                            >
                              {u.isActive ? (
                                <UserX size={14} color="#FFFFFF" />
                              ) : (
                                <UserCheck size={14} color={colors.ink} />
                              )}
                            </Button>
                          </>
                        ) : null}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          <View style={styles.pager}>
            <Text style={[styles.pagerInfo, { color: colors.muted }]}>
              {pagination.total} user{pagination.total === 1 ? '' : 's'} · page {pagination.page} of{' '}
              {pagination.totalPages}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                variant="glass"
                size="sm"
                disabled={page <= 1 || loading}
                onPress={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                variant="glass"
                size="sm"
                disabled={page >= pagination.totalPages || loading}
                onPress={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </View>
          </View>
        </Card>
      </View>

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
                <View style={[styles.pwBox, { backgroundColor: colors.inset }]}>
                  <Text selectable style={[styles.pwCode, { color: colors.ink }]}>
                    {resetResult.temporaryPassword}
                  </Text>
                </View>
              </>
            ) : (
              <Alert type="success">
                Password updated. The user has been signed out everywhere.
              </Alert>
            )}
            <Button onClick={closeReset}>Done</Button>
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            <Text style={[styles.modalBody, { color: colors.body }]}>
              Leave the field empty to generate a random temporary password. The user is signed out on all devices.
            </Text>
            {resetError ? <Alert type="error">{resetError}</Alert> : null}
            <Field
              label="New password (optional)"
              value={customPw}
              onChangeText={setCustomPw}
              placeholder="Auto-generate"
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button loading={busy.startsWith('reset-')} onPress={submitReset}>
                <ShieldCheck size={15} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Reset password</Text>
              </Button>
              <Button variant="glass" disabled={busy.startsWith('reset-')} onPress={closeReset}>
                Cancel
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
    paddingHorizontal: 14,
    paddingVertical: 20,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statCard: {
    minWidth: '47%',
    flex: 1,
    padding: 14,
  },
  statLabel: {
    fontSize: 12,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '700',
    marginTop: 4,
  },
  mainCard: {
    padding: 16,
    gap: 14,
  },
  searchBox: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  skelRow: {
    height: 76,
    borderRadius: 12,
  },
  emptyBox: {
    borderRadius: 12,
    paddingVertical: 32,
    alignItems: 'center',
  },
  userRow: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  userTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  avatarImg: {
    width: 38,
    height: 38,
    borderRadius: 999,
  },
  avatarFallback: {
    width: 38,
    height: 38,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  userName: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  userMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  userControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  actionBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  pager: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 4,
  },
  pagerInfo: {
    fontSize: 13,
  },
  pwBox: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  pwCode: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 1,
  },
  modalBody: {
    fontSize: 14,
    lineHeight: 20,
  },
});

export default AdminUsers;
