import { userRepository } from '../../modules/users/user.repository.js';
import type { AuthUser } from './auth-user.js';

/** Loads the caller's id and current role, or null when the user no longer exists (AD-4). */
export async function findAuthUser(id: string): Promise<AuthUser | null> {
  return userRepository.findRoleById(id);
}
