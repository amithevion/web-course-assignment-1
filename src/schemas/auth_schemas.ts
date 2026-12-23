import { z } from 'zod';
import '../common/openapi_extend';
import {
  exceedsPasswordBytes,
  MAX_PASSWORD_CHARACTERS,
  MIN_PASSWORD_CHARACTERS,
  PASSWORD_LENGTH_MESSAGE,
} from '../common/password_rules';

export const BAD_CREDENTIALS_MESSAGE = 'bad email or password';

const emailSchema = z
  .string({ error: 'Email must be a valid email address.' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Email must be a valid email address.' }));

const passwordSchema = z
  .string({ error: 'Password is required.' })
  .min(MIN_PASSWORD_CHARACTERS, { error: PASSWORD_LENGTH_MESSAGE, abort: true })
  .max(MAX_PASSWORD_CHARACTERS, { error: PASSWORD_LENGTH_MESSAGE, abort: true })
  .refine((value) => !exceedsPasswordBytes(value), { error: PASSWORD_LENGTH_MESSAGE })
  .refine((value) => /\p{L}/u.test(value), { error: 'Password must include a letter.' })
  .refine((value) => /\d/.test(value), { error: 'Password must include a digit.' });

export const registerBodySchema = z
  .object({
    name: z
      .string({ error: 'Name must be 1 to 60 characters.' })
      .trim()
      .min(1, { error: 'Name must be 1 to 60 characters.' })
      .max(60, { error: 'Name must be 1 to 60 characters.' }),
    email: emailSchema,
    password: passwordSchema,
  })
  .openapi('RegisterRequest', {
    example: { name: 'Dana Levi', email: 'dana@example.com', password: 'Secret123' },
  });

export const loginBodySchema = z
  .object({
    email: emailSchema,
    password: z
      .string({ error: 'Password is required.' })
      .min(1, { error: 'Password is required.' }),
  })
  .openapi('LoginRequest', {
    example: { email: 'dana@example.com', password: 'Secret123' },
  });

export const refreshTokenBodySchema = z
  .object({
    refreshToken: z
      .string({ error: 'Refresh token is required.' })
      .min(1, { error: 'Refresh token is required.' }),
  })
  .openapi('RefreshTokenRequest', {
    example: {
      refreshToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJfaWQiOiI2NjVmMWMyZTgifQ.bmV3',
    },
  });

export type RegisterBody = z.output<typeof registerBodySchema>;
export type LoginBody = z.output<typeof loginBodySchema>;
export type RefreshTokenBody = z.output<typeof refreshTokenBodySchema>;

export const TokenPairSchema = z
  .object({
    accessToken: z.string().openapi({
      description: 'Short-lived. Send as `Authorization: Bearer <token>`.',
    }),
    refreshToken: z.string().openapi({
      description:
        'Single use: send it in the body of `POST /auth/refresh-token` for a new pair, or of `POST /auth/logout`.',
    }),
  })
  .openapi('TokenPair', {
    example: {
      accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJfaWQiOiI2NjVmMWMyZTgifQ.YWNjZXNz',
      refreshToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJfaWQiOiI2NjVmMWMyZTgifQ.bmV3',
    },
  });
