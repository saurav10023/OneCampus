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
    getOfficialStatus({ user, setup }).catch(() => null),
    listMyRoles(userId).catch(() => []),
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
