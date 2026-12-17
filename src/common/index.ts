// The platform API Half A provides (pair contract section 3.4), in one import.
export { assertOwnerOrAdmin } from './auth/assert-owner-or-admin';
export type { AuthUser } from './auth/auth-user';
export {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from './errors/index';
export { defineRoute } from './http/define-route';
export type { AuthMode, RouteOptions, RouteRequest, RouteResponse } from './http/define-route';
export { idParamsSchema, objectIdSchema } from './http/object-id';
export { pagingQuerySchema, parsePaging, toPage } from './http/paging';
export { authenticate } from './middleware/authenticate';
export { authorize } from './middleware/authorize';
export { openApiRegistry } from './openapi/registry';
export { config } from '../config/env';
