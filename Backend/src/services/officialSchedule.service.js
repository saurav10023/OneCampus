import OfficialSchedule from '../models/Official/officialSchedule.model.js';
import ScheduleSubject from '../models/Official/scheduleSubject.model.js';
import ScheduleRule from '../models/Official/scheduleRule.model.js';
import ScheduleItem from '../models/Official/scheduleItem.model.js';
import SetupOfficialUpdate from '../models/Official/setupOfficialUpdate.model.js';
import Setup from '../models/TimeTable/setup.model.js';
import { User } from '../models/user.model.js';
import ApiError from '../utils/ApiError.js';
import saveOrThrow from '../utils/saveOrThrow.js';
import { normalizeScopePart } from '../utils/scopeKey.js';
import { resolveCollege } from '../utils/colleges.js';
import { parseSemester } from '../utils/semester.js';
import { canEditSchedule, isCollegeAdmin } from '../utils/schedulePermissions.js';
import { canonicalSnapshot } from '../utils/scheduleActions.js';
import { allocateRevision, recordAction } from './scheduleRevision.service.js';
import { loadActiveRoles } from './scheduleRole.service.js';
import { clearSetupCache } from '../middlewares/setup.middleware.js';
import { clearOfficialScheduleCache } from '../utils/officialScheduleCache.js';
import {
  ACTION_OP,
  ACTION_TARGET,
  DEFAULT_COLLEGE,
  GROUP_KIND,
  ITEM_STATUS,
  SCHEDULE_ROLE,
  SCHEDULE_STATUS,
  SETUP_STATUS,
} from '../utils/constants.js';

// Every change below follows the same order, so a failure can be retried:
//   1. take the next revision (one atomic increment, see scheduleRevision.service.js)
//   2. save the change
//   3. write the action log entry
// A crash after step 1 leaves a gap in the revision numbers, which is harmless: sync asks for
// "everything after the revision I last saw".

// Case-insensitive equality for text fields such as branch and section ("CSE" == "cse").
const TEXT_COLLATION = { locale: 'en', strength: 2 };

const dateText = (date) => (date ? date.toISOString().slice(0, 10) : null);

const shapeSchedule = (schedule) => ({
  id: schedule._id,
  college: schedule.college,
  academicYear: schedule.academicYear,
  semesterLabel: schedule.semesterLabel,
  semesterNumber: schedule.semesterNumber ?? null,
  branch: schedule.branch,
  section: schedule.section,
  status: schedule.status,
  contentRevision: schedule.contentRevision,
  semesterStart: dateText(schedule.semesterStart),
  semesterEnd: dateText(schedule.semesterEnd),
  groups: (schedule.groups ?? []).map((g) => ({ key: g.key, label: g.label, kind: g.kind })),
  publishedAt: schedule.publishedAt ?? null,
  createdAt: schedule.createdAt,
  updatedAt: schedule.updatedAt,
});

// createdBy may be a bare id or a populated { _id, fullName, username }.
// `mine` lets the app label a schedule "You" or "Your classmate".
const withOwner = (schedule, viewerId) => {
  const owner = schedule.createdBy;
  const ownerId = owner?._id ?? owner ?? null;
  return {
    createdBy: ownerId,
    createdByName: owner?.fullName || owner?.username || null,
    mine: ownerId ? String(ownerId) === String(viewerId) : false,
  };
};

const duplicateScheduleError = async ({ college, input }) => {
  // Point the CR at the schedule that is already there instead of leaving them stuck
  const existing = await OfficialSchedule.findOne({
    academicYear: input.academicYear,
    semesterNumber: parseSemester(input.semesterLabel),
    branch: input.branch,
    section: input.section,
    status: { $ne: SCHEDULE_STATUS.ARCHIVED },
  })
    .collation(TEXT_COLLATION)
    .select('_id status')
    .lean()
    .catch(() => null);

  const details = existing
    ? [
        `A ${existing.status} schedule for this class already exists. Open it from "Your schedules" in CR Studio.`,
        `existingScheduleId:${existing._id}`,
      ]
    : [];
  return new ApiError(
    409,
    'A live schedule already exists for this college, year, semester, branch and section',
    details
  );
};

// Students attached to a schedule. Setup.officialScheduleId must exist in the Setup schema: an
// unknown field in a query filter can be dropped by Mongoose, which would count every setup.
const assertSetupLink = () => {
  if (!Setup.schema.path('officialScheduleId')) {
    throw new Error('Setup.officialScheduleId is not defined in the Setup schema');
  }
};

