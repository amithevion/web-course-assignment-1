import { z } from 'zod';
import '../common/openapi_extend';

const ROLE_MESSAGE = "Role must be 'user' or 'admin'.";

/** `PUT /users/{id}/role` (admin only). */
export const roleBodySchema = z
  .object({
    role: z.enum(['user', 'admin'], { error: ROLE_MESSAGE }).openapi({ example: 'admin' }),
  })
  .openapi('ChangeRoleRequest', { example: { role: 'admin' } });

export type RoleBody = z.output<typeof roleBodySchema>;
