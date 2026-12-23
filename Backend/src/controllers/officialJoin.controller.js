import asyncHandler from '../utils/asyncHandler.js';
import ApiResponse from '../utils/ApiResponse.js';
import { normalizeScopePart } from '../utils/scopeKey.js';
import { semesterMatches } from '../utils/semester.js';
import {
  listJoinableSchedules,
  getOfficialStatus,
  previewJoin,
  joinSchedule,
  previewChangeGroups,
  changeGroups as applyGroupChanges,
  leaveSchedule,
} from '../services/officialJoin.service.js';

// A schedule is shown only if year, semester, branch and section all match the setup.
const matchesSetup = (setup, s) =>
  s.academicYear === setup.academicYear &&
  semesterMatches(setup.semesterLabel, s.semesterLabel) &&
  normalizeScopePart(s.branch ?? '') === normalizeScopePart(setup.branch ?? '') &&
  normalizeScopePart(s.section ?? '') === normalizeScopePart(setup.section ?? '');

const status = asyncHandler(async (req, res) => {
  const result = await getOfficialStatus({ user: req.user, setup: req.setup });
  return res.status(200).json(new ApiResponse(200, result, 'Official status fetched successfully'));
});

const filterJoinableForSetup = (setup, schedules = []) =>
  schedules
    .filter((s) => matchesSetup(setup, s))
    .map((s) => ({
      id: s.id,
      academicYear: s.academicYear,
      semesterLabel: s.semesterLabel,
      branch: s.branch,
      section: s.section,
      groups: s.groups,
      semesterStart: s.semesterStart,
      semesterEnd: s.semesterEnd,
      subjectCount: s.subjectCount,
      classCount: s.classCount,
    }));

const schedules = asyncHandler(async (req, res) => {
  const result = await listJoinableSchedules({ user: req.user, setup: req.setup });
  const matching = filterJoinableForSetup(req.setup, result.schedules);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { alreadyJoined: result.alreadyJoined, schedules: matching, count: matching.length },
        'Schedules fetched successfully'
      )
    );
});

const preview = asyncHandler(async (req, res) => {
  const result = await previewJoin({ user: req.user, setup: req.setup, input: req.body });
  return res.status(200).json(new ApiResponse(200, { preview: result }, 'Join preview fetched successfully'));
});

const join = asyncHandler(async (req, res) => {
  const result = await joinSchedule({ user: req.user, setup: req.setup, input: req.body });
  return res.status(200).json(new ApiResponse(200, result, 'Joined the official schedule'));
});

const previewGroups = asyncHandler(async (req, res) => {
  const result = await previewChangeGroups({ user: req.user, setup: req.setup, input: req.body });
  return res.status(200).json(new ApiResponse(200, { preview: result }, 'Group change preview fetched successfully'));
});

const changeGroups = asyncHandler(async (req, res) => {
  const result = await applyGroupChanges({ user: req.user, setup: req.setup, input: req.body });
  return res.status(200).json(new ApiResponse(200, result, 'Groups updated successfully'));
});

const leave = asyncHandler(async (req, res) => {
  const result = await leaveSchedule({ setup: req.setup });
  return res.status(200).json(new ApiResponse(200, result, 'Left the official schedule'));
});

export { status, schedules, preview, join, previewGroups, changeGroups, leave, filterJoinableForSetup };