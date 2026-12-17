import bcrypt from 'bcryptjs';
import { ValidationError } from '../../common/errors/index.js';
import type { Role, UserDto } from '../../contracts/dto.js';
import { exceedsPasswordBytes, PASSWORD_LENGTH_MESSAGE } from './password-rules.js';
import { toUserDto } from './user.mapper.js';
import type { UserRepository } from './user.repository.js';

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: Role;
}

export interface UserService {
  /** Hashes the password with bcrypt and stores the user (INV-7). Throws ConflictError on a duplicate email and ValidationError for a password over 72 bytes. */
  createUser(input: CreateUserInput): Promise<UserDto>;
  /** The user when email and password match, otherwise null (never says which part failed). */
  verifyCredentials(email: string, password: string): Promise<UserDto | null>;
  /** The user's public profile, or null when there is no such user. */
  getById(id: string): Promise<UserDto | null>;
}

export interface UserServiceDeps {
  repository: UserRepository;
  bcryptRounds: number;
}

export function createUserService({ repository, bcryptRounds }: UserServiceDeps): UserService {
  // Compared when the email is unknown so both failures cost about the same time.
  const decoyHash = bcrypt.hashSync('decoy-password-1', bcryptRounds);

  return {
    async createUser({ name, email, password, role }) {
      // The HTTP schema checks this too; this guard covers callers that skip it (seed, admin tools).
      if (exceedsPasswordBytes(password)) {
        throw new ValidationError('Request is invalid.', [
          { path: 'password', message: PASSWORD_LENGTH_MESSAGE },
        ]);
      }
      const passwordHash = await bcrypt.hash(password, bcryptRounds);
      const record = await repository.create({ name, email, passwordHash, role });
      return toUserDto(record);
    },

    async verifyCredentials(email, password) {
      const record = await repository.findByEmailWithHash(email);
      const matches = await bcrypt.compare(password, record?.passwordHash ?? decoyHash);
      return record && matches ? toUserDto(record) : null;
    },

    async getById(id) {
      const record = await repository.findById(id);
      return record ? toUserDto(record) : null;
    },
  };
}
