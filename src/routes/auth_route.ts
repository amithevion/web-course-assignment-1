import express from 'express';
const router = express.Router();
import httpStatus from 'http-status';
import { registerDoc } from '../common/register_doc';
import { validate } from '../common/validate';
import { ErrorResponseSchema, UserSchema } from '../contracts/schemas';
import {
  BAD_CREDENTIALS_MESSAGE,
  loginBodySchema,
  refreshTokenBodySchema,
  registerBodySchema,
  TokenPairSchema,
} from '../schemas/auth_schemas';
import { EMAIL_TAKEN_MESSAGE } from '../common/messages';
import {
  LOGIN_WINDOW_MINUTES,
  loginLimiter,
  MAX_FAILED_LOGINS,
  TOO_MANY_LOGINS_MESSAGE,
} from '../common/login_limiter';
import auth from '../controllers/auth_controller';

const userExample = {
  _id: '665f1c2e8a3b4c5d6e7f8091',
  name: 'Dana Levi',
  email: 'dana@example.com',
  role: 'user',
  createdAt: '2026-12-17T09:30:00.000Z',
  updatedAt: '2026-12-17T09:30:00.000Z',
  __v: 0,
} as const;

const tokenPairExample = {
  accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJfaWQiOiI2NjVmMWMyZTgifQ.YWNjZXNz',
  refreshToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJfaWQiOiI2NjVmMWMyZTgifQ.bmV3',
} as const;

const invalidRequest = { status: 'fail', message: 'invalid request' } as const;

const missingRefreshToken = {
  description: 'The body has no `refreshToken`, or it is not a text.',
  schema: ErrorResponseSchema,
  example: { status: 'fail', message: 'Refresh token is required.' },
} as const;

router.post('/register', validate({ body: registerBodySchema }), auth.register);
registerDoc({
  method: 'post',
  path: '/auth/register',
  summary: 'Register a new account (anyone)',
  description:
    'Creates a user with the role `user` and returns the saved user document, without the password. No token is returned: call `POST /auth/login` next. Password: 8 to 72 characters with at least one letter and one digit.',
  tags: ['Auth'],
  auth: 'public',
  request: { body: registerBodySchema },
  responses: {
    [httpStatus.CREATED]: {
      description: 'The account was created.',
      schema: UserSchema,
      example: userExample,
    },
    [httpStatus.CONFLICT]: {
      description: 'The email is already registered.',
      schema: ErrorResponseSchema,
      example: { status: 'fail', message: EMAIL_TAKEN_MESSAGE },
    },
  },
});

router.post('/login', validate({ body: loginBodySchema }), loginLimiter, auth.login);
registerDoc({
  method: 'post',
  path: '/auth/login',
  summary: 'Log in and get tokens (anyone)',
  description:
    'Returns an access token and a refresh token for the matching email and password. Send the access token as `Authorization: Bearer <token>`; it lasts 15 minutes by default. Keep the refresh token to get a new pair from `POST /auth/refresh-token`; one is stored per login, so each device has its own.',
  tags: ['Auth'],
  auth: 'public',
  request: { body: loginBodySchema },
  responses: {
    [httpStatus.OK]: {
      description: 'The credentials match.',
      schema: TokenPairSchema,
      example: tokenPairExample,
    },
    [httpStatus.UNAUTHORIZED]: {
      description: 'The email is unknown or the password does not match.',
      schema: ErrorResponseSchema,
      example: { status: 'fail', message: BAD_CREDENTIALS_MESSAGE },
    },
    [httpStatus.TOO_MANY_REQUESTS]: {
      description: `More than ${MAX_FAILED_LOGINS} failed logins from one IP address in ${LOGIN_WINDOW_MINUTES} minutes. \`Retry-After\` says how many seconds to wait.`,
      schema: ErrorResponseSchema,
      example: { status: 'fail', message: TOO_MANY_LOGINS_MESSAGE },
    },
  },
});

router.post('/logout', validate({ body: refreshTokenBodySchema }), auth.logout);
registerDoc({
  method: 'post',
  path: '/auth/logout',
  summary: 'Log out one device (anyone with a refresh token)',
  description:
    'Send the refresh token in the body. It stops working, so it cannot be refreshed again. Other devices of the same user stay logged in. The access token keeps working until it expires. A validly signed refresh token that is not stored (already logged out or rotated, or never issued) is treated as reuse: all refresh tokens of that user are cleared and the answer is 401.',
  tags: ['Auth'],
  auth: 'public',
  request: { body: refreshTokenBodySchema },
  responses: {
    [httpStatus.OK]: {
      description: 'The refresh token is no longer valid. The body is empty.',
      text: '',
    },
    [httpStatus.BAD_REQUEST]: missingRefreshToken,
    [httpStatus.UNAUTHORIZED]: {
      description:
        'The refresh token is invalid, expired, or was already used (reuse clears all of the user’s refresh tokens).',
      schema: ErrorResponseSchema,
      example: invalidRequest,
    },
  },
});

router.post('/refresh-token', validate({ body: refreshTokenBodySchema }), auth.refresh);
registerDoc({
  method: 'post',
  path: '/auth/refresh-token',
  summary: 'Swap a refresh token for a new pair (anyone with a refresh token)',
  description:
    'Send the refresh token in the body. Rotation: a refresh token works once. The response holds a new access token and a new refresh token, and the one sent stops working. If a token that is no longer stored is sent again (it may have been stolen), every refresh token of that user is cleared and the answer is 401, so all of their devices must log in again.',
  tags: ['Auth'],
  auth: 'public',
  request: { body: refreshTokenBodySchema },
  responses: {
    [httpStatus.OK]: {
      description: 'A new token pair.',
      schema: TokenPairSchema,
      example: tokenPairExample,
    },
    [httpStatus.BAD_REQUEST]: missingRefreshToken,
    [httpStatus.UNAUTHORIZED]: {
      description:
        'The refresh token is invalid, expired, or was already used (reuse clears all of the user’s refresh tokens).',
      schema: ErrorResponseSchema,
      example: invalidRequest,
    },
  },
});

export = router;
