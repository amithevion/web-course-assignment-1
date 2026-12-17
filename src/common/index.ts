// The platform API Half A provides (pair contract section 3.4), in one import. `BaseController`
// (src/controllers/base_controller.ts) and `userAdmin` (src/services/user_service.ts) are imported
// from their own files.
export { assertOwnerOrAdmin, authenticate, authorize } from '../middleware/auth_middleware';
export type { AuthUser } from '../middleware/auth_middleware';
export {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from './errors';
export { defineRoute } from './define_route';
export type { AuthMode, RouteOptions, RouteRequest, RouteResponse } from './define_route';
export { idParamsSchema, objectIdSchema } from './object_id';
export { pagingQuerySchema, parsePaging, toPage } from './paging';
export { openApiRegistry } from './openapi_registry';
export { config } from '../config/env';
