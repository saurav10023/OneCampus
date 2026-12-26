import { SESSION_DAYS } from "./constants.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const isProduction = process.env.NODE_ENV === "production";

// Used for both setting and clearing cookies so clearCookie attributes match.
export const baseCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  path: "/",
};

// maxAge is excluded from baseCookieOptions because clearCookie would treat it as a future expiry.
export const loginCookieOptions = {
  ...baseCookieOptions,
  maxAge: SESSION_DAYS * DAY_MS,
};
