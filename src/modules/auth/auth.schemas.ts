import { z } from 'zod';
import '../../common/openapi/extend.js';
import { UserDtoSchema } from '../../contracts/schemas.js';
import {
  exceedsPasswordBytes,
  MAX_PASSWORD_CHARACTERS,
  MIN_PASSWORD_CHARACTERS,
  PASSWORD_LENGTH_MESSAGE,
} from '../users/password-rules.js';

/** Shown when login fails; the same text for an unknown email and a wrong password. */
export const BAD_CREDENTIALS_MESSAGE = 'Email or password is incorrect.';

const emailSchema = z
  .string({ error: 'Email must be a valid email address.' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Email must be a valid email address.' }));

const passwordSchema = z
  .string({ error: 'Password is required.' })
  .min(MIN_PASSWORD_CHARACTERS, { error: PASSWORD_LENGTH_MESSAGE, abort: true })
  // The character limit shows as maxLength in OpenAPI; the byte check is the one bcrypt needs.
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

export type RegisterBody = z.output<typeof registerBodySchema>;
export type LoginBody = z.output<typeof loginBodySchema>;

export const AuthResultSchema = z
  .object({
    user: UserDtoSchema,
    token: z.string().openapi({ description: 'Send as `Authorization: Bearer <token>`.' }),
    expiresIn: z.string().openapi({ description: 'How long the token lasts, e.g. 1d.' }),
  })
  .openapi('AuthResult', {
    example: {
      user: {
        id: '665f1c2e8a3b4c5d6e7f8091',
        name: 'Dana Levi',
        email: 'dana@example.com',
        role: 'user',
        createdAt: '2026-12-17T09:30:00.000Z',
      },
      token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2NjVmMWMyZTgifQ.c2lnbmF0dXJl',
      expiresIn: '1d',
    },
  });
