import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import type { z } from 'zod';
import { openApiRegistry } from '../../common/openapi_registry';
// Importing the route files registers their operations in `openApiRegistry` (AD-11).
import '../../routes/admin_routes';
import '../../routes/auth_routes';
import '../../routes/docs_routes';
import '../../routes/health_routes';
import '../../routes/movies_routes';
import '../../routes/reviews_routes';
import '../../routes/users_routes';

interface Media {
  schema?: z.ZodType;
  example?: unknown;
}
interface RouteConfig {
  path: string;
  method: string;
  summary?: string;
  tags?: string[];
  responses: Record<string, { content?: Record<string, Media> }>;
}

function routes(): RouteConfig[] {
  return (openApiRegistry.definitions as { type: string; route?: RouteConfig }[])
    .filter((definition) => definition.type === 'route')
    .map((definition) => definition.route!);
}

describe('route docs (INV-11)', () => {
  it('documents GET /health under the System tag', () => {
    const health = routes().find((route) => route.path === '/health' && route.method === 'get');
    expect(health).toBeDefined();
    expect(health?.tags).toEqual(['System']);
    expect(health?.responses['200']?.content?.['application/json']?.example).toEqual({
      status: 'ok',
      database: 'connected',
    });
  });

  it.each([
    ['/auth/register', 201, { id: expect.any(String), role: 'user' }],
    ['/auth/login', 200, { user: { role: 'user' }, expiresIn: '15m' }],
  ])('documents POST %s with a request body and a %i example', (path, status, expected) => {
    const route = routes().find((r) => r.path === path && r.method === 'post');
    expect(route).toBeDefined();
    expect(route?.tags).toEqual(['Auth']);
    const success = route?.responses[String(status)]?.content?.['application/json'];
    expect(success?.example).toMatchObject(expected);
    expect(route?.responses['400']?.content?.['application/json']?.example).toBeDefined();
    expect(route?.responses['401'] !== undefined).toBe(path === '/auth/login');
  });

  it('documents register as returning the user only, and login as returning both tokens', () => {
    const register = routes().find((r) => r.path === '/auth/register');
    const login = routes().find((r) => r.path === '/auth/login');
    const created = register?.responses['201']?.content?.['application/json']?.example;
    expect(Object.keys(created as object)).toEqual(['id', 'name', 'email', 'role', 'createdAt']);
    const ok = login?.responses['200']?.content?.['application/json']?.example;
    expect(Object.keys(ok as object)).toEqual(['user', 'accessToken', 'refreshToken', 'expiresIn']);
  });

  it('documents POST /auth/refresh (200 pair, 400, 401) and POST /auth/logout (204, 400, 401)', () => {
    const refresh = routes().find((r) => r.path === '/auth/refresh' && r.method === 'post');
    const logout = routes().find((r) => r.path === '/auth/logout' && r.method === 'post');
    for (const route of [refresh, logout]) {
      expect(route?.tags).toEqual(['Auth']);
      expect(route?.responses['400']?.content?.['application/json']?.example).toBeDefined();
      expect(route?.responses['401']?.content?.['application/json']?.example).toEqual({
        error: { code: 'UNAUTHORIZED', message: 'Your session has expired. Log in again.' },
      });
    }
    expect(
      Object.keys(refresh?.responses['200']?.content?.['application/json']?.example as object),
    ).toEqual(['accessToken', 'refreshToken', 'expiresIn']);
    expect(logout?.responses['204']).toBeDefined();
    expect(logout?.responses['204']?.content).toBeUndefined();
  });

  it.each([
    ['/auth/register', 'RegisterRequest'],
    ['/auth/login', 'LoginRequest'],
    ['/auth/refresh', 'RefreshRequest'],
    ['/auth/logout', 'RefreshRequest'],
  ])('gives the %s request body an example in the generated document', (path, component) => {
    const doc = new OpenApiGeneratorV31(openApiRegistry.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    const body = doc.paths?.[path]?.post?.requestBody as {
      content: { 'application/json': { schema: { $ref: string } } };
    };
    expect(body.content['application/json'].schema.$ref).toBe(`#/components/schemas/${component}`);
    const schema = doc.components?.schemas?.[component] as {
      example?: { email?: string; refreshToken?: string };
    };
    expect(schema.example?.email ?? schema.example?.refreshToken).toBeTruthy();
  });

  it('shows the password length limit as maxLength in the generated document', () => {
    const doc = new OpenApiGeneratorV31(openApiRegistry.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    const schema = doc.components?.schemas?.RegisterRequest as {
      properties: { password: { minLength?: number; maxLength?: number } };
    };
    expect(schema.properties.password).toMatchObject({ minLength: 8, maxLength: 72 });
  });

  it('documents the 409 and 401 error examples with the EXPERIENCE.md messages', () => {
    const register = routes().find((r) => r.path === '/auth/register');
    const login = routes().find((r) => r.path === '/auth/login');
    expect(register?.responses['409']?.content?.['application/json']?.example).toEqual({
      error: { code: 'CONFLICT', message: 'This email is already registered.' },
    });
    expect(login?.responses['401']?.content?.['application/json']?.example).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Email or password is incorrect.' },
    });
  });

  it('gives every response with a body an example that satisfies its schema', () => {
    for (const route of routes()) {
      for (const response of Object.values(route.responses)) {
        const media = response.content?.['application/json'];
        if (!media) continue;
        expect(media.example).toBeDefined();
        expect(() => media.schema!.parse(media.example)).not.toThrow();
      }
    }
  });

  it('starts every summary with a capital letter and names the System, Auth or other tag', () => {
    for (const route of routes()) {
      expect(route.summary).toMatch(/^[A-Z]/);
      expect(route.tags?.length).toBeGreaterThan(0);
    }
  });

  it('documents GET /users/me as a bearer-protected Users operation with 200 and 401 examples', () => {
    const me = routes().find((r) => r.path === '/users/me' && r.method === 'get');
    expect(me).toBeDefined();
    expect(me?.tags).toEqual(['Users']);
    expect(me?.responses['200']?.content?.['application/json']?.example).toMatchObject({
      role: 'user',
      email: 'dana@example.com',
    });
    expect(me?.responses['401']?.content?.['application/json']?.example).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Log in to do this.' },
    });
    expect(me?.responses['400']).toBeUndefined();
  });

  it('declares the bearer JWT security scheme and applies it to /users/me', () => {
    const doc = new OpenApiGeneratorV31(openApiRegistry.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    expect(doc.components?.securitySchemes?.bearerAuth).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
    expect(doc.paths?.['/users/me']?.get?.security).toEqual([{ bearerAuth: [] }]);
  });
});
