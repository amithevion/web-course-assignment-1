import './openapi_extend';
import { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

/** Every operation registered through `registerDoc` lands here; `src/docs/` builds the document from it. */
export const openApiRegistry = new OpenAPIRegistry();

/** The access token, sent as `Authorization: JWT <token>` (lecture 02 A s33, s54). */
export const JWT_AUTH = 'JWT';
/** The refresh token, sent the same way to `POST /auth/refreshToken` and `POST /auth/logout` (02 A s41, s43). */
export const REFRESH_AUTH = 'RefreshJWT';

// The lectures send the token in the `Authorization` header after the word `JWT`, not as
// `Bearer`. OpenAPI's `http` type with scheme `bearer` would make Swagger UI write `Bearer`, so
// the schemes are `apiKey` headers: the user pastes the whole value, `JWT <token>`.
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
