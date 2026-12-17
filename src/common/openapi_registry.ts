import './openapi_extend';
import { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

/** Every route registered through `defineRoute` lands here; Half B builds the document from it. */
export const openApiRegistry = new OpenAPIRegistry();

export const BEARER_AUTH = 'bearerAuth';

openApiRegistry.registerComponent('securitySchemes', BEARER_AUTH, {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description:
    'Paste the token from register or login. Send it as `Authorization: Bearer <token>`.',
});
