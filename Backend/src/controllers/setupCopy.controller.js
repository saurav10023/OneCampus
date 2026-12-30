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
import { generateOccurrences } from '../services/occurrence.service.js';
import { purgeSetupData } from '../services/setup.service.js';
import { ATTENDANCE_STATUS, MIN_RECORDED_CLASSES_TO_RATE, SETUP_STATUS } from '../utils/constants.js';
import { buildScopeKey, normalizeScopePart } from '../utils/scopeKey.js';
import { clearSetupCache } from '../middlewares/setup.middleware.js';
import { clearUserCache } from '../middlewares/auth.middleware.js';

const collegeKeyOf = (user) => (user.college ? normalizeScopePart(user.college) : null);

const isTxnUnsupportedError = (err) => {
  const msg = String(err?.message || '');
  return (
    err?.code === 20 ||
    /Transaction numbers are only allowed on a replica set|does not support transactions/i.test(msg)
  );
};

const performCopy = async ({ publication, req, res }) => {
  const userId = req.user._id;
  const archivePrevious = Boolean(req.body?.archivePrevious);

  if (String(publication.publisherId) === String(userId)) {
    throw new ApiError(400, 'You cannot copy your own setup.');
  }

  // Handle stale SetupCopy records if the user previously deleted their copied setup
  const existingCopy = await SetupCopy.findOne({
    userId,
    publicationId: publication._id,
  });
  if (existingCopy) {
    const existingLocalSetup = await Setup.exists({ _id: existingCopy.localSetupId });
    if (existingLocalSetup) {
      throw new ApiError(409, 'You already have a copy of this setup.');
    }
    await SetupCopy.deleteOne({ _id: existingCopy._id });
  }

  // Pre-check conflicting active setup for the same scopeKey before starting writes
  const snapSetup = publication.snapshot?.setup || {};
  const incomingScopeKey = buildScopeKey({
    academicYear: snapSetup.academicYear,
    semesterLabel: snapSetup.semesterLabel,
    branch: snapSetup.branch,
    section: snapSetup.section,
  });

  let conflictInfo = null;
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
      if (!isEmptyOnboardingPlaceholder && !archivePrevious) {
        throw new ApiError(
          409,
          `You already have an active setup ("${conflict.name || 'Current setup'}") for this term. Archive it first to copy this one.`
        );
      }
      conflictInfo = {
        _id: conflict._id,
        isEmptyOnboardingPlaceholder,
        previousStatus: conflict.status,
        previousArchivedAt: conflict.archivedAt ?? null,
        previousArchivedReason: conflict.archivedReason ?? null,
        wasUsersActiveSetup: String(req.user.activeSetupId || '') === String(conflict._id),
      };
    }
  }

  const localSetupId = new mongoose.Types.ObjectId();
  const shouldActivate =
    !req.user.activeSetupId ||
    Boolean(conflictInfo?.wasUsersActiveSetup) ||
    (req.body?.activate !== false && req.user.campusMode === 'general');

  const executeCopyOps = async (session = null) => {
    const opts = session ? { session } : {};
    let archivedConflict = false;
    let purgedEmptyConflict = false;

    if (conflictInfo) {
      if (conflictInfo.isEmptyOnboardingPlaceholder) {
        // Defer purge until after snapshot creation succeeds when running without a transaction
        if (session) {
          await Setup.deleteOne({ _id: conflictInfo._id }, opts);
          purgedEmptyConflict = true;
        }
      } else {
        await Setup.updateOne(
          { _id: conflictInfo._id },
          {
            $set: {
              status: SETUP_STATUS.ARCHIVED,
              archivedAt: new Date(),
              archivedReason: 'replaced_by_shared_copy',
            },
          },
          opts
        );
        archivedConflict = true;
      }
    }

    const [copy] = await SetupCopy.create(
      [{ userId, publicationId: publication._id, localSetupId }],
      opts
    );

    const setup = await createSetupFromSnapshot({
      snapshot: publication.snapshot,
      ownerId: userId,
      setupId: localSetupId,
      publicationId: publication._id,
      session,
      skipOccurrenceGeneration: true,
    });

    if (!session && conflictInfo?.isEmptyOnboardingPlaceholder) {
      await purgeSetupData(conflictInfo._id);
      purgedEmptyConflict = true;
    }

    if (shouldActivate) {
      await User.updateOne(
        { _id: userId },
        { $set: { activeSetupId: setup._id } },
        opts
      );
    }

    await SharedPublication.updateOne(
      { _id: publication._id },
      { $inc: { usedByCount: 1 }, $set: { lastCopiedAt: new Date() } },
      opts
    );

    return { copy, setup, archivedConflict, purgedEmptyConflict };
  };

  let result;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      result = await executeCopyOps(session);
    });
  } catch (txnErr) {
    if (!isTxnUnsupportedError(txnErr)) {
      if (txnErr?.code === 11000) {
        throw new ApiError(
          409,
          'You already have an active setup or copy for this term. Archive it first to copy this one.'
        );
      }
      throw txnErr;
    }

    // Standalone MongoDB fallback: execute with compensating rollback
    try {
      result = await executeCopyOps(null);
    } catch (fallbackErr) {
      await purgeSetupData(localSetupId).catch(() => {});
      await SetupCopy.deleteOne({ userId, publicationId: publication._id, localSetupId }).catch(() => {});
      if (conflictInfo && !conflictInfo.isEmptyOnboardingPlaceholder) {
        await Setup.updateOne(
          { _id: conflictInfo._id },
          {
            $set: {
              status: conflictInfo.previousStatus,
              archivedAt: conflictInfo.previousArchivedAt,
              archivedReason: conflictInfo.previousArchivedReason,
            },
          }
        ).catch(() => {});
      }
      if (conflictInfo?.wasUsersActiveSetup) {
        await User.updateOne({ _id: userId }, { $set: { activeSetupId: conflictInfo._id } }).catch(() => {});
      } else {
        await User.updateOne({ _id: userId, activeSetupId: localSetupId }, { $unset: { activeSetupId: 1 } }).catch(() => {});
      }
      clearUserCache(userId);
      if (fallbackErr?.code === 11000) {
        throw new ApiError(
          409,
          'You already have an active setup or copy for this term. Archive it first to copy this one.'
        );
      }
      throw fallbackErr;
    }
  } finally {
    await session.endSession();
  }

  // Generate occurrences cleanly after the atomic copy commits
  await generateOccurrences(localSetupId, result.setup.startDate, result.setup.endDate).catch(() => {});

  if (conflictInfo?._id) await clearSetupCache(conflictInfo._id);
  if (shouldActivate) clearUserCache(userId);

  const message = result.archivedConflict
    ? `Previous setup archived and "${result.setup.name}" copied & activated.`
    : `Copied "${result.setup.name}" to your setups. It is yours to edit.`;

  return res.status(201).json(
    new ApiResponse(
      201,
      {
        setup: result.setup,
        archivedPrevious: result.archivedConflict,
        replacedEmptySetup: result.purgedEmptyConflict,
        activeSetupId: shouldActivate ? result.setup._id : req.user.activeSetupId || null,
      },
      message
    )
  );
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