// Only live setups count. An archived setup no longer follows the schedule.
const countAttachedStudents = (scheduleId) => {
  assertSetupLink();
  return Setup.countDocuments({ officialScheduleId: scheduleId, status: SETUP_STATUS.ACTIVE });
};

// Attached students for several schedules in one query: Map of scheduleId text to count.
// A schedule nobody has joined is missing from the map, so read it with `?? 0`.
const countStudentsBySchedule = async (scheduleIds) => {
  if (!scheduleIds.length) return new Map();
  assertSetupLink();
  const rows = await Setup.aggregate([
    { $match: { officialScheduleId: { $in: scheduleIds }, status: SETUP_STATUS.ACTIVE } },
    { $group: { _id: '$officialScheduleId', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
};

// Active subjects, weekly classes and calendar items for several schedules, three queries in total.
// Each Map is scheduleId text -> count; read with `?? 0`.
const countContentBySchedule = async (scheduleIds) => {
  const empty = { subjects: new Map(), rules: new Map(), items: new Map() };
  if (!scheduleIds.length) return empty;

  const countOf = async (Model) => {
    const rows = await Model.aggregate([
      { $match: { scheduleId: { $in: scheduleIds }, status: ITEM_STATUS.ACTIVE } },
      { $group: { _id: '$scheduleId', count: { $sum: 1 } } },
    ]);
    return new Map(rows.map((row) => [String(row._id), row.count]));
  };

  try {
    const [subjects, rules, items] = await Promise.all([
      countOf(ScheduleSubject),
      countOf(ScheduleRule),
      countOf(ScheduleItem),
    ]);
    return { subjects, rules, items };
  } catch {
    // The counts are a nicety for the list page; never fail the whole list because of them
    return empty;
  }
};

// Loads a schedule and checks the caller may edit it. Returns the document and the actor that
// goes into the action log (an admin acts as admin, anyone else as CR).
// Access depends only on the caller's role scope (college, branch, section), never on who
// created the schedule, so every CR of a class can open and edit the class's schedules.
const loadEditableSchedule = async ({ user, scheduleId, allowArchived = false }) => {
  const schedule = await OfficialSchedule.findById(scheduleId);
  if (!schedule) throw new ApiError(404, 'Schedule not found');

  const roles = await loadActiveRoles(user._id);
  const target = { collegeKey: schedule.collegeKey, branch: schedule.branch, section: schedule.section };
  if (!canEditSchedule(roles, target, user)) {
    throw new ApiError(403, 'You are not allowed to edit this schedule');
  }
  if (!allowArchived && schedule.status === SCHEDULE_STATUS.ARCHIVED) {
    throw new ApiError(409, 'An archived schedule is read-only');
  }

  const actor = {
    userId: user._id,
    role: isCollegeAdmin(roles, schedule.collegeKey, user) ? SCHEDULE_ROLE.ADMIN : SCHEDULE_ROLE.CR,
  };
  return { schedule, actor };
};

const scheduleTarget = (schedule) => ({ kind: ACTION_TARGET.SCHEDULE, id: schedule._id });

const freshSchedule = async (scheduleId) => shapeSchedule(await OfficialSchedule.findById(scheduleId).lean());

// ---------- Create ----------

// Which college a new schedule belongs to. Canonicalized against known aliases when present so
// two CRs or admins spelling the same college slightly differently land on one canonical college.
const resolveHomeCollege = ({ roles, user, input }) => {
  const sameText = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
  const candidates = roles.filter(
    (r) =>
      r.role === SCHEDULE_ROLE.ADMIN ||
      (r.role === SCHEDULE_ROLE.CR && sameText(r.branch, input.branch) && sameText(r.section, input.section))
  );
  const target = { branch: input.branch, section: input.section };
  if (!candidates.length && !canEditSchedule(roles, target, user)) {
    throw new ApiError(403, 'You can only create a schedule for a class you are the CR of');
  }

  const profileKey = user.college ? normalizeScopePart(user.college) : null;
  const pick = candidates.find((r) => r.collegeKey === profileKey) ?? candidates[0];
  const rawCollege = pick?.college || user.college || DEFAULT_COLLEGE;
  const college = resolveCollege(rawCollege) ?? rawCollege;
  if (!college) throw new ApiError(400, 'Add your college to your profile before creating a schedule');
  return { college, collegeKey: normalizeScopePart(college) };
};

// input (already cleaned by the validator):
//   { academicYear, semesterLabel, branch, section, semesterStart?, semesterEnd?, groups? }
const createSchedule = async ({ user, input }) => {
  if (parseSemester(input.semesterLabel) === null) {
    throw new ApiError(400, `Could not read a semester number from "${input.semesterLabel}". Try "Sem 5".`);
  }

  const roles = await loadActiveRoles(user._id);
  const home = resolveHomeCollege({ roles, user, input });
  const target = { collegeKey: home.collegeKey, branch: input.branch, section: input.section };
  if (!canEditSchedule(roles, target, user)) {
    throw new ApiError(403, 'You can only create a schedule for a class you are the CR of');
  }
  const actor = {
    userId: user._id,
    role: isCollegeAdmin(roles, target.collegeKey, user) ? SCHEDULE_ROLE.ADMIN : SCHEDULE_ROLE.CR,
  };

  let schedule;
  try {
    schedule = new OfficialSchedule({
      college: home.college,
      academicYear: input.academicYear,
      semesterLabel: input.semesterLabel,
      branch: input.branch,
      section: input.section,
      semesterStart: input.semesterStart ?? null,
      semesterEnd: input.semesterEnd ?? null,
      groups: input.groups ?? [],
      status: SCHEDULE_STATUS.DRAFT,
      createdBy: user._id,
    });
    await saveOrThrow(schedule);
  } catch (err) {
    if (err?.code === 11000) throw await duplicateScheduleError({ college: home.college, input });
    throw err;
  }

  try {
    const seq = await allocateRevision(schedule._id);
    await recordAction({
      scheduleId: schedule._id,
      seq,
      target: scheduleTarget(schedule),
      op: ACTION_OP.CREATE,
      before: null,
      after: canonicalSnapshot('schedule', schedule),
      actor,
      summary: `Created the draft schedule for ${schedule.branch} ${schedule.section}, ${schedule.semesterLabel} ${schedule.academicYear}`,
    });
  } catch (err) {
    // Leave nothing half-done, so the request can simply be sent again
    await OfficialSchedule.deleteOne({ _id: schedule._id }).catch(() => {});
    throw err;
  }

  return { schedule: await freshSchedule(schedule._id) };
};

// ---------- Read ----------

// Turns the caller's active roles (and account role) into the visibility scopes of the list:
//   - admin -> every schedule (no college/creator restriction)
//   - CR    -> every schedule of that branch + section, whoever created it, any year or semester
// Roles that cannot be turned into a safe scope are skipped, and repeated scopes are removed.
const buildScopes = (roles, user = null) => {
  if (isCollegeAdmin(roles, null, user)) {
    return [{}];
  }

  const seen = new Set();
  const scopes = [];

  const addClassScope = (branchRaw, sectionRaw) => {
    const branch = typeof branchRaw === 'string' ? branchRaw.trim() : '';
    const section = typeof sectionRaw === 'string' ? sectionRaw.trim() : '';
    // An incomplete CR role must never widen the query to the whole college
    if (!branch || !section) return;
    const scope = { branch, section };
    const id = JSON.stringify(scope);
    if (!seen.has(id)) {
      seen.add(id);
      scopes.push(scope);
    }
  };

  for (const r of roles) {
    if (r.role === SCHEDULE_ROLE.CR) addClassScope(r.branch, r.section);
  }
  if (user?.role === SCHEDULE_ROLE.CR) {
    addClassScope(user.branch, user.section);
  }
  return scopes;
};

// query (already cleaned): { status?, branch?, section?, semester? }
//   semester is the number (5 for "Sem 5"). Archived schedules are hidden unless
//   status=archived is asked for.
// Each row also carries: owner info (createdBy, createdByName, mine), the number of attached
// students, and the number of active subjects, weekly classes and calendar items.
const listSchedules = async ({ user, query = {} }) => {
  const roles = await loadActiveRoles(user._id);
  const scopes = buildScopes(roles, user);
  if (!scopes.length) throw new ApiError(403, 'Only a CR or an admin can manage schedules');

  const filter = { status: query.status ?? { $ne: SCHEDULE_STATUS.ARCHIVED } };
  if (!scopes.some((s) => Object.keys(s).length === 0)) {
    filter.$or = scopes;
  }
  // Optional narrowing by the caller. Never by creator: classmates' schedules always show.
  if (query.branch) filter.branch = query.branch;
  if (query.section) filter.section = query.section;
  if (query.semester) filter.semesterNumber = query.semester;

  let find = OfficialSchedule.find(filter)
    .collation(TEXT_COLLATION)
    .sort({ updatedAt: -1, _id: 1 })
    .limit(100);
  // Show who made each schedule when createdBy points at the user collection
  if (OfficialSchedule.schema.path('createdBy')?.options?.ref) {
    find = find.populate({ path: 'createdBy', select: 'fullName username' });
  }
  const schedules = await find.lean();

  const ids = schedules.map((s) => s._id);
  const [students, content] = await Promise.all([
    query.status === SCHEDULE_STATUS.ARCHIVED ? Promise.resolve(new Map()) : countStudentsBySchedule(ids),
    countContentBySchedule(ids),
  ]);

  return schedules.map((s) => {
    const key = String(s._id);
    return {
      ...shapeSchedule(s),
      ...withOwner(s, user._id),
      students: students.get(key) ?? 0,
      counts: {
        subjects: content.subjects.get(key) ?? 0,
        rules: content.rules.get(key) ?? 0,
        items: content.items.get(key) ?? 0,
      },
    };
  });
};

const getSchedule = async ({ user, scheduleId }) => {
  const { schedule } = await loadEditableSchedule({ user, scheduleId, allowArchived: true });
  const active = { scheduleId: schedule._id, status: ITEM_STATUS.ACTIVE };
  const [subjects, rules, items, students] = await Promise.all([
    ScheduleSubject.countDocuments(active),
    ScheduleRule.countDocuments(active),
    ScheduleItem.countDocuments(active),
    countAttachedStudents(schedule._id),
  ]);
  return {
    schedule: { ...shapeSchedule(schedule), ...withOwner(schedule, user._id) },
    counts: { subjects, rules, items, students },
  };
};

// Students who joined this official schedule (with their selected groups and sync status).
// Never exposes private account fields (mobile, email) or personal attendance numbers.
const MAX_JOINED_STUDENTS = 5000;

const listScheduleStudents = async ({ user, scheduleId }) => {
  const { schedule } = await loadEditableSchedule({ user, scheduleId, allowArchived: true });
  assertSetupLink();

  const setupFilter =
    schedule.status === SCHEDULE_STATUS.ARCHIVED
      ? {
          officialScheduleId: schedule._id,
          $or: [
            { status: SETUP_STATUS.ACTIVE },
            { archivedReason: { $in: ['official_schedule_archived', 'official_schedule_archived_backfill'] } },
          ],
        }
      : { officialScheduleId: schedule._id, status: SETUP_STATUS.ACTIVE };

  const setups = await Setup.find(setupFilter)
    .select('_id ownerId name officialGroups joinedOfficialAt lastSyncedContentRevision status')
    .populate({ path: 'ownerId', select: 'fullName username rollNo branch section avatar isDeleted' })
    .sort({ joinedOfficialAt: -1, _id: 1 })
    .limit(MAX_JOINED_STUDENTS)
    .lean();

  const validSetups = setups.filter((s) => s.ownerId && !s.ownerId.isDeleted);
  const setupIds = validSetups.map((s) => s._id);

  const pendingAgg =
    setupIds.length && schedule.status !== SCHEDULE_STATUS.ARCHIVED
      ? await SetupOfficialUpdate.aggregate([
          { $match: { scheduleId: schedule._id, setupId: { $in: setupIds }, status: 'pending' } },
          { $group: { _id: '$setupId', count: { $sum: 1 } } },
        ])
      : [];
  const pendingMap = new Map(pendingAgg.map((row) => [String(row._id), row.count]));

  const latestRevision = schedule.contentRevision ?? 0;
  const groups = (schedule.groups ?? []).map((g) => ({ key: g.key, label: g.label, kind: g.kind }));
  const groupLabelByKey = new Map(groups.map((g) => [g.key, g.label || g.key]));

  let upToDate = 0;
  let behind = 0;
  const byGroup = Object.fromEntries(groups.map((g) => [g.key, 0]));

  const students = validSetups.map((s) => {
    const owner = s.ownerId;
    const lastSyncedContentRevision = s.lastSyncedContentRevision ?? 0;
    const pendingUpdates = pendingMap.get(String(s._id)) ?? 0;
    const inSync = lastSyncedContentRevision >= latestRevision && pendingUpdates === 0;
    if (inSync) upToDate += 1;
    else behind += 1;

    const studentGroups = (s.officialGroups ?? []).map((key) => {
      if (key in byGroup) byGroup[key] += 1;
      return { key, label: groupLabelByKey.get(key) || key };
    });

    return {
      setupId: s._id,
      setupName: s.name,
      setupStatus: s.status,
      joinedAt: s.joinedOfficialAt ?? null,
      lastSyncedContentRevision,
      inSync,
      pendingUpdates,
      groups: studentGroups,
      student: {
        id: owner._id,
        fullName: owner.fullName,
        username: owner.username,
        rollNo: owner.rollNo ?? null,
        branch: owner.branch,
        section: owner.section,
        avatar: owner.avatar || '',
      },
    };
  });

  return {
    schedule: {
      id: schedule._id,
      status: schedule.status,
      contentRevision: latestRevision,
      groups,
    },
    students,
    count: students.length,
    summary: {
      total: students.length,
      upToDate,
      behind,
      byGroup,
    },
  };
};

// ---------- Update (groups and semester dates) ----------

const normalizeGroups = (groups) =>
  (groups ?? [])
    .map((g) => ({ key: g.key, label: g.label, kind: g.kind ?? GROUP_KIND.LAB }))
    .sort((a, b) => a.key.localeCompare(b.key));

const sameTime = (a, b) => (a ? a.getTime() : null) === (b ? b.getTime() : null);

// A group that active classes or items still use cannot be removed
const assertGroupsNotInUse = async (scheduleId, removedKeys) => {
  if (!removedKeys.length) return;
  const filter = { scheduleId, status: ITEM_STATUS.ACTIVE, group: { $in: removedKeys } };
  const [rules, items] = await Promise.all([
    ScheduleRule.countDocuments(filter),
    ScheduleItem.countDocuments(filter),
  ]);
  if (rules || items) {
    throw new ApiError(409, 'A group that is still used cannot be removed', [
      `Groups in use: ${removedKeys.join(', ')}`,
      `${rules} class(es) and ${items} item(s) still use them. Change or withdraw those first.`,
    ]);
  }
};

// input (already cleaned): { groups?, semesterStart?, semesterEnd? }
// Dates are given together; null clears them. Only a groups change is logged and takes a revision:
// the semester dates are offered once, when a student joins, and are never synced.
const updateSchedule = async ({ user, scheduleId, input }) => {
  const { schedule, actor } = await loadEditableSchedule({ user, scheduleId });
  const before = canonicalSnapshot('schedule', schedule);

  const groupsChanged =
    input.groups !== undefined && JSON.stringify(normalizeGroups(input.groups)) !== JSON.stringify(before.groups);
  const datesChanged =
    input.semesterStart !== undefined &&
    (!sameTime(input.semesterStart, schedule.semesterStart) || !sameTime(input.semesterEnd, schedule.semesterEnd));

  if (!groupsChanged && !datesChanged) {
    return { schedule: shapeSchedule(schedule), changed: false };
  }

  let seq = null;
  if (groupsChanged) {
    const nextKeys = new Set(input.groups.map((g) => g.key));
    const removed = schedule.groups.map((g) => g.key).filter((key) => !nextKeys.has(key));
    await assertGroupsNotInUse(schedule._id, removed);
    schedule.groups = input.groups;
    seq = await allocateRevision(schedule._id);
  }
  if (datesChanged) {
    schedule.semesterStart = input.semesterStart;
    schedule.semesterEnd = input.semesterEnd;
  }
  await saveOrThrow(schedule);
  clearOfficialScheduleCache(schedule._id);

  if (groupsChanged) {
    await recordAction({
      scheduleId: schedule._id,
      seq,
      target: scheduleTarget(schedule),
      op: ACTION_OP.UPDATE,
      before,
      after: canonicalSnapshot('schedule', schedule),
      actor,
      summary: 'Changed the groups',
      note: input.note ?? '',
    });
  }
  return { schedule: await freshSchedule(schedule._id), changed: true };
};

// ---------- Publish, unpublish, archive ----------

// from: the statuses this change may start from.
// guard: an extra check that may throw.
// afterChange: repeatable side effects that run AFTER the schedule status flip saves.
const changeStatus = async ({ user, scheduleId, from, to, op, summary, verb, note, guard, afterChange }) => {
  const { schedule, actor } = await loadEditableSchedule({ user, scheduleId });
  if (!from.includes(schedule.status)) {
    throw new ApiError(409, `This schedule is ${schedule.status}, so it cannot be ${verb}`);
  }
  // Counted BEFORE any cascade, so the action log records how many students were affected
  const students = await countAttachedStudents(schedule._id);
  if (guard) guard({ schedule, students });

  const before = canonicalSnapshot('schedule', schedule);
  const seq = await allocateRevision(schedule._id);
  schedule.status = to;
  await saveOrThrow(schedule);
  clearOfficialScheduleCache(schedule._id);

  if (afterChange) await afterChange({ schedule, students });

  await recordAction({
    scheduleId: schedule._id,
    seq,
    target: scheduleTarget(schedule),
    op,
    before,
    after: canonicalSnapshot('schedule', schedule),
    actor,
    summary,
    note: note ?? '',
    affectedStudents: students,
  });
  return { schedule: await freshSchedule(schedule._id) };
};

// Students can attach only to a published schedule
const publishSchedule = ({ user, scheduleId, note }) =>
  changeStatus({
    user,
    scheduleId,
    note,
    from: [SCHEDULE_STATUS.DRAFT],
    to: SCHEDULE_STATUS.PUBLISHED,
    op: ACTION_OP.PUBLISH,
    verb: 'published',
    summary: 'Published the schedule',
  });

// Back to a draft. Refused once any student has attached: they would be left on a schedule that
// has been hidden from them.
const unpublishSchedule = ({ user, scheduleId, note }) =>
  changeStatus({
    user,
    scheduleId,
    note,
    from: [SCHEDULE_STATUS.PUBLISHED],
    to: SCHEDULE_STATUS.DRAFT,
    op: ACTION_OP.UNPUBLISH,
    verb: 'unpublished',
    summary: 'Moved the schedule back to a draft',
    guard: ({ students }) => {
      if (students > 0) {
        throw new ApiError(409, 'Students have already joined this schedule, so it cannot go back to a draft', [
          `${students} student(s) are attached. Archive it instead.`,
        ]);
      }
    },
  });

// Archives (ends) every live student setup attached to the given schedule(s). Safe to run twice.
// officialScheduleId stays set so the history is kept. The setup's content and attendance are
// untouched; only the setup itself is archived (read-only).
const archiveAttachedSetups = async (scheduleIds, reason = 'official_schedule_archived') => {
  const ids = [].concat(scheduleIds);
  if (!ids.length) return 0;
  assertSetupLink();

  const setups = await Setup.find({
    officialScheduleId: { $in: ids },
    status: SETUP_STATUS.ACTIVE,
  })
    .select('_id')
    .lean();
  if (!setups.length) return 0;

  const setupIds = setups.map((s) => s._id);
  await Setup.updateMany(
    { _id: { $in: setupIds }, status: SETUP_STATUS.ACTIVE },
    { $set: { status: SETUP_STATUS.ARCHIVED, archivedAt: new Date(), archivedReason: reason } }
  );
  setupIds.forEach((id) => clearSetupCache(id));
  // An archived setup must not stay selected as the user's active one
  await User.updateMany({ activeSetupId: { $in: setupIds } }, { $unset: { activeSetupId: 1 } });
  // Waiting official changes mean nothing on an ended setup
  await SetupOfficialUpdate.deleteMany({ setupId: { $in: setupIds }, status: 'pending' });
  return setupIds.length;
};

// Read-only from now on and skipped by sync. The students' setups are archived with it.
const archiveSchedule = ({ user, scheduleId, note }) =>
  changeStatus({
    user,
    scheduleId,
    note,
    from: [SCHEDULE_STATUS.DRAFT, SCHEDULE_STATUS.PUBLISHED],
    to: SCHEDULE_STATUS.ARCHIVED,
    op: ACTION_OP.UPDATE,
    verb: 'archived',
    summary: 'Archived the schedule',
    afterChange: ({ schedule }) => archiveAttachedSetups(schedule._id),
  });

// One-off repair: schedules archived before the cascade existed left their students' setups
// active. Archives those setups now. Safe to run more than once.
const archiveSetupsOfArchivedSchedules = async () => {
  const schedules = await OfficialSchedule.find({ status: SCHEDULE_STATUS.ARCHIVED }).select('_id').lean();
  if (!schedules.length) return { schedules: 0, setups: 0 };
  const setups = await archiveAttachedSetups(
    schedules.map((s) => s._id),
    'official_schedule_archived_backfill'
  );
  return { schedules: schedules.length, setups };
};

export {
  saveOrThrow,
  countAttachedStudents,
  countStudentsBySchedule,
  loadEditableSchedule,
  createSchedule,
  listSchedules,
  getSchedule,
  listScheduleStudents,
  updateSchedule,
  publishSchedule,
  unpublishSchedule,
  archiveSchedule,
  archiveAttachedSetups,
  archiveSetupsOfArchivedSchedules,
};