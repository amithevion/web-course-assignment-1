import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi_registry';
// Importing the routes registers their operations in `openApiRegistry`.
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
    ['/auth/register', 201, { _id: expect.any(String), role: 'user', __v: 0 }],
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
  });

  test('documents register as the stored user document only, and login as the two tokens only', () => {
    const register = routes().find((r) => r.path === '/auth/register');
    const login = routes().find((r) => r.path === '/auth/login');
    const created = register?.responses['201']?.content?.['application/json']?.example;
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

  test('documents POST /auth/refresh-token (200 pair, 401) and POST /auth/logout (200 empty, 401), both with the refreshBearerAuth scheme', () => {
    const refresh = routes().find((r) => r.path === '/auth/refresh-token' && r.method === 'post');
    const logout = routes().find((r) => r.path === '/auth/logout' && r.method === 'post');
    expect(routes().find((r) => r.path === '/auth/refresh')).toBeUndefined();
    for (const route of [refresh, logout]) {
      expect(route?.tags).toEqual(['Auth']);
      expect(route?.security).toEqual([{ refreshBearerAuth: [] }]);
      expect(route?.requestBody).toBeUndefined();
    }
    expect(refresh?.responses['401']?.content?.['application/json']?.example).toEqual({
      status: 'fail',
      message: 'invalid request',
    });
    expect(logout?.responses['401']?.content?.['application/json']?.example).toEqual({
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
    expect(doc.paths?.['/auth/refresh-token']?.post?.requestBody).toBeUndefined();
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

  test('documents the duplicate email and the bad credentials as 409 and 401 examples', () => {
    const register = routes().find((r) => r.path === '/auth/register');
    const login = routes().find((r) => r.path === '/auth/login');
    expect(register?.responses['409']?.content?.['application/json']?.example).toEqual({
      status: 'fail',
      message: 'user already registered',
    });
    expect(login?.responses['401']?.content?.['application/json']?.example).toEqual({
      status: 'fail',
      message: 'bad email or password',
    });
  });

  test('documents the login limit as a 429', () => {
    const login = routes().find((r) => r.path === '/auth/login');
    expect(login?.responses['429']?.content?.['application/json']?.example).toEqual({
      status: 'fail',
      message: 'Too many failed logins. Try again later.',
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

  test('documents GET /users/me as a token-protected Users operation with a JSON 401 and no 403', () => {
    const me = routes().find((r) => r.path === '/users/me' && r.method === 'get');
    expect(me).toBeDefined();
    expect(me?.tags).toEqual(['Users']);
    expect(me?.responses['200']?.content?.['application/json']?.example).toMatchObject({
      role: 'user',
      email: 'dana@example.com',
      _id: expect.any(String),
    });
    expect(me?.responses['401']?.content?.['application/json']?.example).toEqual({
      status: 'fail',
      message: 'jwt expired',
    });
    expect(me?.responses['403']).toBeUndefined();
    expect(me?.responses['400']).toBeUndefined();
  });

  test('declares the bearerAuth and refreshBearerAuth security schemes as http bearer, so Swagger UI adds the prefix', () => {
    const doc = new OpenApiGeneratorV31(openApiRegistry.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    for (const name of ['bearerAuth', 'refreshBearerAuth']) {
      expect(doc.components?.securitySchemes?.[name]).toMatchObject({
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      });
    }
    expect(doc.paths?.['/users/me']?.get?.security).toEqual([{ bearerAuth: [] }]);
  });
});
