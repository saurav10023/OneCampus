import mongoose from 'mongoose';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import ApiResponse from '../utils/ApiResponse.js';
import {User} from '../models/user.model.js';
import Setup from '../models/TimeTable/setup.model.js';
import Subject from '../models/TimeTable/subject.model.js';
import RecurringRule from '../models/TimeTable/recurringRule.model.js';
import Occurrence from '../models/Schedule/occurrence.model.js';
import OccurrenceStatus from '../models/Attendance/occurrenceStatus.model.js';
import SharedPublication from '../models/Sharing/sharedPublication.model.js';
import SetupCopy from '../models/Sharing/setupCopy.model.js';
import { createSetupFromSnapshot, applyRatingDelta } from '../services/sharing.service.js';
import { purgeSetupData } from '../services/setup.service.js';
import { ATTENDANCE_STATUS, MIN_RECORDED_CLASSES_TO_RATE, SETUP_STATUS } from '../utils/constants.js';
import { buildScopeKey, normalizeScopePart } from '../utils/scopeKey.js';
import { clearSetupCache } from '../middlewares/setup.middleware.js';
import { clearUserCache } from '../middlewares/auth.middleware.js';

const collegeKeyOf = (user) => (user.college ? normalizeScopePart(user.college) : null);

const performCopy = async ({ publication, req, res }) => {
  const userId = req.user._id;
  const archivePrevious = Boolean(req.body?.archivePrevious);

  if (String(publication.publisherId) === String(userId)) {
    throw new ApiError(400, 'You cannot copy your own setup');
  }

  // Handle stale SetupCopy records if the user previously deleted their copied setup
  const existingCopy = await SetupCopy.findOne({
    userId,
    publicationId: publication._id,
  });
  if (existingCopy) {
    const existingLocalSetup = await Setup.exists({ _id: existingCopy.localSetupId });
    if (existingLocalSetup) {
      throw new ApiError(409, 'You already have a copy of this setup');
    }
    await SetupCopy.deleteOne({ _id: existingCopy._id });
  }

  // Resolve conflicting active setup for the same scopeKey seamlessly
  const snapSetup = publication.snapshot?.setup || {};
  const incomingScopeKey = buildScopeKey({
    academicYear: snapSetup.academicYear,
    semesterLabel: snapSetup.semesterLabel,
    branch: snapSetup.branch,
    section: snapSetup.section,
  });

  let replacedActiveSetup = false;
  if (incomingScopeKey) {
    const conflict = await Setup.findOne({
      ownerId: userId,
      scopeKey: incomingScopeKey,
      status: SETUP_STATUS.ACTIVE,
    });
    if (conflict) {
      const [subjectCount, ruleCount] = await Promise.all([
        Subject.countDocuments({ setupId: conflict._id }),
        RecurringRule.countDocuments({ setupId: conflict._id }),
      ]);

      const isEmptyOnboardingPlaceholder = subjectCount === 0 && ruleCount === 0;
      if (isEmptyOnboardingPlaceholder) {
        await purgeSetupData(conflict._id);
        await clearSetupCache(conflict._id);
        if (String(req.user.activeSetupId) === String(conflict._id)) {
          await User.updateOne({ _id: userId }, { $unset: { activeSetupId: 1 } });
          replacedActiveSetup = true;
        }
      } else if (archivePrevious) {
        await Setup.updateOne(
          { _id: conflict._id },
          {
            $set: {
              status: SETUP_STATUS.ARCHIVED,
              archivedAt: new Date(),
              archivedReason: 'replaced_by_shared_copy',
            },
          }
        );
        await clearSetupCache(conflict._id);
        if (String(req.user.activeSetupId) === String(conflict._id)) {
          await User.updateOne({ _id: userId }, { $unset: { activeSetupId: 1 } });
          replacedActiveSetup = true;
        }
      } else {
        throw new ApiError(
          409,
          'You already have an active setup for this academic year, semester, branch and section. Archive it first.'
        );
      }
    }
  }

  const localSetupId = new mongoose.Types.ObjectId();
  let copy;
  try {
    copy = await SetupCopy.create({
      userId,
      publicationId: publication._id,
      localSetupId,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(409, 'You already have a copy of this setup');
    }
    throw error;
  }

  try {
    const setup = await createSetupFromSnapshot({
      snapshot: publication.snapshot,
      ownerId: userId,
      setupId: localSetupId,
      publicationId: publication._id,
    });

    if (
      !req.user.activeSetupId ||
      replacedActiveSetup ||
      (req.body?.activate !== false && req.user.campusMode === 'general')
    ) {
      await User.updateOne(
        { _id: userId },
        { $set: { activeSetupId: setup._id } }
      );
      clearUserCache(userId);
    }

    await SharedPublication.updateOne(
      { _id: publication._id },
      { $inc: { usedByCount: 1 }, $set: { lastCopiedAt: new Date() } }
    );

    return res
      .status(201)
      .json(new ApiResponse(201, { setup }, 'Setup copied. It is yours to edit'));
  } catch (error) {
    await purgeSetupData(localSetupId);
    await SetupCopy.deleteOne({ _id: copy._id });
    await User.updateOne(
      { _id: userId, activeSetupId: localSetupId },
      { $unset: { activeSetupId: 1 } }
    );
    clearUserCache(userId);
    if (error?.code === 11000) {
      throw new ApiError(409, 'You already have an active setup for this academic year, semester, branch and section. Archive it first.');
    }
    throw error;
  }
};

const copyPublication = asyncHandler(async (req, res) => {
  const publication = await SharedPublication.findOne({
    _id: req.params.publicationId,
    status: 'published',
  }).select('+snapshot');
  if (!publication) throw new ApiError(404, 'Publication not found');

  const myCollege = collegeKeyOf(req.user);
  const allowCross = req.user.campusMode === 'general' || req.body?.allowCrossCollege === true;
  if (!allowCross && myCollege && myCollege !== publication.collegeId) {
    throw new ApiError(403, 'This setup belongs to a different college');
  }

  return performCopy({ publication, req, res });
});

const copyPublicationByCode = asyncHandler(async (req, res) => {
  const raw = String(req.params.code || '').trim();
  if (!raw) throw new ApiError(400, 'Share code is required');

  const query = mongoose.isValidObjectId(raw)
    ? { $or: [{ _id: raw }, { shareCode: raw.toUpperCase() }] }
    : { shareCode: raw.toUpperCase() };

  const publication = await SharedPublication.findOne({
    ...query,
    status: 'published',
  }).select('+snapshot');
  if (!publication) throw new ApiError(404, 'No shared setup found for that code or link');

  return performCopy({ publication, req, res });
});

const getMyCopies = asyncHandler(async (req, res) => {
  const copies = await SetupCopy.find({ userId: req.user._id })
    .populate('publicationId', 'title status usedByCount ratingAverage ratingCount')
    .sort({ copiedAt: -1 });

  return res
    .status(200)
    .json(new ApiResponse(200, { copies }, 'Copies fetched successfully'));
});

const rateCopy = asyncHandler(async (req, res) => {
  const copy = await SetupCopy.findOne({
    _id: req.params.copyId,
    userId: req.user._id,
  });
  if (!copy) throw new ApiError(404, 'Copy not found');

  // Only people who actually used the setup may rate it
  const occurrenceIds = await Occurrence.distinct('_id', { setupId: copy.localSetupId });
  const recorded = await OccurrenceStatus.countDocuments({
    userId: req.user._id,
    occurrenceId: { $in: occurrenceIds },
    status: { $in: [ATTENDANCE_STATUS.PRESENT, ATTENDANCE_STATUS.ABSENT] },
    source: 'user',
  });
  if (recorded < MIN_RECORDED_CLASSES_TO_RATE) {
    throw new ApiError(
      403,
      `Mark at least ${MIN_RECORDED_CLASSES_TO_RATE} classes before rating (you have ${recorded})`
    );
  }

  // new: false returns the previous rating atomically, so edits adjust instead of double count
  const previous = await SetupCopy.findOneAndUpdate(
    { _id: copy._id, userId: req.user._id },
    { $set: { rating: req.body.rating, ratedAt: new Date() } },
    { new: false }
  );
  if (!previous) throw new ApiError(404, 'Copy not found');

  if (previous.rating) {
    await applyRatingDelta(copy.publicationId, req.body.rating - previous.rating, 0);
  } else {
    await applyRatingDelta(copy.publicationId, req.body.rating, 1);
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { rating: req.body.rating }, 'Rating saved'));
});

export { copyPublication, copyPublicationByCode, getMyCopies, rateCopy };