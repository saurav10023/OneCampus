import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { SCHEDULE_EDIT_RATE_LIMIT } from '../utils/constants.js';

const limited = (message, max, windowMs = 15 * 60 * 1000, skipSuccessfulRequests = true) =>
  rateLimit({
    windowMs,
    max,
    skipSuccessfulRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, statusCode: 429, message, errors: [] },
  });

export const loginLimiter = limited('Too many login attempts. Please try again after 15 minutes.', 20);
export const registerLimiter = limited('Too many sign-up attempts. Please try again later.', 20);
export const scheduleEditLimiter = rateLimit({
  windowMs: SCHEDULE_EDIT_RATE_LIMIT.WINDOW_MS,
  max: SCHEDULE_EDIT_RATE_LIMIT.MAX_REQUESTS,
  keyGenerator: (req) => (req.user?._id ? String(req.user._id) : ipKeyGenerator(req.ip)),
  skip: (req) => req.method === 'GET' || req.method === 'HEAD',
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, statusCode: 429, message: 'Too many schedule edits. Please wait a moment before trying again.', errors: [] },
});