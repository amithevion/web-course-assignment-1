import type { UserDto } from '../../contracts/dto.js';
import type { UserRecord } from './user.repository.js';

/** Maps a stored user to the public shape. Copies fields one by one, so the hash can never leak (INV-8). */
export function toUserDto(user: UserRecord): UserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}
