import bcrypt from 'bcrypt';
import { ConflictError, NotFoundError, ValidationError } from '../common/errors';
import { USER_NOT_FOUND_MESSAGE } from '../common/messages';
import { toPage } from '../common/paging';
import type { Paging } from '../common/paging';
import { exceedsPasswordBytes, PASSWORD_LENGTH_MESSAGE } from '../common/password_rules';
import { config } from '../config/env';
import type { Page, Role, UserDto } from '../contracts/dto';
import { UserModel } from '../models/user_model';
import { isExpiredToken } from './token_service';

/** What the user DTO is built from: a stored user, with or without its hash. */
export interface StoredUser {
  _id: { toString(): string };
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: Role;
}

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

// Compared when the email is unknown so both failures cost about the same time.
const decoyHash = bcrypt.hashSync('decoy-password-1', config.BCRYPT_ROUNDS);

/** Maps a stored user to the public shape. Copies fields one by one, so the hash can never leak (INV-8). */
export function toUserDto(user: StoredUser): UserDto {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

/**
 * Hashes the password with bcrypt and stores the user (INV-7). Throws ConflictError on a
 * duplicate email and ValidationError for a password over 72 bytes.
 */
export async function createUser({
  name,
  email,
  password,
  role,
}: CreateUserInput): Promise<UserDto> {
  // The HTTP schema checks this too; this guard covers callers that skip it (seed, admin tools).
  if (exceedsPasswordBytes(password)) {
    throw new ValidationError('Request is invalid.', [
      { path: 'password', message: PASSWORD_LENGTH_MESSAGE },
    ]);
  }
  const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);
  try {
    return toUserDto(await UserModel.create({ name, email, passwordHash, role }));
  } catch (error) {
    if ((error as { code?: unknown }).code === 11000) {
      throw new ConflictError('This email is already registered.');
    }
    throw error;
  }
}

/** The user when email and password match, otherwise null (never says which part failed). */
export async function verifyCredentials(email: string, password: string): Promise<UserDto | null> {
  const record = await UserModel.findOne({ email: email.trim().toLowerCase() })
    .select('+passwordHash')
    .lean();
  const matches = await bcrypt.compare(password, record?.passwordHash ?? decoyHash);
  return record && matches ? toUserDto(record) : null;
}

/**
 * Most refresh tokens a user keeps (one per device). Past this, the least recently issued or
 * rotated token is dropped, and the device that held it is treated as a reuse on its next refresh.
 */
export const MAX_REFRESH_TOKENS = 10;

/**
 * An expired token is only pruned once it expired this long ago. A token that `verifyRefreshToken`
 * accepted a moment before its `exp` can then not be pruned by a concurrent cleanup before its
 * rotation write lands.
 */
export const EXPIRED_TOKEN_GRACE_SECONDS = 60;

/**
 * Removes the user's expired refresh tokens, matched by value so it never touches a live one.
 * Best effort: housekeeping must not fail a request, and a failed refresh after its token was
 * already rotated would sign every device out on the next try, so an error is logged and dropped.
 */
async function dropExpiredRefreshTokens(userId: string): Promise<void> {
  try {
    const user = await UserModel.findById(userId).select('+refreshTokens').lean();
    const expired = (user?.refreshTokens ?? []).filter((token) =>
      isExpiredToken(token, EXPIRED_TOKEN_GRACE_SECONDS),
    );
    if (expired.length === 0) return;
    await UserModel.updateOne(
      { _id: userId },
      { $pull: { refreshTokens: { $in: expired } } },
      { timestamps: false },
    );
  } catch (error) {
    console.error('Could not drop expired refresh tokens:', error);
  }
}

/**
 * Adds a refresh token to the user's valid ones (one per device). Long-expired tokens are dropped
 * first, then the new one is pushed at the end and the array is cut to the newest
 * `MAX_REFRESH_TOKENS`, so the least recently issued or rotated token is the one forgotten.
 */
export async function storeRefreshToken(userId: string, token: string): Promise<void> {
  if (!OBJECT_ID.test(userId)) return;
  await dropExpiredRefreshTokens(userId);
  await UserModel.updateOne(
    { _id: userId },
    { $push: { refreshTokens: { $each: [token], $slice: -MAX_REFRESH_TOKENS } } },
    { timestamps: false },
  );
}

/**
 * Removes the token from the user's valid ones in one atomic `$pull` that matches the token, and
 * says whether this call removed it. Of two requests with the same token, only one sees `true`,
 * so a refresh token is single use even under concurrency.
 */
export async function consumeRefreshToken(userId: string, token: string): Promise<boolean> {
  if (!OBJECT_ID.test(userId)) return false;
  const result = await UserModel.updateOne(
    { _id: userId, refreshTokens: token },
    { $pull: { refreshTokens: token } },
    { timestamps: false },
  );
  return result.modifiedCount === 1;
}

