import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { signAccessToken } from '../../services/token_service';
import type { Role } from '../../contracts/dto';
import Movie from '../../models/movie_model';

/** Password of every user made by `createUser` unless you pass another. */
export const TEST_PASSWORD = 'Passw0rd-test';

let counter = 0;
let cachedHash: string | undefined;

/** A user as the API sends it (the stored document without `password`), with string dates. */
export interface CreatedUser {
  _id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface CreateUserOptions {
  role?: Role;
  name?: string;
  email?: string;
  password?: string;
  /** Stored `createdAt`; defaults to now. */
  createdAt?: Date;
}

/**
 * Inserts a User straight into the `users` collection and signs a token for it, for 401/403
 * tests that do not go through register or login.
 */
export async function createUser(
  options: CreateUserOptions = {},
): Promise<{ user: CreatedUser; token: string; password: string }> {
  counter += 1;
  const role = options.role ?? 'user';
  const password = options.password ?? TEST_PASSWORD;
  const hash =
    options.password === undefined
      ? (cachedHash ??= bcrypt.hashSync(password, 4))
      : bcrypt.hashSync(password, 4);
  const now = options.createdAt ?? new Date();
  const doc = {
    _id: new mongoose.Types.ObjectId(),
    name: options.name ?? `Test User ${counter}`,
    email: (options.email ?? `user-${counter}@example.com`).toLowerCase(),
    password: hash,
    role,
    createdAt: now,
    updatedAt: now,
    // Mongoose writes `__v: 0` on every save; optimisticConcurrency compares it (story 1.11).
    __v: 0,
  };
  await mongoose.connection.collection('users').insertOne(doc);
  const user: CreatedUser = {
    _id: doc._id.toHexString(),
    name: doc.name,
    email: doc.email,
    role,
    createdAt: now.toISOString(),
  };
  return { user, token: signAccessToken(user._id), password };
}

/** Inserts a raw movie document through the contract movie schema (no Half B code involved). */
export async function insertMovie(overrides: Record<string, unknown> = {}) {
  counter += 1;
  return Movie.create({
    title: `Test Movie ${counter}`,
    releaseYear: 2000,
    genres: ['Drama'],
    director: 'Test Director',
    actors: [],
    description: '',
    createdBy: new mongoose.Types.ObjectId(),
    ...overrides,
  });
}
