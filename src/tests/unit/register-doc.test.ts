import { z } from 'zod';
import { registerDoc } from '../../common/register_doc';
import type { DocOptions } from '../../common/register_doc';
import { openApiRegistry } from '../../common/openapi_registry';
import { ErrorResponseSchema } from '../../contracts/schemas';

// The documentation half of the former `defineRoute` (story 1.10, E01-REQ-99 to E01-REQ-101):
// `registerDoc` registers one OpenAPI operation and nothing else.

interface RouteDef {
  type: string;
  route?: {
    path: string;
    method: string;
    security?: unknown;
    responses: Record<
      string,
      { content?: Record<string, { schema?: unknown; example?: unknown }> }
    >;
  };
}

function registeredRoute(path: string, method: string) {
  return (openApiRegistry.definitions as RouteDef[])
    .filter((d) => d.type === 'route')
    .map((d) => d.route!)
    .find((r) => r.path === path && r.method === method);
}

describe('registerDoc', () => {
  it('registers the OpenAPI-style path as given and takes no router (E01-REQ-99, E01-REQ-100)', () => {
    expect(registerDoc).toHaveLength(1);
    registerDoc({
      method: 'get',
      path: '/x/{id}',
      summary: 'Read an x',
      tags: ['Test'],
      auth: 'public',
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'The x.',
          schema: z.object({ id: z.string() }),
          example: { id: 'abc' },
        },
      },
    });
    expect(registeredRoute('/x/{id}', 'get')).toBeDefined();
    expect(registeredRoute('/x/:id', 'get')).toBeUndefined();
  });

  it('documents the response with its example and adds a 400 for routes with input', () => {
    registerDoc({
      method: 'post',
      path: '/things',
      summary: 'Add a thing',
      tags: ['Test'],
      auth: 'public',
      request: { body: z.object({ name: z.string() }) },
      responses: {
        201: {
          description: 'Created.',
          schema: z.object({ name: z.string() }),
          example: { name: 'n' },
        },
      },
    });
    const route = registeredRoute('/things', 'post')!;
    expect(route.responses['201']?.content?.['application/json']?.example).toEqual({ name: 'n' });
    const bad = route.responses['400']?.content?.['application/json'];
    expect(bad?.example).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    expect(route.security).toBeUndefined();
    expect(route.responses['401']).toBeUndefined();
  });

  it('marks protected operations with bearer security and adds 401 (and 403 for admin)', () => {
    registerDoc({
      method: 'delete',
      path: '/secure/{id}',
      summary: 'Remove a secure thing (admin)',
      tags: ['Test'],
      auth: 'admin',
      request: { params: z.object({ id: z.string() }) },
      responses: { 204: { description: 'Removed.' } },
    });
    const route = registeredRoute('/secure/{id}', 'delete')!;
    expect(route.security).toEqual([{ bearerAuth: [] }]);
    expect(route.responses['401']).toBeDefined();
    expect(route.responses['403']).toBeDefined();
    expect(route.responses['204']?.content).toBeUndefined();
  });

  it('lets an operation override an automatic error response', () => {
    registerDoc({
      method: 'get',
      path: '/custom-401',
      summary: 'Custom 401',
      tags: ['Test'],
      auth: 'user',
      responses: {
        200: { description: 'ok', schema: z.object({}), example: {} },
        401: {
          description: 'Custom.',
          schema: ErrorResponseSchema,
          example: { error: { code: 'UNAUTHORIZED', message: 'Custom message.' } },
        },
      },
    });
    const example = registeredRoute('/custom-401', 'get')!.responses['401']?.content?.[
      'application/json'
    ]?.example;
    expect(example).toEqual({ error: { code: 'UNAUTHORIZED', message: 'Custom message.' } });
  });

  it('throws when a response with a body has no example', () => {
    expect(() =>
      registerDoc({
        method: 'get',
        path: '/no-example',
        summary: 'No example',
        tags: ['Test'],
        auth: 'public',
        responses: {
          200: { description: 'ok', schema: z.object({}) } as never,
        },
      }),
    ).toThrow(/example/i);
  });

  it('knows only the verbs of the lectures: no patch (E01-REQ-101)', () => {
    const method = (verb: DocOptions['method']) => verb;
    expect(['get', 'post', 'put', 'delete'].map((verb) => method(verb as never))).toHaveLength(4);
    // @ts-expect-error `patch` is not a method of `DocOptions`
    method('patch');
  });
});
