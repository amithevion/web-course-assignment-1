import type { z } from 'zod';
import { ErrorResponseSchema } from '../contracts/schemas';
import { BEARER_AUTH, openApiRegistry } from './openapi_registry';

export type AuthMode = 'public' | 'user' | 'admin';
export type HttpMethod = 'get' | 'post' | 'put' | 'delete';

/** One documented response. A response with a body needs a schema and an example. */
export type RouteResponse =
  | { description: string; schema: z.ZodType; example: unknown }
  | { description: string; schema?: undefined; example?: undefined };

export interface DocOptions {
  method: HttpMethod;
  /** OpenAPI-style path such as `/movies/{id}`; the route line beside it says `/movies/:id`. */
  path: string;
  /** Starts with a verb and says who may call it, e.g. "Update a movie (creator or admin)". */
  summary: string;
  description?: string;
  tags: string[];
  /** Says whether the operation carries bearer security. The route line holds `authenticate`. */
  auth: AuthMode;
  request?: { params?: z.ZodType; query?: z.ZodType; body?: z.ZodType };
  /** Keyed by status code. Error responses for 400, 401 and 403 are added when they apply. */
  responses: Record<number, RouteResponse>;
}

const jsonErrorResponse = (description: string, code: string, message: string): RouteResponse => ({
  description,
  schema: ErrorResponseSchema,
  example: { error: { code, message } },
});

function standardResponses(auth: AuthMode, hasInput: boolean): Record<number, RouteResponse> {
  const responses: Record<number, RouteResponse> = {};
  if (hasInput) {
    responses[400] = {
      description: 'The request is invalid.',
      schema: ErrorResponseSchema,
      example: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request is invalid.',
          details: [{ path: 'name', message: 'name is required.' }],
        },
      },
    };
  }
  if (auth !== 'public') {
    responses[401] = jsonErrorResponse(
      'The token is missing, invalid or expired.',
      'UNAUTHORIZED',
      'Log in to do this.',
    );
  }
  if (auth === 'admin') {
    responses[403] = jsonErrorResponse(
      'The caller is not an admin.',
      'FORBIDDEN',
      'Only an admin can do this.',
    );
  }
  return responses;
}

function toOpenApiResponses(responses: Record<number, RouteResponse>) {
  return Object.fromEntries(
    Object.entries(responses).map(([status, response]) => {
      if (!response.schema) return [status, { description: response.description }];
      if (response.example === undefined) {
        throw new Error(`Response ${status} must have an example (INV-11).`);
      }
      return [
        status,
        {
          description: response.description,
          content: {
            'application/json': { schema: response.schema, example: response.example },
          },
        },
      ];
    }),
  );
}

/**
 * Registers one OpenAPI operation in `openApiRegistry` (Swagger, AD-11). It never touches an
 * Express router: the route file writes the `router.<verb>(...)` line as in the lectures and
 * calls `registerDoc` beside it. The docs-parity test and `route-files.test.ts` fail when the
 * two drift apart.
 */
export function registerDoc(options: DocOptions): void {
  const { method, path, summary, description, tags, auth, request } = options;
  const hasInput = Boolean(request?.params ?? request?.query ?? request?.body);
  const responses = { ...standardResponses(auth, hasInput), ...options.responses };

  openApiRegistry.registerPath({
    method,
    path,
    summary,
    ...(description ? { description } : {}),
    tags,
    ...(auth !== 'public' ? { security: [{ [BEARER_AUTH]: [] }] } : {}),
    request: {
      ...(request?.params ? { params: request.params as never } : {}),
      ...(request?.query ? { query: request.query as never } : {}),
      ...(request?.body
        ? { body: { required: true, content: { 'application/json': { schema: request.body } } } }
        : {}),
    },
    responses: toOpenApiResponses(responses),
  });
}
