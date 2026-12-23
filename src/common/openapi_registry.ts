import './openapi_extend';
import { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

export const openApiRegistry = new OpenAPIRegistry();

export const BEARER_AUTH = 'bearerAuth';

openApiRegistry.registerComponent('securitySchemes', BEARER_AUTH, {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description: 'Paste the `accessToken` from login or refresh. It lasts 15 minutes by default.',
});
