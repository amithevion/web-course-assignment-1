import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import type { z } from 'zod';
import { openApiRegistry } from '../../common/openapi_registry';
// Importing the route files registers their operations in `openApiRegistry` (AD-11).
import '../../routes/auth_route';
import '../../routes/docs_route';
import '../../routes/health_route';
import '../../routes/index';
import '../../routes/movie_route';
import '../../routes/review_route';
import '../../routes/user_route';

interface Media {
  schema?: z.ZodType;
  example?: unknown;
}
interface RouteConfig {
  path: string;
  method: string;
  summary?: string;
  tags?: string[];
  security?: unknown;
  requestBody?: unknown;
  responses: Record<string, { content?: Record<string, Media> }>;
}

function routes(): RouteConfig[] {
  return (openApiRegistry.definitions as { type: string; route?: RouteConfig }[])
    .filter((definition) => definition.type === 'route')
    .map((definition) => definition.route!);
}

describe('route docs (INV-11)', () => {
  test('documents GET /health under the System tag', () => {
    const health = routes().find((route) => route.path === '/health' && route.method === 'get');
    expect(health).toBeDefined();
    expect(health?.tags).toEqual(['System']);
    expect(health?.responses['200']?.content?.['application/json']?.example).toEqual({
      status: 'ok',
      database: 'connected',
    });
  });

  test.each([
    ['/auth/register', 200, { _id: expect.any(String), role: 'user', __v: 0 }],
    ['/auth/login', 200, { accessToken: expect.any(String), refreshToken: expect.any(String) }],
  ])('documents POST %s with a request body and a %i example', (path, status, expected) => {
    const route = routes().find((r) => r.path === path && r.method === 'post');
    expect(route).toBeDefined();
    expect(route?.tags).toEqual(['Auth']);
    const success = route?.responses[String(status)]?.content?.['application/json'];
    expect(success?.example).toMatchObject(expected);
    expect(route?.responses['400']?.content?.['application/json']?.example).toMatchObject({
      status: 'fail',
    });
    // No 201, 401 or 409 any more: register answers 200 and every failure is a 400.
    for (const gone of ['201', '401', '409']) expect(route?.responses[gone]).toBeUndefined();
  });

  test('documents register as the stored user document only, and login as the two tokens only', () => {
    const register = routes().find((r) => r.path === '/auth/register');
    const login = routes().find((r) => r.path === '/auth/login');
    const created = register?.responses['200']?.content?.['application/json']?.example;
    expect(Object.keys(created as object)).toEqual([
      '_id',
      'name',
      'email',
      'role',
      'createdAt',
      'updatedAt',
      '__v',
    ]);
    const ok = login?.responses['200']?.content?.['application/json']?.example;
    expect(Object.keys(ok as object)).toEqual(['accessToken', 'refreshToken']);
  });

  test('documents POST /auth/refreshToken (200 pair, 400) and POST /auth/logout (200 empty, 403), both with the RefreshJWT scheme', () => {
    const refresh = routes().find((r) => r.path === '/auth/refreshToken' && r.method === 'post');
    const logout = routes().find((r) => r.path === '/auth/logout' && r.method === 'post');
    expect(routes().find((r) => r.path === '/auth/refresh')).toBeUndefined();
    for (const route of [refresh, logout]) {
      expect(route?.tags).toEqual(['Auth']);
      expect(route?.security).toEqual([{ RefreshJWT: [] }]);
      expect(route?.requestBody).toBeUndefined();
    }
    expect(refresh?.responses['400']?.content?.['application/json']?.example).toEqual({
      status: 'fail',
      message: 'invalid request',
    });
    expect(logout?.responses['403']?.content?.['application/json']?.example).toEqual({
      status: 'fail',
      message: 'invalid request',
    });
    expect(
      Object.keys(refresh?.responses['200']?.content?.['application/json']?.example as object),
    ).toEqual(['accessToken', 'refreshToken']);
    expect(logout?.responses['200']?.content).toEqual({
      'text/plain': { schema: { type: 'string' }, example: '' },
    });
    expect(logout?.responses['204']).toBeUndefined();
  });

  test.each([
    ['/auth/register', 'RegisterRequest'],
    ['/auth/login', 'LoginRequest'],
  ])('gives the %s request body an example in the generated document', (path, component) => {
    const doc = new OpenApiGeneratorV31(openApiRegistry.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    const body = doc.paths?.[path]?.post?.requestBody as {
      content: { 'application/json': { schema: { $ref: string } } };
    };
    expect(body.content['application/json'].schema.$ref).toBe(`#/components/schemas/${component}`);
    const schema = doc.components?.schemas?.[component] as { example?: { email?: string } };
    expect(schema.example?.email).toBeTruthy();
  });

  test('the refresh and logout operations have no request body in the generated document', () => {
    const doc = new OpenApiGeneratorV31(openApiRegistry.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    expect(doc.paths?.['/auth/refreshToken']?.post?.requestBody).toBeUndefined();
    expect(doc.paths?.['/auth/logout']?.post?.requestBody).toBeUndefined();
  });

  test('shows the password length limit as maxLength in the generated document', () => {
    const doc = new OpenApiGeneratorV31(openApiRegistry.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    const schema = doc.components?.schemas?.RegisterRequest as {
      properties: { password: { minLength?: number; maxLength?: number } };
    };
    expect(schema.properties.password).toMatchObject({ minLength: 8, maxLength: 72 });
  });

  test('documents the duplicate email and the bad credentials as 400 examples with the slide texts', () => {
    const register = routes().find((r) => r.path === '/auth/register');
    const login = routes().find((r) => r.path === '/auth/login');
    expect(register?.responses['400']?.content?.['application/json']?.example).toEqual({
      status: 'fail',
      message: 'user already registered',
    });
    expect(login?.responses['400']?.content?.['application/json']?.example).toEqual({
      status: 'fail',
      message: 'bad email or password',
    });
  });

  test('gives every response with a body an example that satisfies its schema', () => {
    for (const route of routes()) {
      for (const response of Object.values(route.responses)) {
        const media = response.content?.['application/json'];
        if (!media) continue;
        expect(media.example).toBeDefined();
        expect(() => media.schema!.parse(media.example)).not.toThrow();
      }
    }
  });

  test('starts every summary with a capital letter and names the System, Auth or other tag', () => {
    for (const route of routes()) {
      expect(route.summary).toMatch(/^[A-Z]/);
      expect(route.tags?.length).toBeGreaterThan(0);
    }
  });

  test('documents GET /users/me as a JWT-protected Users operation with the plain-text 401 and 403', () => {
    const me = routes().find((r) => r.path === '/users/me' && r.method === 'get');
    expect(me).toBeDefined();
    expect(me?.tags).toEqual(['Users']);
    expect(me?.responses['200']?.content?.['application/json']?.example).toMatchObject({
      role: 'user',
      email: 'dana@example.com',
      _id: expect.any(String),
    });
    expect(me?.responses['401']?.content).toEqual({
      'text/plain': { schema: { type: 'string' }, example: 'Unauthorized' },
    });
    expect(me?.responses['403']?.content?.['text/html']?.example).toBe('jwt expired');
    expect(me?.responses['400']).toBeUndefined();
  });

  test('declares the JWT and RefreshJWT security schemes, as `Authorization: JWT <token>` headers', () => {
    const doc = new OpenApiGeneratorV31(openApiRegistry.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    for (const name of ['JWT', 'RefreshJWT']) {
      expect(doc.components?.securitySchemes?.[name]).toMatchObject({
        type: 'apiKey',
        in: 'header',
        name: 'Authorization',
      });
    }
    expect(doc.components?.securitySchemes?.bearerAuth).toBeUndefined();
    expect(doc.paths?.['/users/me']?.get?.security).toEqual([{ JWT: [] }]);
  });
});
