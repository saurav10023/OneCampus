import mongoose from 'mongoose';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import Setup from '../models/TimeTable/setup.model.js';

// In-memory cache for owned setup documents to prevent parallel GET query stampedes
const setupCache = new Map();
const SETUP_CACHE_TTL = 30 * 1000; // 30 seconds

export const clearSetupCache = (setupId) => {
  if (!setupId) return;
  const idStr = String(setupId);
  for (const key of setupCache.keys()) {
    if (key.startsWith(idStr)) setupCache.delete(key);
  }
};

// Periodic garbage collection every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, val] of setupCache.entries()) {
    if (val.expiresAt <= now) setupCache.delete(key);
  }
}, 5 * 60 * 1000).unref();

// Never trust a client-supplied setup id: ownership is checked in the query itself
const loadOwnedSetup = asyncHandler(async (req, _res, next) => {
  const { setupId } = req.params;

  if (!mongoose.isValidObjectId(setupId)) {
    throw new ApiError(400, 'Invalid setup id');
  }

  const cacheKey = `${setupId}:${req.user._id}`;
  const now = Date.now();
  const cached = setupCache.get(cacheKey);

  let setup;
  if (cached && cached.expiresAt > now) {
    setup = cached.setup;
  } else {
    setup = await Setup.findOne({ _id: setupId, ownerId: req.user._id });
    if (setup) {
      setupCache.set(cacheKey, { setup, expiresAt: now + SETUP_CACHE_TTL });
    }
  }

  // 404 (not 403) so other users' setup ids are not revealed
  if (!setup) throw new ApiError(404, 'Setup not found');

  req.setup = setup;
  next();
});

export { loadOwnedSetup };
