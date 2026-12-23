import './openapi_extend';
import { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

export const openApiRegistry = new OpenAPIRegistry();

export const JWT_AUTH = 'JWT';
export const REFRESH_AUTH = 'RefreshJWT';

openApiRegistry.registerComponent('securitySchemes', JWT_AUTH, {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description:
    'Paste only the `accessToken` from login or refresh; `Bearer` is added for you. It lasts 15 minutes by default.',
});

openApiRegistry.registerComponent('securitySchemes', REFRESH_AUTH, {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description:
    'Paste only the `refreshToken` from login or refresh; `Bearer` is added for you. Only `POST /auth/refreshToken` and `POST /auth/logout` use it; it works once.',
});
