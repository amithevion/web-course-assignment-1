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
  test('registers the OpenAPI-style path as given and takes no router (E01-REQ-99, E01-REQ-100)', () => {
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

  test('documents the response with its example and adds a 400 for routes with input', () => {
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
    expect(bad?.example).toMatchObject({ status: 'fail', message: expect.any(String) });
    expect(route.security).toBeUndefined();
    expect(route.responses['401']).toBeUndefined();
  });

  test('marks protected operations with JWT security and adds the plain-text 401 and 403 of authenticate (admin also gets the JSON 403)', () => {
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
    expect(route.security).toEqual([{ JWT: [] }]);
    expect(route.responses['401']?.content).toEqual({
      'text/plain': { schema: { type: 'string' }, example: 'Unauthorized' },
    });
    const forbidden = route.responses['403']?.content;
    expect(forbidden?.['text/html']?.example).toBe('jwt expired');
    expect(forbidden?.['application/json']?.example).toEqual({
      status: 'fail',
      message: 'Only an admin can do this.',
    });
    expect(route.responses['204']?.content).toBeUndefined();
  });

  test('a user route documents 401 as text/plain and 403 as text/html only', () => {
    registerDoc({
      method: 'get',
      path: '/mine',
      summary: 'Read mine',
      tags: ['Test'],
      auth: 'user',
      responses: { 200: { description: 'ok', schema: z.object({}), example: {} } },
    });
    const route = registeredRoute('/mine', 'get')!;
    expect(route.security).toEqual([{ JWT: [] }]);
    expect(Object.keys(route.responses['403']?.content ?? {})).toEqual(['text/html']);
    expect(route.responses['400']).toBeUndefined();
  });

  test('auth refresh uses the RefreshJWT scheme and adds no automatic 401 or 403', () => {
    registerDoc({
      method: 'post',
      path: '/rotate',
      summary: 'Rotate a refresh token',
      tags: ['Test'],
      auth: 'refresh',
      responses: { 200: { description: 'ok', schema: z.object({}), example: {} } },
    });
    const route = registeredRoute('/rotate', 'post')!;
    expect(route.security).toEqual([{ RefreshJWT: [] }]);
    expect(route.responses['401']).toBeUndefined();
    expect(route.responses['403']).toBeUndefined();
  });

  test('documents a plain-text response with its example, and a body-less one with none', () => {
    registerDoc({
      method: 'get',
      path: '/hello',
      summary: 'Say hello',
      tags: ['Test'],
      auth: 'public',
      responses: { 200: { description: 'Hello.', text: 'hello' }, 204: { description: 'Empty.' } },
    });
    const route = registeredRoute('/hello', 'get')!;
    expect(route.responses['200']?.content).toEqual({
      'text/plain': { schema: { type: 'string' }, example: 'hello' },
    });
    expect(route.responses['204']?.content).toBeUndefined();
  });

  test('keeps the plain text of authenticate for a 401 or 403 the route describes itself', () => {
    registerDoc({
      method: 'get',
      path: '/own-403',
      summary: 'Own 403',
      tags: ['Test'],
      auth: 'user',
      responses: {
        200: { description: 'ok', schema: z.object({}), example: {} },
        403: {
          description: 'Not yours.',
          schema: ErrorResponseSchema,
          example: { status: 'fail', message: 'No.' },
        },
      },
    });
    const forbidden = registeredRoute('/own-403', 'get')!.responses['403']?.content;
    expect(Object.keys(forbidden ?? {}).sort()).toEqual(['application/json', 'text/html']);
  });

  test('lets an operation override an automatic error response', () => {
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
          example: { status: 'fail', message: 'Custom message.' },
        },
      },
    });
    const example = registeredRoute('/custom-401', 'get')!.responses['401']?.content?.[
      'application/json'
    ]?.example;
    expect(example).toEqual({ status: 'fail', message: 'Custom message.' });
  });

  test('throws when a response with a body has no example', () => {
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

  test('knows only the verbs of the lectures: no patch (E01-REQ-101)', () => {
    const method = (verb: DocOptions['method']) => verb;
    expect(['get', 'post', 'put', 'delete'].map((verb) => method(verb as never))).toHaveLength(4);
    // @ts-expect-error `patch` is not a method of `DocOptions`
    method('patch');
  });
});
