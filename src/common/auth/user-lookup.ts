import mongoose from 'mongoose';
import type { Role } from '../../contracts/dto.js';
import type { AuthUser } from './auth-user.js';

/**
 * Loads the caller's id and current role by user id, or null when the user does not exist.
 * Reads only the role, so no password hash ever leaves the database here.
 */
export async function findAuthUser(id: string): Promise<AuthUser | null> {
  if (!/^[0-9a-fA-F]{24}$/.test(id)) return null;
  const doc = await mongoose.connection
    .collection<{ role: Role }>('users')
    .findOne({ _id: new mongoose.Types.ObjectId(id) } as never, { projection: { role: 1 } });
  return doc ? { id, role: doc.role } : null;
}
