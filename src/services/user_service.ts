import bcrypt from 'bcrypt';
import httpStatus from 'http-status';
import mongoose from 'mongoose';
import { EMAIL_TAKEN_MESSAGE } from '../common/messages';
import { Paging, skipOf } from '../common/paging';
import { exceedsPasswordBytes, PASSWORD_LENGTH_MESSAGE } from '../common/password_rules';
import { Role } from '../contracts/dto';
import User from '../models/user_model';
import { IUser } from '../models/user_model';
import { isExpiredToken, issuedAtOf } from './token_service';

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

export type CreateUserResult =
  | { user: StoredUser }
  | { error: string; status: typeof httpStatus.BAD_REQUEST | typeof httpStatus.CONFLICT };

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

// Compared when the email is unknown, so both login failures take the same time.
const UNKNOWN_EMAIL_HASH = '$2b$10$k0/JZOwh7GBVGfexwkKmiOwZv4/BGFi6ZojoQyOBtGIUFg99Qlqa2';

function withoutSecrets(doc: { toObject(): unknown }): StoredUser {
  const saved = doc.toObject() as Record<string, unknown>;
  delete saved.password;
  delete saved.refresh_tokens;
  return saved as unknown as StoredUser;
}

export async function createUser({
  name,
  email,
  password,
  role,
}: CreateUserInput): Promise<CreateUserResult> {
  if (exceedsPasswordBytes(password))
    return { error: PASSWORD_LENGTH_MESSAGE, status: httpStatus.BAD_REQUEST };
  if ((await User.findOne({ email })) != null)
    return { error: EMAIL_TAKEN_MESSAGE, status: httpStatus.CONFLICT };
  const salt = await bcrypt.genSalt(10);
  const encryptedPassword = await bcrypt.hash(password, salt);
  try {
    const user = new User({ name, email, password: encryptedPassword, role });
    return { user: withoutSecrets(await user.save()) };
  } catch (error) {
    if ((error as { code?: unknown }).code === 11000)
      return { error: EMAIL_TAKEN_MESSAGE, status: httpStatus.CONFLICT };
    throw error;
  }
}

export async function verifyCredentials(
  email: string,
  password: string,
): Promise<{ _id: string; role: Role } | null> {
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password').lean();
  const match = await bcrypt.compare(password, user?.password ?? UNKNOWN_EMAIL_HASH);
  return user && match ? { _id: String(user._id), role: user.role } : null;
}

export const MAX_REFRESH_TOKENS = 10;

// A token accepted just before it expired must survive until its rotation is saved.
export const EXPIRED_TOKEN_GRACE_SECONDS = 60;

// Drops by oldest `iat`, not by position: a refresh replaces its token in place.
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

// Runs `change` again on the fresh document when another request saved the user first.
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

export async function findAuthUser(id: string): Promise<Express.AuthUser | null> {
  if (!OBJECT_ID.test(id)) return null;
  const doc = await User.findById(id).select('role').lean();
  return doc ? { _id: id, role: doc.role } : null;
}

export interface UserAdmin {
  list(paging: Paging): Promise<{ users: StoredUser[]; total: number }>;
  setRole(id: string, role: Role): Promise<StoredUser | null>;
  remove(id: string): Promise<boolean>;
  exists(id: string): Promise<boolean>;
  createUser(input: CreateUserInput): Promise<CreateUserResult>;
}

export const userAdmin: UserAdmin = {
  async list(paging) {
    const [users, total] = await Promise.all([
      User.find()
        .sort({ createdAt: 1, _id: 1 })
        .skip(skipOf(paging))
        .limit(paging.limit)
        .lean<StoredUser[]>(),
      User.countDocuments(),
    ]);
    return { users, total };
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
