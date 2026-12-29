import mongoose from 'mongoose';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import ApiResponse from '../utils/ApiResponse.js';
import Setup from '../models/TimeTable/setup.model.js';
import SharedPublication from '../models/Sharing/sharedPublication.model.js';
import SetupCopy from '../models/Sharing/setupCopy.model.js';
import { buildSnapshot } from '../services/sharing.service.js';
import { clearSetupCache } from '../middlewares/setup.middleware.js';
import { normalizeScopePart } from '../utils/scopeKey.js';

const collegeKeyOf = (user) => (user.college ? normalizeScopePart(user.college) : null);

const SORT_OPTIONS = {
  rank: { rankScore: -1, ratingAverage: -1, usedByCount: -1 },
  popular: { usedByCount: -1, ratingAverage: -1 },
  rating: { ratingAverage: -1, ratingCount: -1 },
  new: { publishedAt: -1 },
};

// Fields safe to show other students. Never exposes publisher email or attendance
const PUBLIC_FIELDS =
  'title description collegeId collegeName shareCode branch semesterLabel academicYear section subjectCount ' +
  'subjectNames usedByCount ratingAverage ratingCount isVerified publishedAt ' +
  'snapshotUpdatedAt publisherId';

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const publishSetup = asyncHandler(async (req, res) => {
  const setup = req.setup;

  if (setup.status !== 'active') {
    throw new ApiError(409, 'Only active setups can be published');
  }
  if (setup.sourcePublicationId) {
    throw new ApiError(409, 'A setup copied from a shared setup cannot be published');
  }
  if (await SharedPublication.exists({ sourceSetupId: setup._id, status: 'published' })) {
    throw new ApiError(409, 'This setup is already published. Refresh the listing instead');
  }

  // Always taken from the profile, never from the request, so nobody can publish into another college
  const collegeId = collegeKeyOf(req.user);
  if (!collegeId) throw new ApiError(400, 'Your profile has no college, so you cannot publish');

  const snapshot = await buildSnapshot(setup);
  if (!snapshot.subjects.length || !snapshot.recurringRules.length) {
    throw new ApiError(400, 'Add subjects and recurring classes before publishing');
  }

  const now = new Date();
  let publication;
  try {
    publication = await SharedPublication.create({
      publisherId: req.user._id,
      sourceSetupId: setup._id,
      title: req.body.title ?? setup.name,
      description: req.body.description,
      collegeId,
      collegeName: req.user.college,
      branch: setup.branch,
      semesterLabel: setup.semesterLabel,
      academicYear: setup.academicYear,
      section: setup.section,
      subjectCount: snapshot.subjects.length,
      subjectNames: snapshot.subjects.map((s) => s.name),
      snapshot,
      publishedAt: now,
      snapshotUpdatedAt: now,
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new ApiError(409, 'This setup is already published. Refresh the listing instead');
    }
    throw err;
  }

  await Setup.updateOne({ _id: setup._id }, { $set: { publishedAs: publication._id } });
  clearSetupCache(setup._id);

  publication.snapshot = undefined;

  return res
    .status(201)
    .json(new ApiResponse(201, { publication }, 'Setup published successfully'));
});
// Re-reads the publisher's setup. Only affects people who copy it from now on
const refreshPublication = asyncHandler(async (req, res) => {
  const publication = await SharedPublication.findOne({
    _id: req.params.publicationId,
    publisherId: req.user._id,
    status: 'published',
  });
  if (!publication) throw new ApiError(404, 'Publication not found');

  const setup =
    publication.sourceSetupId &&
    (await Setup.findOne({ _id: publication.sourceSetupId, ownerId: req.user._id }));
  if (!setup) {
    throw new ApiError(409, 'The source setup no longer exists, so this listing cannot be refreshed');
  }

  const snapshot = await buildSnapshot(setup);
  if (!snapshot.subjects.length || !snapshot.recurringRules.length) {
    throw new ApiError(400, 'Add subjects and recurring classes before refreshing');
  }

  const updated = await SharedPublication.findOneAndUpdate(
    { _id: publication._id },
    {
      $set: {
        snapshot,
        subjectCount: snapshot.subjects.length,
        subjectNames: snapshot.subjects.map((s) => s.name),
        snapshotUpdatedAt: new Date(),
      },
    },
    { new: true }
  ).select(PUBLIC_FIELDS);

  return res
    .status(200)
    .json(new ApiResponse(200, { publication: updated }, 'Listing refreshed'));
});

const listPublications = asyncHandler(async (req, res) => {
  const { q, branch, section, semesterLabel, academicYear, collegeId, allColleges, sort, page, limit } =
    req.validatedQuery;

  // Students see their own college unless they ask for another one or search across all colleges
  const filter = {
    status: 'published',
  };
  if (collegeId && collegeId !== 'all') {
    filter.collegeId = collegeId;
  } else if (!allColleges && collegeId !== 'all') {
    const targetCollege = collegeKeyOf(req.user);
    if (targetCollege) filter.collegeId = targetCollege;
  }
  if (branch) filter.branch = new RegExp(`^${escapeRegex(branch)}$`, 'i');
  if (section) filter.section = new RegExp(`^${escapeRegex(section)}$`, 'i');
  if (semesterLabel) filter.semesterLabel = new RegExp(`^${escapeRegex(semesterLabel)}$`, 'i');
  if (academicYear) filter.academicYear = academicYear;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [
      { title: rx },
      { description: rx },
      { collegeName: rx },
      { collegeId: rx },
      { branch: rx },
      { semesterLabel: rx },
      { section: rx },
      { academicYear: rx },
      { subjectNames: rx },
      { shareCode: rx },
    ];
  }

  const [publications, total] = await Promise.all([
    SharedPublication.find(filter)
      .select(PUBLIC_FIELDS)
      // .populate('publisherId', 'displayName')
      .populate('publisherId', 'fullName username avatar')
      .sort(SORT_OPTIONS[sort])
      .skip((page - 1) * limit)
      .limit(limit),
    SharedPublication.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { publications, page, limit, total, totalPages: Math.ceil(total / limit) },
      'Publications fetched successfully'
    )
  );
});

