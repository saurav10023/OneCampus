import ApiError from '../utils/ApiError.js';
import Subject from '../models/TimeTable/subject.model.js';
import Occurrence from '../models/Schedule/occurrence.model.js';
import OccurrenceStatus from '../models/Attendance/occurrenceStatus.model.js';
import CalendarEvent from '../models/Calendar/calendarEvent.model.js';
import { applyCancellation, applyOfficialItemCancellations } from './cancellation.service.js';
import { ATTENDANCE_STATUS, CAUSE_TYPE } from '../utils/constants.js';
import { toDateText, timesOverlap } from '../utils/dateWindow.js';

const ONE_OFF = 'manual_import';
const RULE_BASED = 'recurring_rule';

// input (already cleaned by the validator):
//   { subjectId, date, startTime, endTime, attendanceUnits, classType, group }
const createOneOffClass = async ({ setup, userId, input }) => {
  const subject = await Subject.findOne({ _id: input.subjectId, setupId: setup._id })
    .select('name isActive')
    .lean();
  if (!subject) throw new ApiError(400, 'Subject not found in this setup');
  if (subject.isActive === false) {
    throw new ApiError(409, 'This subject is archived. Restore it before adding classes to it.');
  }

  if (input.date < setup.startDate || input.date > setup.endDate) {
    throw new ApiError(
      400,
      `The date must fall inside your setup (${toDateText(setup.startDate)} to ${toDateText(setup.endDate)})`
    );
  }

  const occurrence = new Occurrence({
    setupId: setup._id,
    recurringRuleId: null,
    subjectId: subject._id,
    date: input.date,
    plannedStartTime: input.startTime,
    plannedEndTime: input.endTime,
    attendanceUnits: input.attendanceUnits,
    classType: input.classType,
    group: input.group,
    sourceType: ONE_OFF,
    isCustomized: false,
  });

  try {
    await occurrence.save();
  } catch (err) {
    if (err?.code === 11000) {
      throw new ApiError(409, 'This subject already has a class starting at that time on that date');
    }
    throw err;
  }

  const warnings = [];

  // Same-day clashes are a warning only. Two different named groups never clash.
  const sameDay = await Occurrence.find({
    setupId: setup._id,
    date: input.date,
    _id: { $ne: occurrence._id },
  })
    .select('plannedStartTime plannedEndTime group')
    .lean();
  const clashes = sameDay.filter(
    (o) =>
      timesOverlap(input.startTime, input.endTime, o.plannedStartTime, o.plannedEndTime) &&
      !(o.group && input.group && o.group !== input.group)
  );
  if (clashes.length) {
    warnings.push(`This class overlaps with ${clashes.length} other class(es) on the same day.`);
  }

  // A confirmed holiday, break or exam on that date takes the class
  let cancelledByEvents = 0;
  try {
    const events = await CalendarEvent.find({
      setupId: setup._id,
      confirmedAt: { $ne: null },
      affectsClasses: true,
      startDate: { $lte: input.date },
      endDate: { $gte: input.date },
    })
      .sort({ startDate: 1, _id: 1 })
      .select('_id')
      .lean();

    for (const event of events) {
      const result = await applyCancellation({
        setupId: setup._id,
        userId,
        filter: { from: input.date, to: input.date, occurrenceIds: [occurrence._id] },
        cause: { type: CAUSE_TYPE.CALENDAR_EVENT, id: event._id },
      });
      cancelledByEvents += result.cancelled;
    }

    const officialResult = await applyOfficialItemCancellations({
      setupId: setup._id,
      setup,
      userId,
      from: input.date,
      to: input.date,
      occurrenceIds: [occurrence._id],
    });
    cancelledByEvents += officialResult.cancelled;
  } catch (err) {
    // Leave nothing half-done, so the request can simply be sent again
    await OccurrenceStatus.deleteMany({ occurrenceId: occurrence._id });
    await Occurrence.deleteOne({ _id: occurrence._id });
    throw err;
  }
  if (cancelledByEvents) {
    warnings.push('This date is a holiday, break or exam in your calendar, so the class was marked "Cancelled".');
  }

  return { occurrence: occurrence.toObject(), cancelledByEvents, warnings };
};

// Changes the details of one class: startTime, endTime, attendanceUnits, classType, group.
// The date cannot be changed here.
const EDITABLE = ['startTime', 'endTime', 'attendanceUnits', 'classType', 'group'];
const FIELD_NAME = { startTime: 'plannedStartTime', endTime: 'plannedEndTime' };

const editOccurrenceDetails = async ({ setup, userId, occurrenceId, input }) => {
  const occurrence = await Occurrence.findOne({ _id: occurrenceId, setupId: setup._id });
  if (!occurrence) throw new ApiError(404, 'Class not found');

  for (const field of EDITABLE) {
    if (input[field] !== undefined) occurrence.set(FIELD_NAME[field] ?? field, input[field]);
  }
  if (occurrence.plannedEndTime <= occurrence.plannedStartTime) {
    throw new ApiError(400, 'endTime must be later than startTime');
  }
  if (!occurrence.isModified()) {
    return { occurrence: occurrence.toObject(), changed: false, warnings: [] };
  }

  const warnings = [];
  if (occurrence.sourceType === RULE_BASED) {
    occurrence.isCustomized = true;
    warnings.push('This class was changed on its own. Later edits to its weekly class will not overwrite it.');
  }
  if (occurrence.isModified('attendanceUnits')) {
    const row = await OccurrenceStatus.findOne({ occurrenceId: occurrence._id, userId })
      .select('status')
      .lean();
    if (row && [ATTENDANCE_STATUS.PRESENT, ATTENDANCE_STATUS.ABSENT].includes(row.status)) {
      warnings.push('This class already counts in your attendance, so your percentage will change.');
    }
  }

  try {
    await occurrence.save();
  } catch (err) {
    if (err?.code === 11000) {
      throw new ApiError(409, 'This subject already has a class starting at that time on that date');
    }
    throw err;
  }
  return { occurrence: occurrence.toObject(), changed: true, warnings };
};

// Only one-off classes can be deleted. Marks the student made need an explicit yes.
const deleteOneOffClass = async ({ setup, userId, occurrenceId, confirm }) => {
  const occurrence = await Occurrence.findOne({ _id: occurrenceId, setupId: setup._id })
    .select('sourceType')
    .lean();
  if (!occurrence) throw new ApiError(404, 'Class not found');
  if (occurrence.sourceType !== ONE_OFF) {
    throw new ApiError(409, 'Only one-off classes can be deleted', [
      'To skip this class, mark it cancelled.',
      'To stop a weekly class, switch its weekly rule off.',
    ]);
  }

  const rows = await OccurrenceStatus.find({ occurrenceId, userId })
    .select('status causeType previousStatus')
    .lean();
  // A row that only records a holiday cancelling the class holds nothing the student did
  const recorded = rows.some(
    (r) => !(r.causeType && r.previousStatus == null) && r.status !== ATTENDANCE_STATUS.PENDING
  );
  if (recorded && confirm !== true) {
    throw new ApiError(409, 'This class has attendance recorded. Deleting it removes that.', [
      'Send confirm: true to delete it.',
    ]);
  }

  // Status rows first, so a crash never leaves a row pointing at a deleted class
  await OccurrenceStatus.deleteMany({ occurrenceId });
  await Occurrence.deleteOne({ _id: occurrenceId });
  return { deleted: true, hadRecordedAttendance: recorded };
};

export { createOneOffClass, editOccurrenceDetails, deleteOneOffClass };