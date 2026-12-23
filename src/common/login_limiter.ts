import { MemoryStore, rateLimit } from 'express-rate-limit';
import httpStatus from 'http-status';
import { sendError } from './send_error';

export const MAX_FAILED_LOGINS = 10;
export const LOGIN_WINDOW_MINUTES = 15;
export const TOO_MANY_LOGINS_MESSAGE = 'Too many failed logins. Try again later.';

export const failedLogins = new MemoryStore();

// Counts only wrong credentials, per IP address. A restart clears the count.
export const loginLimiter = rateLimit({
  windowMs: LOGIN_WINDOW_MINUTES * 60 * 1000,
  limit: MAX_FAILED_LOGINS,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  store: failedLogins,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== httpStatus.UNAUTHORIZED,
  handler: (_req, res) =>
    void sendError(res, TOO_MANY_LOGINS_MESSAGE, httpStatus.TOO_MANY_REQUESTS),
});
