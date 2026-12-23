import './openapi_extend';
import { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

export const openApiRegistry = new OpenAPIRegistry();

export const JWT_AUTH = 'JWT';
export const REFRESH_AUTH = 'RefreshJWT';

// `apiKey` and not `bearer`: the header value is `JWT <token>`.
openApiRegistry.registerComponent('securitySchemes', JWT_AUTH, {
  type: 'apiKey',
  in: 'header',
  name: 'Authorization',
  description:
    'Paste `JWT ` followed by the `accessToken` from login or refresh, for example `JWT eyJhbGciOi...`. It lasts 15 minutes by default.',
});

openApiRegistry.registerComponent('securitySchemes', REFRESH_AUTH, {
  type: 'apiKey',
  in: 'header',
  name: 'Authorization',
  description:
    'Paste `JWT ` followed by the `refreshToken` from login or refresh. Only `POST /auth/refreshToken` and `POST /auth/logout` use it; it works once.',
});