/**
 * Swaps `oldToken` for `nextToken` in one atomic write: the filter matches the user only while
 * `oldToken` is stored, and the update pipeline removes it and appends `nextToken` at the end
 * (then keeps the newest `MAX_REFRESH_TOKENS`), so a device that keeps refreshing keeps moving
 * away from the front where the cap cuts, and there is no moment with no token or with both.
 * Returns the user's current role, or null when this call did not swap (the token was never
 * stored or was swapped or removed before, or there is no such user). Of two requests with the
 * same token, only one gets a result.
 */
export async function rotateRefreshToken(
  userId: string,
  oldToken: string,
  nextToken: string,
): Promise<{ role: Role } | null> {
  if (!OBJECT_ID.test(userId)) return null;
  // `$literal` keeps a token that starts with `$` from being read as a field path.
  const user = await UserModel.findOneAndUpdate(
    { _id: userId, refreshTokens: oldToken },
    [
      {
        $set: {
          refreshTokens: {
            $slice: [
              {
                $concatArrays: [
                  {
                    $filter: {
                      input: '$refreshTokens',
                      cond: { $ne: ['$$this', { $literal: oldToken }] },
                    },
                  },
                  [{ $literal: nextToken }],
                ],
              },
              -MAX_REFRESH_TOKENS,
            ],
          },
        },
      },
    ],
    { projection: { role: 1 }, timestamps: false, updatePipeline: true },
  ).lean();
  if (!user) return null;
  // The new token is not expired, so this only removes old ones; it matches by value, so it
  // cannot undo a concurrent swap, and it never fails the request.
  await dropExpiredRefreshTokens(userId);
  return { role: user.role };
}

/** Forgets every refresh token of the user, so each of their devices must log in again. */
export async function clearRefreshTokens(userId: string): Promise<void> {
  if (!OBJECT_ID.test(userId)) return;
  await UserModel.updateOne(
    { _id: userId },
    { $set: { refreshTokens: [] } },
    { timestamps: false },
  );
}

/** The user's public profile, or null for an unknown or malformed id. */
export async function getUserById(id: string): Promise<UserDto | null> {
  if (!OBJECT_ID.test(id)) return null;
  const record = await UserModel.findById(id).lean();
  return record ? toUserDto(record) : null;
}

/** The id and current role of a user, or null when there is none (AD-4). */
export async function findAuthUser(id: string): Promise<Express.AuthUser | null> {
  if (!OBJECT_ID.test(id)) return null;
  const doc = await UserModel.findById(id).select('role').lean();
  return doc ? { id, role: doc.role } : null;
}

/** Display names by user id. Unknown, malformed and deleted ids are left out of the map. */
export async function userNamesByIds(ids: string[]): Promise<Map<string, string>> {
  const valid = [...new Set(ids.filter((id) => OBJECT_ID.test(id)))];
  if (valid.length === 0) return new Map();
  const docs = await UserModel.find({ _id: { $in: valid } })
    .select('name')
    .lean();
  return new Map(docs.map((doc) => [String(doc._id), doc.name]));
}

/** Data access for Half B's admin routes and seed (pair contract 3.4). */
export interface UserAdmin {
  /** One page of users, oldest first. */
  list(paging: Paging): Promise<Page<UserDto>>;
  /** Throws NotFoundError for an unknown id. */
  setRole(id: string, role: Role): Promise<UserDto>;
  /** Deletes only the user document; throws NotFoundError for an unknown id. */
  remove(id: string): Promise<void>;
  exists(id: string): Promise<boolean>;
  /** Hashes the password; throws ConflictError for a registered email. */
  createUser(input: CreateUserInput): Promise<UserDto>;
}

export const userAdmin: UserAdmin = {
  async list({ page, limit }) {
    // The offset comes from page and limit, so a caller's stale `skip` cannot disagree with meta.page.
    const [docs, total] = await Promise.all([
      UserModel.find()
        .sort({ createdAt: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      UserModel.countDocuments(),
    ]);
    return toPage(docs.map(toUserDto), total, page, limit);
  },

  async setRole(id, role) {
    const doc = OBJECT_ID.test(id)
      ? await UserModel.findByIdAndUpdate(
          id,
          { role },
          { returnDocument: 'after', runValidators: true },
        ).lean()
      : null;
    if (!doc) throw new NotFoundError(USER_NOT_FOUND_MESSAGE);
    return toUserDto(doc);
  },

  async remove(id) {
    const deleted =
      OBJECT_ID.test(id) && (await UserModel.deleteOne({ _id: id })).deletedCount === 1;
    if (!deleted) throw new NotFoundError(USER_NOT_FOUND_MESSAGE);
  },

  async exists(id) {
    return OBJECT_ID.test(id) && (await UserModel.exists({ _id: id })) !== null;
  },

  createUser,
};
