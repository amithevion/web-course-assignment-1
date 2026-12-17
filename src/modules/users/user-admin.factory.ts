import { NotFoundError } from '../../common/errors/index.js';
import { toPage } from '../../common/http/paging.js';
import type { Paging } from '../../common/http/paging.js';
import type { Page, Role, UserDto } from '../../contracts/dto.js';
import { toUserDto } from './user.mapper.js';
import type { UserRepository } from './user.repository.js';
import type { CreateUserInput, UserService } from './user.service.js';
import { USER_NOT_FOUND_MESSAGE } from './users.messages.js';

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
    async list({ page, limit }) {
      // The offset comes from page and limit, so a caller's stale `skip` cannot disagree with meta.page.
      const { items, total } = await repository.list((page - 1) * limit, limit);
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
