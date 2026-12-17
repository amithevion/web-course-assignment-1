import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { createApp } from '../../src/app.js';
import { openApiRegistry } from '../../src/common/openapi/registry.js';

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
  createApp();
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
    ['/auth/register', 201],
    ['/auth/login', 200],
  ])('documents POST %s with a request body and a %i example', (path, status) => {
    const route = routes().find((r) => r.path === path && r.method === 'post');
    expect(route, path).toBeDefined();
    expect(route?.tags).toEqual(['Auth']);
    const success = route?.responses[String(status)]?.content?.['application/json'];
    expect(success?.example).toMatchObject({ user: { role: 'user' }, expiresIn: '1d' });
    expect(route?.responses['400']?.content?.['application/json']?.example).toBeDefined();
    expect(route?.responses['401'] !== undefined).toBe(path === '/auth/login');
  });

  it.each([
    ['/auth/register', 'RegisterRequest'],
    ['/auth/login', 'LoginRequest'],
  ])('gives the %s request body an example in the generated document', (path, component) => {
    createApp();
    const doc = new OpenApiGeneratorV31(openApiRegistry.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    const body = doc.paths?.[path]?.post?.requestBody as {
      content: { 'application/json': { schema: { $ref: string } } };
    };
    expect(body.content['application/json'].schema.$ref).toBe(`#/components/schemas/${component}`);
    const schema = doc.components?.schemas?.[component] as { example?: { email?: string } };
    expect(schema.example?.email).toBe('dana@example.com');
  });

  it('shows the password length limit as maxLength in the generated document', () => {
    createApp();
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
      for (const [status, response] of Object.entries(route.responses)) {
        const media = response.content?.['application/json'];
        if (!media) continue;
        const where = `${route.method.toUpperCase()} ${route.path} ${status}`;
        expect(media.example, where).toBeDefined();
        expect(() => media.schema!.parse(media.example), where).not.toThrow();
      }
    }
  });

  it('starts every summary with a capital letter and names the System, Auth or other tag', () => {
    for (const route of routes()) {
      expect(route.summary, route.path).toMatch(/^[A-Z]/);
      expect(route.tags?.length, route.path).toBeGreaterThan(0);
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
    createApp();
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
