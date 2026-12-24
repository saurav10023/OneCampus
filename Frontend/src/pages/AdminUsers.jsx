import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { CalendarCheck2, Copy, KeyRound, LogOut, RotateCcw, Search, ShieldCheck, UserCheck, UserX } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { adminUsersApi, errMsg } from "../api/endpoints";
import { Alert, Badge, Button, Card, Field, Modal, PageHeader, fmtDate } from "../components/Ui";

const ROLES = ["student", "cr", "moderator", "admin"];
const roleLabel = { student: "Student", cr: "CR", moderator: "Moderator", admin: "Admin" };
const schedStatusTone = { published: "green", draft: "amber", archived: "neutral" };
const PAGE_SIZE = 20;

// Schedule roles (CR for one branch + section, or college admin) come from the ScheduleRole collection.
const isActiveRole = (r) => String(r.status).toLowerCase() === "active";
const scheduleRoleText = (r) => {
  const kind = String(r.role).toLowerCase() === "cr" ? "CR" : "College admin";
  const scope = r.branch && r.section ? ` ${r.branch}-${r.section}` : "";
  return `${kind}${scope}${isActiveRole(r) ? "" : " (pending)"}`;
};

// Flat theme: white input, hairline border, 12px radius, indigo focus ring.
// 16px text on phones (stops iOS zoom), 14px from sm.
const fieldCls =
  "h-11 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] px-3 text-[16px] sm:text-[14px] text-[color:var(--ink)] outline-none transition-colors " +
  "hover:border-[color:var(--line-strong)] focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/25 disabled:bg-[color:var(--inset)] disabled:opacity-60";

const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

// ---------------------------------------------------------------------------

