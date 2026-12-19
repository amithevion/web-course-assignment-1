// The platform API Half A provides (pair contract section 3.4), in one import. `BaseController`
// (src/controllers/base_controller.ts) and `userAdmin` (src/services/user_service.ts) are imported
// from their own files.
export { default as authenticate, authorize, isOwnerOrAdmin } from './auth_middleware';
export type { AuthUser } from './auth_middleware';
export { registerDoc } from './register_doc';
export type { AuthMode, DocOptions, HttpMethod, RouteResponse } from './register_doc';
export { idParamsSchema, objectIdSchema } from './object_id';
export { openApiRegistry } from './openapi_registry';
export { errorMessage, sendError } from './send_error';
export { validate } from './validate';
