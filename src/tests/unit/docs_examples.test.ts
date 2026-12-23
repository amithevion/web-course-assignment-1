import { OpenApiDocument } from '../../docs/document-shape';
import { findMissingExamples } from '../../docs/examples-check';

// INV-11 / OKR-3: every operation shows what to send and what comes back. The check over the
// real document is src/tests/docs.test.ts.

const json = (media: object) => ({ content: { 'application/json': media } });
const doc = (
  operations: Record<string, Record<string, unknown>>,
  schemas: Record<string, unknown> = {},
): OpenApiDocument => ({
  openapi: '3.0.3',
  info: { title: 't', version: 'v1' },
  paths: operations,
  components: { schemas },
});

describe('findMissingExamples', () => {
  test('passes an operation with a 2xx example and a body example', () => {
    const result = findMissingExamples(
      doc({
        '/auth/login': {
          post: {
            requestBody: json({ schema: { type: 'object' }, example: { email: 'a@b.c' } }),
            responses: { '200': { description: 'ok', ...json({ example: { token: 't' } }) } },
          },
        },
      }),
    );
    expect(result).toEqual([]);
  });

  test('reports an operation that has no 2xx response', () => {
    const result = findMissingExamples(
      doc({ '/x': { get: { responses: { '404': { description: 'no' } } } } }),
    );
    expect(result).toEqual(['GET /x: no 2xx response']);
  });

  test('reports a 2xx response without an example', () => {
    const result = findMissingExamples(
      doc({
        '/x': { get: { responses: { '200': { description: 'ok', ...json({ schema: {} }) } } } },
      }),
    );
    expect(result).toEqual(['GET /x: 200 response has no example']);
  });

  test('reports a 2xx response that has no body when it is not 204', () => {
    const result = findMissingExamples(
      doc({ '/x': { get: { responses: { '200': { description: 'ok' } } } } }),
    );
    expect(result).toEqual(['GET /x: 200 response has no example']);
  });

  test('accepts a 204 response without a body', () => {
    const result = findMissingExamples(
      doc({ '/x': { delete: { responses: { '204': { description: 'gone' } } } } }),
    );
    expect(result).toEqual([]);
  });

  test('reports a request body without an example', () => {
    const result = findMissingExamples(
      doc({
        '/x': {
          post: {
            requestBody: json({ schema: { type: 'object' } }),
            responses: { '201': { description: 'ok', ...json({ example: {} }) } },
          },
        },
      }),
    );
    expect(result).toEqual(['POST /x: request body has no example']);
  });

  test('finds an example on the referenced schema', () => {
    const result = findMissingExamples(
      doc(
        {
          '/x': {
            post: {
              requestBody: json({ schema: { $ref: '#/components/schemas/Body' } }),
              responses: {
                '201': {
                  description: 'ok',
                  ...json({ schema: { $ref: '#/components/schemas/Out' } }),
                },
              },
            },
          },
        },
        { Body: { type: 'object', example: { a: 1 } }, Out: { type: 'object', example: { b: 2 } } },
      ),
    );
    expect(result).toEqual([]);
  });

  test('reports a referenced schema that has no example', () => {
    const result = findMissingExamples(
      doc(
        {
          '/x': {
            post: {
              requestBody: json({ schema: { $ref: '#/components/schemas/Body' } }),
              responses: { '201': { description: 'ok', ...json({ example: {} }) } },
            },
          },
        },
        { Body: { type: 'object' } },
      ),
    );
    expect(result).toEqual(['POST /x: request body has no example']);
  });

  test('accepts `examples` on the media type', () => {
    const result = findMissingExamples(
      doc({
        '/x': {
          get: {
            responses: {
              '200': { description: 'ok', ...json({ examples: { one: { value: { a: 1 } } } }) },
            },
          },
        },
      }),
    );
    expect(result).toEqual([]);
  });

  const responseWith = (media: object) => ({
    '/x': { get: { responses: { '200': { description: 'ok', ...json(media) } } } },
  });
  const missing = ['GET /x: 200 response has no example'];

  test('reports a media type that has neither a schema nor an example', () => {
    expect(findMissingExamples(doc(responseWith({})))).toEqual(missing);
  });

  test('follows a reference to another reference', () => {
    const schemas = { A: { $ref: '#/components/schemas/B' }, B: { type: 'object', example: {} } };
    const operations = responseWith({ schema: { $ref: '#/components/schemas/A' } });
    expect(findMissingExamples(doc(operations, schemas))).toEqual([]);
  });

  test('gives up on schemas that reference each other in a circle, instead of looping', () => {
    const schemas = {
      A: { $ref: '#/components/schemas/B' },
      B: { $ref: '#/components/schemas/A' },
    };
    const operations = responseWith({ schema: { $ref: '#/components/schemas/A' } });
    expect(findMissingExamples(doc(operations, schemas))).toEqual(missing);
  });

  test('reports a reference that leads nowhere: outside the document, or to no components', () => {
    const outside = responseWith({ schema: { $ref: 'other.json#/A' } });
    expect(findMissingExamples(doc(outside))).toEqual(missing);
    const operations = responseWith({ schema: { $ref: '#/components/schemas/A' } });
    expect(findMissingExamples({ ...doc(operations), components: undefined })).toEqual(missing);
    expect(findMissingExamples({ ...doc(operations), components: {} })).toEqual(missing);
  });

  test('reports an operation with no responses, and a response that is not an object', () => {
    expect(findMissingExamples(doc({ '/x': { get: {} } }))).toEqual(['GET /x: no 2xx response']);
    expect(findMissingExamples(doc({ '/x': { get: { responses: { '200': null } } } }))).toEqual(
      missing,
    );
  });
});