const AdminUsers = () => {
  const { user: me } = useAuth();

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState({ type: "", text: "" });
  const usersReqIdRef = useRef(0);

  // filters
  const [search, setSearch] = useState("");
  const [q, setQ] = useState(""); // debounced search
  const [role, setRole] = useState("");
  const [status, setStatus] = useState(""); // "", "true", "false"
  const [followingOfficial, setFollowingOfficial] = useState(""); // "", "true", "false"
  const [deleted, setDeleted] = useState(false);
  const [page, setPage] = useState(1);

  // row actions
  const [busy, setBusy] = useState("");
  const [resetFor, setResetFor] = useState(null); // user being reset
  const [customPw, setCustomPw] = useState("");
  const [resetResult, setResetResult] = useState(null); // { username, temporaryPassword? }
  const [resetError, setResetError] = useState("");
  const [copied, setCopied] = useState(false);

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
      /* stats are optional */
    }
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
        isDeleted: deleted ? "true" : "false",
        page,
        limit: PAGE_SIZE,
      });
      if (reqId !== usersReqIdRef.current) return;
      setUsers(d.users || []);
      setPagination(d.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      if (reqId !== usersReqIdRef.current) return;
      setFlash({ type: "error", text: errMsg(err, "Could not load users") });
    } finally {
      if (reqId === usersReqIdRef.current) setLoading(false);
    }
  }, [q, role, status, followingOfficial, deleted, page]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  if (me && me.role !== "admin") return <Navigate to="/" replace />;

  const refresh = () => {
    loadUsers();
    loadStats();
  };

  // Runs one action, shows the result, reloads the list.
  const run = async (key, fn, okText) => {
    setBusy(key);
    setFlash({ type: "", text: "" });
    try {
      await fn();
      setFlash({ type: "success", text: okText });
      refresh();
    } catch (err) {
      setFlash({ type: "error", text: errMsg(err, "Action failed") });
    } finally {
      setBusy("");
    }
  };

  const changeRole = (u, next) => {
    if (next === u.role) return;
    if (!window.confirm(`Change ${u.username} from ${roleLabel[u.role]} to ${roleLabel[next]}?`)) return;
    run(`role-${u.username}`, () => adminUsersApi.setRole(u.username, next), `${u.username} is now ${roleLabel[next]}.`);
  };

  const toggleActive = (u) => {
    const next = !u.isActive;
    const text = next ? `Activate ${u.username}?` : `Deactivate ${u.username}? They will be signed out everywhere.`;
    if (!window.confirm(text)) return;
    run(`status-${u.username}`, () => adminUsersApi.setStatus(u.username, next), next ? "Account activated." : "Account deactivated.");
  };

  const forceLogout = (u) => {
    if (!window.confirm(`Sign ${u.username} out of all devices?`)) return;
    run(`logout-${u.username}`, () => adminUsersApi.forceLogout(u.username), "User signed out from all devices.");
  };

  const restore = (u) =>
    run(`restore-${u.username}`, () => adminUsersApi.restore(u.username), "Account restored.");

  /* ---------------- reset password ---------------- */
  const openReset = (u) => {
    setResetFor(u);
    setCustomPw("");
    setResetResult(null);
    setResetError("");
    setCopied(false);
  };

  const closeReset = () => {
    if (busy.startsWith("reset-")) return;
    setResetFor(null);
    setResetResult(null);
  };

  const submitReset = async () => {
    const pw = customPw.trim();
    if (pw && pw.length < 8) {
      setResetError("Password must be at least 8 characters, or leave it empty to generate one.");
      return;
    }
    setBusy(`reset-${resetFor.username}`);
    setResetError("");
    try {
      const d = await adminUsersApi.resetPassword(resetFor.username, pw || undefined);
      setResetResult(d);
      loadUsers();
    } catch (err) {
      setResetError(errMsg(err, "Could not reset the password"));
    } finally {
      setBusy("");
    }
  };

  /* ---------------- render ---------------- */
  const statCards = stats
    ? [
        ["Total users", stats.total],
        ["Active", stats.active],
        ["Inactive", stats.inactive],
        ["New this week", stats.newThisWeek],
        ["Pending deletion", stats.pendingDeletion],
      ]
    : [];

  return (
    <div className="max-w-6xl xl:max-w-7xl mx-auto px-3 min-[380px]:px-3.5 sm:px-6 py-6 sm:py-10">
      <PageHeader title="Manage users" subtitle="Search accounts, change roles, reset passwords and control access." />

      <div className="space-y-2.5 sm:space-y-4">
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-4">
            {statCards.map(([label, value]) => (
              <Card key={label} className="p-3.5 min-[380px]:p-4 sm:p-5">
                <p className="text-[12.5px] text-[color:var(--muted)]">{label}</p>
                <p className="mt-0.5 text-[24px] font-semibold text-[color:var(--ink)] leading-tight tabular-nums">{value}</p>
              </Card>
            ))}
          </div>
        )}

        <Card className="p-3.5 min-[380px]:p-4 sm:p-5 space-y-4">
          {/* filters */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div className="relative w-full min-w-0 sm:w-auto sm:flex-1 sm:min-w-[220px]">
              <Search className="w-4 h-4 text-[color:var(--faint)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, username, mobile, email or roll no"
                aria-label="Search users"
                className={`${fieldCls} w-full pl-9`}
              />
            </div>
            <select
              value={role}
              onChange={(e) => { setRole(e.target.value); setPage(1); }}
              aria-label="Filter by role"
              className={fieldCls}
            >
              <option value="">All roles</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>{roleLabel[r]}</option>
              ))}
            </select>
            <select
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(1); }}
              aria-label="Filter by status"
              className={fieldCls}
            >
              <option value="">Any status</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
            <select
              value={followingOfficial}
              onChange={(e) => { setFollowingOfficial(e.target.value); setPage(1); }}
              aria-label="Filter by official schedule"
              className={fieldCls}
            >
              <option value="">All schedules</option>
              <option value="true">Following official</option>
              <option value="false">Not following</option>
            </select>
            <label className="flex items-center gap-2 min-h-[44px] sm:min-h-0 text-[14px] text-[color:var(--body)] select-none cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 rounded accent-[#4F46E5] focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1"
                checked={deleted}
                onChange={(e) => { setDeleted(e.target.checked); setPage(1); }}
              />
              Pending deletion
            </label>
          </div>

          <Alert type={flash.type || "info"}>{flash.text}</Alert>

          {/* table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead>
                <tr className="text-[12.5px] text-[color:var(--muted)] border-b border-[color:var(--line-soft)]">
                  <th className="py-2.5 pr-3 font-medium">User</th>
                  <th className="py-2.5 pr-3 font-medium">Class</th>
                  <th className="py-2.5 pr-3 font-medium">Official schedule</th>
                  <th className="py-2.5 pr-3 font-medium">Role</th>
                  <th className="py-2.5 pr-3 font-medium">Status</th>
                  <th className="py-2.5 pr-3 font-medium">Last login</th>
                  <th className="py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const self = u.username === me?.username;
                  const protectedAdmin = u.role === "admin" && !self;
                  const rowBusy = busy.endsWith(`-${u.username}`);
                  return (
                    <tr key={u._id || u.username} className="border-b border-[color:var(--line-soft)] last:border-0 align-middle hover:bg-[color:var(--hover)] transition-colors">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          {typeof u.avatar === "string" && u.avatar ? (
                            <img src={u.avatar} alt="" className="w-9 h-9 rounded-full object-cover" />
                          ) : (
                            <span className="w-9 h-9 rounded-full bg-[#4F46E5] text-white text-[14px] font-semibold flex items-center justify-center uppercase">
                              {(u.fullName || u.username || "?").charAt(0)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-[color:var(--ink)] truncate">{u.fullName}{self && " (you)"}</p>
                            <p className="text-[12.5px] text-[color:var(--muted)] truncate tabular-nums">@{u.username} · {u.mobile}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-[color:var(--body)] whitespace-nowrap">
                        {u.branch} {u.section}
                        {u.rollNo && <span className="block text-[12.5px] text-[color:var(--muted)] tabular-nums">{u.rollNo}</span>}
                      </td>
                      <td className="py-3 pr-3 min-w-[200px]">
                        {(() => {
                          const currentOfficial = u.currentOfficialSchedule;
                          const followed = Array.isArray(u.followedOfficialSchedules) ? u.followedOfficialSchedules : [];
                          const otherFollowed = followed.filter((f) => !f.isCurrent);
                          const currentSetup = u.currentSetup;

                          if (currentOfficial) {
                            const inSync =
                              typeof currentOfficial.inSync === "boolean"
                                ? currentOfficial.inSync
                                : (currentOfficial.lastSyncedContentRevision ?? 0) >= (currentOfficial.contentRevision ?? 0) &&
                                  (currentOfficial.pendingUpdates ?? 0) === 0;
                            return (
                              <div className="space-y-1">
                                <Link
                                  to={`/cr-studio/${currentOfficial.scheduleId}`}
                                  className="inline-flex items-center gap-1.5 font-medium text-[color:var(--accent-soft)] hover:underline whitespace-nowrap"
                                >
                                  <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span>
                                    {currentOfficial.branch} {currentOfficial.section} · {currentOfficial.semesterLabel}
                                  </span>
                                </Link>
                                <div className="flex flex-wrap items-center gap-1">
                                  <Badge tone={schedStatusTone[currentOfficial.status] || "brand"}>
                                    {currentOfficial.status === "archived" ? "Following (Archived)" : "Following"}
                                  </Badge>
                                  <Badge tone={inSync ? "green" : "amber"}>
                                    {inSync
                                      ? "Synced"
                                      : currentOfficial.pendingUpdates > 0
                                        ? `${currentOfficial.pendingUpdates} pending`
                                        : `Rev ${currentOfficial.lastSyncedContentRevision}/${currentOfficial.contentRevision}`}
                                  </Badge>
                                  {currentOfficial.groups?.map((g) => (
                                    <Badge key={g.key} tone="brand">{g.label}</Badge>
                                  ))}
                                </div>
                                <p className="text-[11.5px] text-[color:var(--muted)] truncate max-w-[240px]">
                                  Selected: {currentOfficial.setupName}
                                  {currentOfficial.academicYear ? ` · ${currentOfficial.academicYear}` : ""}
                                </p>
                                {otherFollowed.length > 0 && (
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {otherFollowed.map((f) => (
                                      <Link
                                        key={f.setupId}
                                        to={`/cr-studio/${f.scheduleId}`}
                                        className="inline-flex items-center hover:opacity-80"
                                      >
                                        <Badge tone="neutral">
                                          Also: {f.branch} {f.section} · {f.semesterLabel}
                                        </Badge>
                                      </Link>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          }

                          if (followed.length > 0) {
                            return (
                              <div className="space-y-1">
                                {currentSetup && (
                                  <p className="text-[12px] text-[color:var(--muted)] truncate max-w-[240px]">
                                    Selected: {currentSetup.name} (personal)
                                  </p>
                                )}
                                <div className="flex flex-wrap gap-1">
                                  {followed.map((f) => (
                                    <Link
                                      key={f.setupId}
                                      to={`/cr-studio/${f.scheduleId}`}
                                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[color:var(--accent-soft)] hover:underline"
                                    >
                                      <Badge tone="brand">
                                        {f.branch} {f.section} · {f.semesterLabel}
                                      </Badge>
                                    </Link>
                                  ))}
                                </div>
                              </div>
                            );
                          }

                          if (currentSetup) {
                            return (
                              <div>
                                <p className="text-[12.5px] text-[color:var(--body)] truncate max-w-[220px]">{currentSetup.name}</p>
                                <p className="text-[11.5px] text-[color:var(--muted)]">Personal · not following official</p>
                              </div>
                            );
                          }

                          return <span className="text-[12.5px] text-[color:var(--faint)]">No active setup</span>;
                        })()}
                      </td>
                      <td className="py-3 pr-3">
                        {u.isDeleted || self ? (
                          <Badge tone="brand">{roleLabel[u.role]}</Badge>
                        ) : (
                          <select
                            value={u.role}
                            disabled={rowBusy}
                            onChange={(e) => changeRole(u, e.target.value)}
                            aria-label={`Role for ${u.username}`}
                            className={`${fieldCls} h-9 rounded-lg`}
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>{roleLabel[r]}</option>
                            ))}
                          </select>
                        )}
                        {/* CR / college-admin roles live in ScheduleRole, not in the account role */}
                        {(u.scheduleRoles || []).length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {u.scheduleRoles.map((r) => (
                              <Badge key={r._id} tone={isActiveRole(r) ? "brand" : "amber"}>
                                {scheduleRoleText(r)}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        {u.isDeleted ? (
                          <Badge tone="red">Deleted {u.deletedAt ? fmtDate(u.deletedAt) : ""}</Badge>
                        ) : u.isActive ? (
                          <Badge tone="green">Active</Badge>
                        ) : (
                          <Badge>Inactive</Badge>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-[color:var(--muted)] whitespace-nowrap tabular-nums">
                        {u.lastLoginAt ? fmtDate(u.lastLoginAt) : "Never"}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          {u.isDeleted ? (
                            <Button variant="glass" loading={rowBusy} onClick={() => restore(u)}>
                              <RotateCcw className="w-4 h-4 mr-1" /> Restore
                            </Button>
                          ) : (
                            !self &&
                            !protectedAdmin && (
                              <>
                                <Button variant="glass" disabled={rowBusy} onClick={() => openReset(u)} title="Reset password" aria-label={`Reset password for ${u.username}`}>
                                  <KeyRound className="w-4 h-4" />
                                </Button>
                                <Button variant="glass" disabled={rowBusy} onClick={() => forceLogout(u)} title="Sign out everywhere" aria-label={`Sign ${u.username} out everywhere`}>
                                  <LogOut className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant={u.isActive ? "danger" : "glass"}
                                  disabled={rowBusy}
                                  onClick={() => toggleActive(u)}
                                  title={u.isActive ? "Deactivate" : "Activate"}
                                  aria-label={`${u.isActive ? "Deactivate" : "Activate"} ${u.username}`}
                                >
                                  {u.isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                                </Button>
                              </>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {!loading && users.length === 0 && (
              <div className="mt-2 rounded-xl bg-[color:var(--inset)] py-10 text-center text-[14px] text-[color:var(--muted)]">
                No users found.
              </div>
            )}
            {loading && (
              <div className="mt-2 space-y-2" role="status" aria-label="Loading users">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-14 rounded-xl bg-[color:var(--line-soft)]" />
                ))}
              </div>
            )}
          </div>

          {/* pagination */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <p className="text-[13px] text-[color:var(--muted)] tabular-nums">
              {pagination.total} user{pagination.total === 1 ? "" : "s"} · page {pagination.page} of {pagination.totalPages}
            </p>
            <div className="flex gap-2">
              <Button variant="glass" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button variant="glass" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <Modal open={Boolean(resetFor)} onClose={closeReset} title={`Reset password for @${resetFor?.username || ""}`}>
        {resetResult ? (
          <div className="space-y-4">
            {resetResult.temporaryPassword ? (
              <>
                <Alert type="success">Password reset. Share this temporary password with the user. It is not shown again.</Alert>
                <div className="flex items-center gap-2">
                  <code className="flex-1 rounded-xl bg-[color:var(--inset)] px-3 py-2.5 text-[16px] tracking-wide text-[color:var(--ink)] select-all">
                    {resetResult.temporaryPassword}
                  </code>
                  <Button
                    variant="glass"
                    onClick={async () => setCopied(await copyText(resetResult.temporaryPassword))}
                  >
                    <Copy className="w-4 h-4 mr-1" /> {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
              </>
            ) : (
              <Alert type="success">Password updated. The user has been signed out everywhere.</Alert>
            )}
            <Button onClick={closeReset}>Done</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-[14px] text-[color:var(--body)] leading-relaxed">
              Leave the field empty to generate a random temporary password. The user is signed out on all devices.
            </p>
            <Alert type="error">{resetError}</Alert>
            <Field
              label="New password (optional)"
              type="text"
              value={customPw}
              onChange={(e) => setCustomPw(e.target.value)}
              placeholder="Auto-generate"
              autoComplete="off"
            />
            <div className="flex gap-3">
              <Button loading={busy.startsWith("reset-")} onClick={submitReset}>
                <ShieldCheck className="w-4 h-4 mr-1" /> Reset password
              </Button>
              <Button variant="glass" disabled={busy.startsWith("reset-")} onClick={closeReset}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AdminUsers;