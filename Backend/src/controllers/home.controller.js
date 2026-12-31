import asyncHandler from '../utils/asyncHandler.js';
import ApiResponse from '../utils/ApiResponse.js';
import { fromDateText, addDays, nowInZone } from '../utils/dateWindow.js';
import { computeDayData, computeWeekData, computeRangeData } from './occurrence.controller.js';
import { getAttendance, stripInternal } from '../services/attendance.service.js';
import { listEvents } from '../services/calendarEvent.service.js';
import { getOfficialStatus, listJoinableSchedules } from '../services/officialJoin.service.js';
import { filterJoinableForSetup } from './officialJoin.controller.js';
import { listOfficialUpdates } from '../services/officialSync.service.js';
import { listMyRoles } from '../services/scheduleRole.service.js';
import Subject from '../models/TimeTable/subject.model.js';
import RecurringRule from '../models/TimeTable/recurringRule.model.js';
import ExtraClassAdjustment from '../models/Attendance/extraClassAdjustment.model.js';
import { unrecordedOf } from '../utils/extraClassMath.js';

/**
 * Combined Home bootstrap endpoint: runs sync-on-read once via route middleware
 * and loads today, week, 7-day backlog, attendance, calendar events, official status,
 * updates/joinable schedules, and CR roles in a single HTTP round-trip.
 */
export const getHomeBundle = asyncHandler(async (req, res) => {
  const { setup, user } = req;
  const userId = user._id;
  const now = nowInZone(setup.timezone);
  const todayDate = fromDateText(now.date);
  const backlogFrom = addDays(todayDate, -7);
  const backlogTo = addDays(todayDate, -1);

  const [today, week, attendanceRaw, events, official, roles, backlog] = await Promise.all([
    computeDayData({ setup, userId, date: todayDate }),
    computeWeekData({ setup, userId, date: todayDate, weekStart: 1 }),
    getAttendance({ setup, userId, includeArchived: false }),
    listEvents(setup).catch(() => []),
    user.campusMode === 'general' ? Promise.resolve(null) : getOfficialStatus({ user, setup }).catch(() => null),
    user.campusMode === 'general' ? Promise.resolve([]) : listMyRoles(userId).catch(() => []),
    computeRangeData({ setup, userId, from: backlogFrom, to: backlogTo }).catch(() => ({ occurrences: [] })),
  ]);

  const joined = official
    ? official.officialStatus === 'joined' || official.officialStatus === 'unavailable'
    : Boolean(setup.officialScheduleId);
  let updates = [];
  let joinable = [];

  if (joined) {
    const resUpdates = await listOfficialUpdates({ setup, query: { status: 'all', limit: 20 } }).catch(() => ({
      updates: [],
    }));
    updates = resUpdates?.updates || [];
  } else {
    const resJoinable = await listJoinableSchedules({ user, setup }).catch(() => ({ schedules: [] }));
    joinable = filterJoinableForSetup(setup, resJoinable?.schedules || []);
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        setup,
        today,
        week,
        attendance: stripInternal(attendanceRaw),
        events,
        official,
        roles,
        backlog: backlog?.occurrences || [],
        updates,
        joinable,
      },
      'Home bundle fetched successfully'
    )
  );
});

/**
 * Complete offline bootstrap endpoint: loads everything needed to run the app
 * offline across Home, Dashboard, Attendance, Timetable, Calendar, and Official
 * in a single HTTP round-trip.
 */
export const getOfflineBundle = asyncHandler(async (req, res) => {
  const { setup, user } = req;
  const userId = user._id;
  const now = nowInZone(setup.timezone);
  const todayDate = fromDateText(now.date);
  const monthStart = new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() + 1, 0));
  const rangeFrom = addDays(monthStart, -7);
  const rangeTo = addDays(monthEnd, 7);

  const [
    today,
    week,
    attendanceRaw,
    events,
    official,
    roles,
    monthRange,
    subjects,
    rules,
    adjustments,
  ] = await Promise.all([
    computeDayData({ setup, userId, date: todayDate }),
    computeWeekData({ setup, userId, date: todayDate, weekStart: 1 }),
    getAttendance({ setup, userId, includeArchived: false }),
    listEvents(setup).catch(() => []),
    user.campusMode === 'general' ? Promise.resolve(null) : getOfficialStatus({ user, setup }).catch(() => null),
    user.campusMode === 'general' ? Promise.resolve([]) : listMyRoles(userId).catch(() => []),
    computeRangeData({ setup, userId, from: rangeFrom, to: rangeTo }).catch(() => ({ occurrences: [] })),
    Subject.find({ setupId: setup._id }).sort({ nameKey: 1 }).lean(),
    RecurringRule.find({ setupId: setup._id })
      .populate('subjectId', 'name code')
      .sort({ weekday: 1, startTime: 1 })
      .lean(),
    ExtraClassAdjustment.find({ setupId: setup._id }).lean(),
  ]);

  const subjectById = new Map(subjects.map((s) => [String(s._id), s]));
  const extraAdjustments = adjustments
    .map((a) => {
      const s = subjectById.get(String(a.subjectId));
      return {
        subject: s
          ? { id: s._id, name: s.name, code: s.code ?? null, isActive: s.isActive !== false }
          : { id: a.subjectId },
        totalCount: a.totalCount,
        attendedCount: a.attendedCount,
        missedCount: a.missedCount,
        unrecordedCount: unrecordedOf(a),
        note: a.note ?? null,
        updatedAt: a.updatedAt,
      };
    })
    .sort((a, b) => (a.subject.name ?? '').localeCompare(b.subject.name ?? ''));

  const joined = official
    ? official.officialStatus === 'joined' || official.officialStatus === 'unavailable'
    : Boolean(setup.officialScheduleId);
  let updates = [];
  let joinable = [];

  if (joined) {
    const resUpdates = await listOfficialUpdates({ setup, query: { status: 'all', limit: 20 } }).catch(() => ({
      updates: [],
    }));
    updates = resUpdates?.updates || [];
  } else {
    const resJoinable = await listJoinableSchedules({ user, setup }).catch(() => ({ schedules: [] }));
    joinable = filterJoinableForSetup(setup, resJoinable?.schedules || []);
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        setup,
        today,
        week,
        attendance: stripInternal(attendanceRaw),
        events,
        official,
        roles,
        monthOccurrences: monthRange?.occurrences || [],
        monthRange: {
          from: rangeFrom.toISOString().slice(0, 10),
          to: rangeTo.toISOString().slice(0, 10),
        },
        subjects,
        rules,
        extraAdjustments,
        updates,
        joinable,
      },
      'Offline bundle fetched successfully'
    )
  );
});
