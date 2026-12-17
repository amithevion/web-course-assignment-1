import './openapi_extend';
import { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

/** Every operation registered through `registerDoc` lands here; `src/docs/` builds the document from it. */
export const openApiRegistry = new OpenAPIRegistry();

export const BEARER_AUTH = 'bearerAuth';

openApiRegistry.registerComponent('securitySchemes', BEARER_AUTH, {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description:
    'Paste the `accessToken` from login or refresh. Send it as `Authorization: Bearer <token>`; `Authorization: JWT <token>` works too. Swagger UI sends the Bearer form.',
});
