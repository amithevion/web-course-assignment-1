import { NotFoundError } from '../../common/errors/index.js';
import { toPage } from '../../common/http/paging.js';
import type { Paging } from '../../common/http/paging.js';
import { config } from '../../config/env.js';
import type { Page, Role, UserDto } from '../../contracts/dto.js';
import { toUserDto } from './user.mapper.js';
import { userRepository } from './user.repository.js';
import type { UserRepository } from './user.repository.js';
import { createUserService } from './user.service.js';
import type { CreateUserInput, UserService } from './user.service.js';

export const USER_NOT_FOUND_MESSAGE = 'User not found.';

/** Data access for Half B's admin routes and seed (pair contract 3.4). */
export interface UserAdmin {
  list(paging: Paging): Promise<Page<UserDto>>;
  /** Throws NotFoundError for an unknown id. */
  setRole(id: string, role: Role): Promise<UserDto>;
  /** Deletes only the user document; throws NotFoundError for an unknown id. */
  remove(id: string): Promise<void>;
  exists(id: string): Promise<boolean>;
  /** Hashes the password; throws ConflictError for a registered email. */
  createUser(input: CreateUserInput): Promise<UserDto>;
}

export interface UserAdminDeps {
  repository: UserRepository;
  service: UserService;
}

export function createUserAdmin({ repository, service }: UserAdminDeps): UserAdmin {
  return {
    async list({ page, limit, skip }) {
      const { items, total } = await repository.list(skip, limit);
      return toPage(items.map(toUserDto), total, page, limit);
    },

    async setRole(id, role) {
      const record = await repository.updateRole(id, role);
      if (!record) throw new NotFoundError(USER_NOT_FOUND_MESSAGE);
      return toUserDto(record);
    },

    async remove(id) {
      if (!(await repository.remove(id))) throw new NotFoundError(USER_NOT_FOUND_MESSAGE);
    },

    exists: (id) => repository.exists(id),

    createUser: (input) => service.createUser(input),
  };
}

/** The app-wide user service, shared by `users.routes` and `userAdmin`. */
export const userService: UserService = createUserService({
  repository: userRepository,
  bcryptRounds: config.BCRYPT_ROUNDS,
});

export const userAdmin: UserAdmin = createUserAdmin({
  repository: userRepository,
  service: userService,
});
