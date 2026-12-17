import { Router } from 'express';
import { signAccessToken } from '../../common/auth/token.js';
import { defineRoute } from '../../common/http/define-route.js';
import { config } from '../../config/env.js';
import { ErrorResponseSchema } from '../../contracts/schemas.js';
import { userRepository } from '../users/user.repository.js';
import { createUserService } from '../users/user.service.js';
import { createAuthController } from './auth.controller.js';
import { AuthResultSchema, loginBodySchema, registerBodySchema } from './auth.schemas.js';
import { BAD_CREDENTIALS_MESSAGE, createAuthService } from './auth.service.js';

const users = createUserService({ repository: userRepository, bcryptRounds: config.BCRYPT_ROUNDS });
const authService = createAuthService({
  users,
  signToken: signAccessToken,
  expiresIn: config.JWT_EXPIRES_IN,
});
const controller = createAuthController(authService);

const authResultExample = {
  user: {
    id: '665f1c2e8a3b4c5d6e7f8091',
    name: 'Dana Levi',
    email: 'dana@example.com',
    role: 'user',
    createdAt: '2026-12-17T09:30:00.000Z',
  },
  token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2NjVmMWMyZTgifQ.c2lnbmF0dXJl',
  expiresIn: '1d',
} as const;

export const authRouter: Router = Router();

defineRoute(authRouter, {
  method: 'post',
  path: '/auth/register',
  summary: 'Register a new account (anyone)',
  description:
    'Creates a user with the role `user` and returns a token, so you can call protected routes at once. Password: 8 to 72 characters with at least one letter and one digit.',
  tags: ['Auth'],
  auth: 'public',
  request: { body: registerBodySchema },
  responses: {
    201: {
      description: 'The account was created.',
      schema: AuthResultSchema,
      example: authResultExample,
    },
    409: {
      description: 'The email is already registered.',
      schema: ErrorResponseSchema,
      example: { error: { code: 'CONFLICT', message: 'This email is already registered.' } },
    },
  },
  handler: controller.register,
});

defineRoute(authRouter, {
  method: 'post',
  path: '/auth/login',
  summary: 'Log in and get a token (anyone)',
  description: 'Returns a token for the matching email and password. Copy it into Authorize.',
  tags: ['Auth'],
  auth: 'public',
  request: { body: loginBodySchema },
  responses: {
    200: {
      description: 'The credentials match.',
      schema: AuthResultSchema,
      example: authResultExample,
    },
    401: {
      description: 'The email is unknown or the password does not match.',
      schema: ErrorResponseSchema,
      example: { error: { code: 'UNAUTHORIZED', message: BAD_CREDENTIALS_MESSAGE } },
    },
  },
  handler: controller.login,
});
