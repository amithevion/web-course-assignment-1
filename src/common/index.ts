// The platform API Half A provides (pair contract section 3.4), in one import. `BaseController`
// (src/controllers/base_controller.ts) and `userAdmin` (src/services/user_service.ts) are imported
// from their own files.
export { default as authenticate, assertOwnerOrAdmin, authorize } from './auth_middleware';
export type { AuthUser } from './auth_middleware';
export {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from './errors';
export { registerDoc } from './register_doc';
export type { AuthMode, DocOptions, HttpMethod, RouteResponse } from './register_doc';
export { idParamsSchema, objectIdSchema } from './object_id';
export { pagingQuerySchema, parsePaging, toPage } from './paging';
export { openApiRegistry } from './openapi_registry';
export { validate } from './validate';