const getMyPublications = asyncHandler(async (req, res) => {
  const publications = await SharedPublication.find({ publisherId: req.user._id }).sort({
    createdAt: -1,
  });

  return res
    .status(200)
    .json(new ApiResponse(200, { publications }, 'Your publications fetched successfully'));
});

// Includes the snapshot so a student can preview subjects and timings before copying
const getPublicationById = asyncHandler(async (req, res) => {
  const publication = await SharedPublication.findOne({
    _id: req.params.publicationId,
    // Unpublished listings stay visible to their publisher only
    $or: [{ status: 'published' }, { publisherId: req.user._id }],
  })
    .select(`${PUBLIC_FIELDS} status +snapshot`)
    // .populate('publisherId', 'displayName');
    .populate('publisherId', 'fullName username avatar')
  if (!publication) throw new ApiError(404, 'Publication not found');

  const myCopy = await SetupCopy.findOne({
    userId: req.user._id,
    publicationId: publication._id,
  }).select('localSetupId rating');

  return res
    .status(200)
    .json(new ApiResponse(200, { publication, myCopy }, 'Publication fetched successfully'));
});

const unpublishPublication = asyncHandler(async (req, res) => {
  const publication = await SharedPublication.findOneAndUpdate(
    { _id: req.params.publicationId, publisherId: req.user._id, status: 'published' },
    { $set: { status: 'unpublished' } },
    { returnDocument: 'after' }
  );
  if (!publication) throw new ApiError(404, 'Published listing not found');

  // Existing copies are independent and stay untouched
  if (publication.sourceSetupId) {
    await Setup.updateOne(
      { _id: publication.sourceSetupId, publishedAs: publication._id },
      { $set: { publishedAs: null } }
    );
    clearSetupCache(publication.sourceSetupId);
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { publication }, 'Publication unpublished'));
});

const getPublicationFacets = asyncHandler(async (_req, res) => {
  const rows = await SharedPublication.find({ status: 'published' })
    .select('collegeId collegeName branch semesterLabel academicYear')
    .lean();

  const collegeMap = new Map();
  const branchSet = new Set();
  const semesterSet = new Set();
  const yearSet = new Set();

  for (const r of rows) {
    if (r.collegeId) {
      const existing = collegeMap.get(r.collegeId);
      if (existing) {
        existing.count += 1;
        if (!existing.name && r.collegeName) existing.name = r.collegeName;
      } else {
        collegeMap.set(r.collegeId, { id: r.collegeId, name: r.collegeName || r.collegeId, count: 1 });
      }
    }
    if (r.branch) branchSet.add(r.branch);
    if (r.semesterLabel) semesterSet.add(r.semesterLabel);
    if (r.academicYear) yearSet.add(r.academicYear);
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        colleges: [...collegeMap.values()].sort((a, b) => b.count - a.count),
        branches: [...branchSet].sort(),
        semesters: [...semesterSet].sort(),
        academicYears: [...yearSet].sort().reverse(),
      },
      'Publication facets fetched successfully'
    )
  );
});

// Lookup by short shareCode (e.g. "BA7K9M") or direct ObjectId from a share link
const getPublicationByCode = asyncHandler(async (req, res) => {
  const raw = String(req.params.code || '').trim();
  if (!raw) throw new ApiError(400, 'Share code is required');

  const query = mongoose.isValidObjectId(raw)
    ? { $or: [{ _id: raw }, { shareCode: raw.toUpperCase() }] }
    : { shareCode: raw.toUpperCase() };

  const publication = await SharedPublication.findOne({
    $and: [
      query,
      { $or: [{ status: 'published' }, { publisherId: req.user._id }] },
    ],
  })
    .select(`${PUBLIC_FIELDS} status +snapshot`)
    .populate('publisherId', 'fullName username avatar');

  if (!publication) throw new ApiError(404, 'No shared setup found for that code or link');

  const myCopy = await SetupCopy.findOne({
    userId: req.user._id,
    publicationId: publication._id,
  }).select('localSetupId rating');

  return res
    .status(200)
    .json(new ApiResponse(200, { publication, myCopy }, 'Publication fetched successfully'));
});

export {
  publishSetup,
  refreshPublication,
  listPublications,
  getMyPublications,
  getPublicationById,
  getPublicationFacets,
  getPublicationByCode,
  unpublishPublication,
};