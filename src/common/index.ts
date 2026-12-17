// The platform API Half A provides (pair contract section 3.4), in one import.
export { assertOwnerOrAdmin } from './auth/assert-owner-or-admin.js';
export type { AuthUser } from './auth/auth-user.js';
export {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from './errors/index.js';
export { defineRoute } from './http/define-route.js';
export type { AuthMode, RouteOptions, RouteRequest, RouteResponse } from './http/define-route.js';
export { idParamsSchema, objectIdSchema } from './http/object-id.js';
export { pagingQuerySchema, parsePaging, toPage } from './http/paging.js';
export { authenticate } from './middleware/authenticate.js';
export { authorize } from './middleware/authorize.js';
export { openApiRegistry } from './openapi/registry.js';
export { config } from '../config/env.js';
