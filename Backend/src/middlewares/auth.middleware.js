import jwt from "jsonwebtoken";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { User } from "../models/user.model.js";
import { SESSION_DAYS, SESSION_RENEW_AFTER_SECONDS } from "../utils/constants.js";
import { loginCookieOptions } from "../utils/cookies.js";

// In-memory cache: maps userId -> { user, expiresAt }
const userCache = new Map();
const CACHE_TTL_MS = 60 * 1000; // 60 seconds

// Optional helper to clear a user's cache on password change or logout
export const clearUserCache = (userId) => {
  if (userId) userCache.delete(String(userId));
};

// Periodic cleanup every 5 minutes to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [key, val] of userCache.entries()) {
    if (val.expiresAt <= now) userCache.delete(key);
  }
}, 5 * 60 * 1000).unref();

const readToken = (req) => {
  const header = req.header("Authorization");
  if (typeof header === "string") {
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (match) return match[1].trim();
  }
  return req.cookies?.accessToken || null;
};

export const verifyJWT = asyncHandler(async (req, res, next) => {
  const token = readToken(req);
  if (!token) {
    throw new ApiError(401, "Unauthorized request: no access token");
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }

  const userId = decoded?._id;
  const now = Date.now();
  const cached = userCache.get(String(userId));

  let user;
  if (cached && cached.expiresAt > now) {
    user = cached.user;
  } else {
    user = await User.findById(userId).select("-password").lean();
    if (user) {
      userCache.set(String(userId), { user, expiresAt: now + CACHE_TTL_MS });
    }
  }

  if (!user) {
    throw new ApiError(401, "Invalid access token");
  }

  // A scheduled-for-deletion account cannot use old tokens
  if (user.isDeleted) {
    userCache.delete(String(userId));
    throw new ApiError(401, "This account is scheduled for deletion. Log in again to restore it.");
  }
  if (user.isActive === false) {
    userCache.delete(String(userId));
    throw new ApiError(403, "This account is not active. Please contact the administrator.");
  }

  // Tokens issued before a password change, force-logout, or deactivation stop working.
  if (typeof decoded.tokenVersion === "number" && decoded.tokenVersion !== (user.tokenVersion ?? 0)) {
    userCache.delete(String(userId));
    throw new ApiError(401, "Session is no longer valid. Please log in again.");
  }
  if (user.passwordChangedAt) {
    const changedAtSeconds = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
    if (typeof decoded.iat === "number" && decoded.iat < changedAtSeconds) {
      userCache.delete(String(userId));
      throw new ApiError(401, "Password was changed. Please log in again.");
    }
  }

  // Slide the 365-day window forward at most once per 24h on active use.
  const nowSec = Math.floor(now / 1000);
  if (typeof decoded.iat === "number" && nowSec - decoded.iat >= SESSION_RENEW_AFTER_SECONDS) {
    const refreshedToken = jwt.sign(
      { _id: user._id, tokenVersion: user.tokenVersion ?? 0 },
      process.env.ACCESS_TOKEN_SECRET,
      { expiresIn: `${SESSION_DAYS}d` }
    );
    res.setHeader("X-Refreshed-Token", refreshedToken);
    res.cookie("accessToken", refreshedToken, loginCookieOptions);
  }

  req.user = user;
  next();
});