import express from 'express';
const router = express.Router();
import { registerDoc } from '../common/register_doc';
import { validate } from '../common/validate';
import { ErrorResponseSchema, UserDtoSchema } from '../contracts/schemas';
import {
  AuthResultSchema,
  BAD_CREDENTIALS_MESSAGE,
  loginBodySchema,
  refreshBodySchema,
  registerBodySchema,
  TokenPairSchema,
} from '../schemas/auth_schemas';
import auth from '../controllers/auth_controller';

const userExample = {
  id: '665f1c2e8a3b4c5d6e7f8091',
  name: 'Dana Levi',
  email: 'dana@example.com',
  role: 'user',
  createdAt: '2026-12-17T09:30:00.000Z',
} as const;

const tokenPairExample = {
  accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2NjVmMWMyZTgifQ.YWNjZXNz',
  refreshToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2NjVmMWMyZTgifQ.bmV3',
  expiresIn: '15m',
} as const;

const sessionExpiredExample = {
  error: { code: 'UNAUTHORIZED', message: 'Your session has expired. Log in again.' },
} as const;

router.post('/auth/register', validate({ body: registerBodySchema }), auth.register);
registerDoc({
  method: 'post',
  path: '/auth/register',
  summary: 'Register a new account (anyone)',
  description:
    'Creates a user with the role `user` and returns it. No token is returned: call `POST /auth/login` next. Password: 8 to 72 characters with at least one letter and one digit.',
  tags: ['Auth'],
  auth: 'public',
  request: { body: registerBodySchema },
  responses: {
    201: {
      description: 'The account was created.',
      schema: UserDtoSchema,
      example: userExample,
    },
    409: {
      description: 'The email is already registered.',
      schema: ErrorResponseSchema,
      example: { error: { code: 'CONFLICT', message: 'This email is already registered.' } },
    },
  },
});

router.post('/auth/login', validate({ body: loginBodySchema }), auth.login);
registerDoc({
  method: 'post',
  path: '/auth/login',
  summary: 'Log in and get tokens (anyone)',
  description:
    'Returns an access token and a refresh token for the matching email and password. Send the access token as `Authorization: JWT <token>` or `Bearer <token>`; it lasts 15 minutes by default. Keep the refresh token to get a new pair from `POST /auth/refresh`; one is stored per login, so each device has its own.',
  tags: ['Auth'],
  auth: 'public',
  request: { body: loginBodySchema },
  responses: {
    200: {
      description: 'The credentials match.',
      schema: AuthResultSchema,
      example: { user: userExample, ...tokenPairExample },
    },
    401: {
      description: 'The email is unknown or the password does not match.',
      schema: ErrorResponseSchema,
      example: { error: { code: 'UNAUTHORIZED', message: BAD_CREDENTIALS_MESSAGE } },
    },
  },
});

router.post('/auth/refresh', validate({ body: refreshBodySchema }), auth.refresh);
registerDoc({
  method: 'post',
  path: '/auth/refresh',
  summary: 'Swap a refresh token for a new pair (anyone with a refresh token)',
  description:
    'Rotation: a refresh token works once. The response holds a new access token and a new refresh token, and the posted one stops working. If a token that is no longer stored is posted again (it may have been stolen), every refresh token of that user is cleared and the answer is 401, so all of their devices must log in again.',
  tags: ['Auth'],
  auth: 'public',
  request: { body: refreshBodySchema },
  responses: {
    200: {
      description: 'A new token pair.',
      schema: TokenPairSchema,
      example: tokenPairExample,
    },
    401: {
      description: 'The refresh token is invalid, expired, or was already used.',
      schema: ErrorResponseSchema,
      example: sessionExpiredExample,
    },
  },
});

router.post('/auth/logout', validate({ body: refreshBodySchema }), auth.logout);
registerDoc({
  method: 'post',
  path: '/auth/logout',
  summary: 'Log out one device (anyone with a refresh token)',
  description:
    'Invalidates the posted refresh token, so it cannot be refreshed again. Other devices of the same user stay logged in. The access token keeps working until it expires. A validly signed refresh token that is not stored (already logged out or rotated, or never issued) is treated as reuse: all refresh tokens of that user are cleared and the answer is 401.',
  tags: ['Auth'],
  auth: 'public',
  request: { body: refreshBodySchema },
  responses: {
    204: { description: 'The refresh token is no longer valid.' },
    401: {
      description:
        'The refresh token is invalid, expired, or was already used (reuse clears all of the user’s refresh tokens).',
      schema: ErrorResponseSchema,
      example: sessionExpiredExample,
    },
  },
});

export = router;
