import { describe, expect, it } from 'vitest';
import type { OpenApiDocument } from '../../src/docs/document-shape.js';
import { findMissingExamples } from '../../src/docs/examples-check.js';

// INV-11 / OKR-3: every operation shows what to send and what comes back. The check over the
// real document is tests/api/docs-examples.test.ts.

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
  it('passes an operation with a 2xx example and a body example', () => {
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

  it('reports an operation that has no 2xx response', () => {
    const result = findMissingExamples(
      doc({ '/x': { get: { responses: { '404': { description: 'no' } } } } }),
    );
    expect(result).toEqual(['GET /x: no 2xx response']);
  });

  it('reports a 2xx response without an example', () => {
    const result = findMissingExamples(
      doc({
        '/x': { get: { responses: { '200': { description: 'ok', ...json({ schema: {} }) } } } },
      }),
    );
    expect(result).toEqual(['GET /x: 200 response has no example']);
  });

  it('reports a 2xx response that has no body when it is not 204', () => {
    const result = findMissingExamples(
      doc({ '/x': { get: { responses: { '200': { description: 'ok' } } } } }),
    );
    expect(result).toEqual(['GET /x: 200 response has no example']);
  });

  it('accepts a 204 response without a body', () => {
    const result = findMissingExamples(
      doc({ '/x': { delete: { responses: { '204': { description: 'gone' } } } } }),
    );
    expect(result).toEqual([]);
  });

  it('reports a request body without an example', () => {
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

  it('finds an example on the referenced schema', () => {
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

  it('reports a referenced schema that has no example', () => {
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

  it('accepts `examples` on the media type', () => {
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
});
