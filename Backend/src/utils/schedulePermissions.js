import { normalizeScopePart } from './scopeKey.js';
import { SCHEDULE_ROLE, SCHEDULE_ROLE_STATUS, ROLE_REQUEST_COOLDOWN_HOURS } from './constants.js';

// Pure permission rules for the official schedule. `roles` are one user's ScheduleRole rows,
// and `user` (optional) supplies account-level `role`, `branch`, and `section`.
// Because this app serves ONE college, `collegeKey` never blocks an admin or a same-class CR.

const isActive = (role) => role.status === SCHEDULE_ROLE_STATUS.ACTIVE;
const sameClass = (role, target) =>
  Boolean(role?.branch && role?.section && target?.branch && target?.section) &&
  normalizeScopePart(role.branch) === normalizeScopePart(target.branch) &&
  normalizeScopePart(role.section) === normalizeScopePart(target.section);

const isAccountAdmin = (user) => user?.role === SCHEDULE_ROLE.ADMIN;
const isAccountCrForClass = (user, target) => user?.role === SCHEDULE_ROLE.CR && sameClass(user, target);

// An admin covers all official schedules (whoever created them).
// A CR covers every schedule matching their branch and section (all years/semesters).
// target: { collegeKey?, branch, section }
const canEditSchedule = (roles = [], target = {}, user = null) =>
  isAccountAdmin(user) ||
  isAccountCrForClass(user, target) ||
  roles.some(
    (r) =>
      isActive(r) &&
      (r.role === SCHEDULE_ROLE.ADMIN || (r.role === SCHEDULE_ROLE.CR && sameClass(r, target)))
  );

// Only an admin approves, rejects or revokes roles and reverts anyone's action
const isCollegeAdmin = (roles = [], _collegeKey = null, user = null) =>
  isAccountAdmin(user) || roles.some((r) => isActive(r) && r.role === SCHEDULE_ROLE.ADMIN);

// After a rejection the same user must wait before asking for a role again
const roleRequestCooldown = (lastRejectedAt, now = new Date(), hours = ROLE_REQUEST_COOLDOWN_HOURS) => {
  if (!lastRejectedAt) return { allowed: true, retryAt: null };
  const retryAt = new Date(new Date(lastRejectedAt).getTime() + hours * 60 * 60 * 1000);
  return now >= retryAt ? { allowed: true, retryAt: null } : { allowed: false, retryAt };
};

const hasFreeCrSeat = (activeCrCount, max) => activeCrCount < max;

export { canEditSchedule, isCollegeAdmin, roleRequestCooldown, hasFreeCrSeat };