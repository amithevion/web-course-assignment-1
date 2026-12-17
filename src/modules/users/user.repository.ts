import type { AuthUser } from '../../common/auth/auth-user.js';
import { ConflictError } from '../../common/errors/index.js';
import type { Role } from '../../contracts/dto.js';
import { UserModel } from './user.model.js';

/** A stored user as the service layer sees it, hash included. */
export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

/** A stored user without its hash: what profile and admin reads work with. */
export type PublicUserRecord = Omit<UserRecord, 'passwordHash'>;

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface UserRepository {
  /** Inserts a user; throws ConflictError when the email is taken. */
  create(input: NewUser): Promise<UserRecord>;
  findByEmailWithHash(email: string): Promise<UserRecord | null>;
  /** The id and current role of a user, or null when there is none. */
  findRoleById(id: string): Promise<AuthUser | null>;
  /** Display names by user id. Unknown, malformed and deleted ids are left out of the map. */
  namesByIds(ids: string[]): Promise<Map<string, string>>;
  /** The user without the hash, or null for an unknown or malformed id. */
  findById(id: string): Promise<PublicUserRecord | null>;
  /** One page of users, oldest first, and the total count. */
  list(skip: number, limit: number): Promise<{ items: PublicUserRecord[]; total: number }>;
  /** Saves the role; null for an unknown or malformed id. */
  updateRole(id: string, role: Role): Promise<PublicUserRecord | null>;
  /** Deletes the user document only; false when there was none. */
  remove(id: string): Promise<boolean>;
  exists(id: string): Promise<boolean>;
}

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

type StoredUser = {
  _id: { toHexString(): string };
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
};

type StoredPublicUser = Omit<StoredUser, 'passwordHash'>;

function toPublicRecord(doc: StoredPublicUser): PublicUserRecord {
  return {
    id: doc._id.toHexString(),
    name: doc.name,
    email: doc.email,
    role: doc.role,
    createdAt: doc.createdAt,
  };
}

function toRecord(doc: StoredUser): UserRecord {
  return { ...toPublicRecord(doc), passwordHash: doc.passwordHash };
}

export function createUserRepository(): UserRepository {
  return {
    async create(input) {
      try {
        const doc = await UserModel.create(input);
        return toRecord(doc);
      } catch (error) {
        if ((error as { code?: unknown }).code === 11000) {
          throw new ConflictError('This email is already registered.');
        }
        throw error;
      }
    },

    async findByEmailWithHash(email) {
      const doc = await UserModel.findOne({ email: email.trim().toLowerCase() })
        .select('+passwordHash')
        .lean();
      return doc ? toRecord(doc as unknown as StoredUser) : null;
    },

    async findRoleById(id) {
      if (!OBJECT_ID.test(id)) return null;
      const doc = await UserModel.findById(id).select('role').lean();
      return doc ? { id, role: doc.role } : null;
    },

    async namesByIds(ids) {
      const valid = [...new Set(ids.filter((id) => /^[0-9a-fA-F]{24}$/.test(id)))];
      if (valid.length === 0) return new Map();
      const docs = await UserModel.find({ _id: { $in: valid } })
        .select('name')
        .lean();
      return new Map(docs.map((doc) => [String(doc._id), doc.name]));
    },
    async findById(id) {
      if (!OBJECT_ID.test(id)) return null;
      const doc = await UserModel.findById(id).lean();
      return doc ? toPublicRecord(doc as unknown as StoredPublicUser) : null;
    },

    async list(skip, limit) {
      const [docs, total] = await Promise.all([
        UserModel.find().sort({ createdAt: 1, _id: 1 }).skip(skip).limit(limit).lean(),
        UserModel.countDocuments(),
      ]);
      return {
        items: docs.map((doc) => toPublicRecord(doc as unknown as StoredPublicUser)),
        total,
      };
    },

    async updateRole(id, role) {
      if (!OBJECT_ID.test(id)) return null;
      const doc = await UserModel.findByIdAndUpdate(
        id,
        { role },
        { returnDocument: 'after', runValidators: true },
      ).lean();
      return doc ? toPublicRecord(doc as unknown as StoredPublicUser) : null;
    },

    async remove(id) {
      if (!OBJECT_ID.test(id)) return false;
      const result = await UserModel.deleteOne({ _id: id });
      return result.deletedCount === 1;
    },

    async exists(id) {
      if (!OBJECT_ID.test(id)) return false;
      return (await UserModel.exists({ _id: id })) !== null;
    },
  };
}

/** The shared repository used by the app. */
export const userRepository: UserRepository = createUserRepository();
