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
}

type StoredUser = {
  _id: { toHexString(): string };
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
};

function toRecord(doc: StoredUser): UserRecord {
  return {
    id: doc._id.toHexString(),
    name: doc.name,
    email: doc.email,
    passwordHash: doc.passwordHash,
    role: doc.role,
    createdAt: doc.createdAt,
  };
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
      if (!/^[0-9a-fA-F]{24}$/.test(id)) return null;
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
  };
}

/** The shared repository used by the app. */
export const userRepository: UserRepository = createUserRepository();
