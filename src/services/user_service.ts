import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { EMAIL_TAKEN_MESSAGE } from '../common/messages';
import { exceedsPasswordBytes, PASSWORD_LENGTH_MESSAGE } from '../common/password_rules';
import type { Role } from '../contracts/dto';
import User from '../models/user_model';
import type { IUser } from '../models/user_model';
import { isExpiredToken, issuedAtOf } from './token_service';

/** A user as the API sends it: the stored document without `password` and `refresh_tokens` (INV-8). */
export type StoredUser = Omit<IUser, 'password' | 'refresh_tokens'> & {
  _id: mongoose.Types.ObjectId;
  __v: number;
};

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: Role;
}

/** Either the saved user, or why it could not be created (the handler answers 400 with the text). */
export type CreateUserResult = { user: StoredUser } | { error: string };

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

// A valid bcrypt hash (cost 10, the cost createUser uses) of a random string nobody knows. It was
// generated once and committed; it protects nothing. verifyCredentials compares against it when
// the email is unknown, so both failures cost one compare and nothing is hashed or cached at run time.
const UNKNOWN_EMAIL_HASH = '$2b$10$k0/JZOwh7GBVGfexwkKmiOwZv4/BGFi6ZojoQyOBtGIUFg99Qlqa2';

/** The saved document without the hash and the refresh tokens (INV-8). Copies nothing by name, so a new field shows up by itself. */
function withoutSecrets(doc: { toObject(): unknown }): StoredUser {
  const saved = doc.toObject() as Record<string, unknown>;
  delete saved.password;
  delete saved.refresh_tokens;
  return saved as unknown as StoredUser;
}

/**
 * Registration steps of lecture 02 A s20-23: look the email up, `bcrypt.genSalt(10)`,
 * `bcrypt.hash`, `new User({...}).save()` (INV-7). A taken email or a password over 72 bytes is
 * `{ error }`. The unique index is the backstop for two registrations at once.
 */
export async function createUser({
  name,
  email,
  password,
  role,
}: CreateUserInput): Promise<CreateUserResult> {
  // The HTTP schema checks this too; this guard covers callers that skip it (seed, admin tools).
  if (exceedsPasswordBytes(password)) return { error: PASSWORD_LENGTH_MESSAGE };
  if ((await User.findOne({ email })) != null) return { error: EMAIL_TAKEN_MESSAGE };
  const salt = await bcrypt.genSalt(10);
  const encryptedPassword = await bcrypt.hash(password, salt);
  try {
    const user = new User({ name, email, password: encryptedPassword, role });
    return { user: withoutSecrets(await user.save()) };
  } catch (error) {
    if ((error as { code?: unknown }).code === 11000) return { error: EMAIL_TAKEN_MESSAGE };
    throw error;
  }
}

/** The id and role of the user when email and password match, otherwise null (never says which part failed). */
export async function verifyCredentials(
  email: string,
  password: string,
): Promise<{ _id: string; role: Role } | null> {
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password').lean();
  const match = await bcrypt.compare(password, user?.password ?? UNKNOWN_EMAIL_HASH);
  return user && match ? { _id: String(user._id), role: user.role } : null;
}

/**
 * Most refresh tokens a user keeps (one per device). Past this, the token with the oldest issue
 * time (`iat`) is dropped, and the device that held it is treated as a reuse on its next refresh.
 */
export const MAX_REFRESH_TOKENS = 10;

/**
 * An expired token is only pruned once it expired this long ago, so a token that
 * `verifyRefreshToken` accepted a moment before its `exp` is still there when its rotation is saved.
 */
export const EXPIRED_TOKEN_GRACE_SECONDS = 60;

/**
 * The refresh tokens to store (row U11): the expired ones are dropped, then, past
 * `MAX_REFRESH_TOKENS`, the tokens with the oldest `iat` are dropped. The position in the array
 * does not decide, because a refresh replaces a token in place (02 A s41): a device that logged in
 * first but refreshed recently sits near the front and must not be the one cut. Tokens issued in
 * the same second (or with no readable `iat`) are told apart by position, the earlier one first.
 * The kept tokens stay in their order. Login and refresh call it just before `save()`.
 */
export function pruneRefreshTokens(tokens: string[]): string[] {
  const live = tokens.filter((token) => !isExpiredToken(token, EXPIRED_TOKEN_GRACE_SECONDS));
  const excess = live.length - MAX_REFRESH_TOKENS;
  if (excess <= 0) return live;
  const dropped = new Set(
    live
      .map((token, index) => ({ index, issuedAt: issuedAtOf(token) }))
      .sort((a, b) => a.issuedAt - b.issuedAt || a.index - b.index)
      .slice(0, excess)
      .map(({ index }) => index),
  );
  return live.filter((_, index) => !dropped.has(index));
}

const MAX_SAVE_ATTEMPTS = 10;

/**
 * Runs `change`, which loads a user, edits it and calls `save()`. The `User` schema has
 * `optimisticConcurrency`, so a `save()` fails with a `VersionError` when another request saved
 * the same user in between; this reloads and runs `change` again, so the decision (is the token
 * still stored?) is always made on the current document. That is what keeps a refresh token
 * single use when two requests carry it at once: the one that saves second finds the token gone.
 */
export async function retryOnVersionError<T>(change: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await change();
    } catch (error) {
      if (!(error instanceof mongoose.Error.VersionError) || attempt >= MAX_SAVE_ATTEMPTS) {
        throw error;
      }
    }
  }
}

/** The id and current role of a user, or null when there is none (AD-4). */
export async function findAuthUser(id: string): Promise<Express.AuthUser | null> {
  if (!OBJECT_ID.test(id)) return null;
  const doc = await User.findById(id).select('role').lean();
  return doc ? { _id: id, role: doc.role } : null;
}

/** Data access for Half B's admin routes and seed (pair contract 3.4). */
export interface UserAdmin {
  /** Every user, oldest first. */
  list(): Promise<StoredUser[]>;
  /** The updated user, or null for an unknown id. */
  setRole(id: string, role: Role): Promise<StoredUser | null>;
  /** Deletes only the user document; false for an unknown id. */
  remove(id: string): Promise<boolean>;
  exists(id: string): Promise<boolean>;
  /** Hashes the password; `{ error }` for a registered email. */
  createUser(input: CreateUserInput): Promise<CreateUserResult>;
}

export const userAdmin: UserAdmin = {
  async list() {
    return User.find().sort({ createdAt: 1, _id: 1 }).lean<StoredUser[]>();
  },

  async setRole(id, role) {
    if (!OBJECT_ID.test(id)) return null;
    return User.findByIdAndUpdate(
      id,
      { role },
      { returnDocument: 'after', runValidators: true },
    ).lean<StoredUser>();
  },

  async remove(id) {
    return OBJECT_ID.test(id) && (await User.deleteOne({ _id: id })).deletedCount === 1;
  },

  async exists(id) {
    return OBJECT_ID.test(id) && (await User.exists({ _id: id })) !== null;
  },

  createUser,
};
