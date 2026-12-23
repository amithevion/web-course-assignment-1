import httpStatus from 'http-status';
import { z } from 'zod';
import { ErrorResponseSchema } from '../contracts/schemas';
import { BEARER_AUTH, openApiRegistry } from './openapi_registry';

export type AuthMode = 'public' | 'user' | 'admin';
export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export type RouteResponse = {
  description: string;
  schema?: z.ZodType;
  example?: unknown;
  text?: string;
  textType?: 'text/plain' | 'text/html';
  /** An example of the `Location` header. */
  location?: string;
};

export interface DocOptions {
  method: HttpMethod;
  path: string;
  summary: string;
  description?: string;
  tags: string[];
  auth: AuthMode;
  request?: { params?: z.ZodType; query?: z.ZodType; body?: z.ZodType };
  responses: Record<number, RouteResponse>;
}

const failExample = (message: string) => ({ status: 'fail', message });

function standardResponses(auth: AuthMode, hasInput: boolean): Record<number, RouteResponse> {
  const responses: Record<number, RouteResponse> = {};
  if (hasInput) {
    responses[httpStatus.BAD_REQUEST] = {
      description: 'The request is invalid.',
      schema: ErrorResponseSchema,
      example: failExample('name is required.'),
    };
  }
  if (auth === 'user' || auth === 'admin') {
    responses[httpStatus.UNAUTHORIZED] = {
      description:
        'No token was sent (`Unauthorized`), the token is invalid or expired (the message says which), or its user is gone.',
      schema: ErrorResponseSchema,
      example: failExample('jwt expired'),
    };
  }
  if (auth === 'admin') {
    responses[httpStatus.FORBIDDEN] = {
      description: 'The caller is not an admin.',
      schema: ErrorResponseSchema,
      example: failExample('Only an admin can do this.'),
    };
  }
  return responses;
}

const locationHeader = (example: string) => ({
  Location: {
    description: 'The address of the new resource.',
    schema: { type: 'string' as const },
    example,
  },
});

function toOpenApiResponses(responses: Record<number, RouteResponse>) {
  return Object.fromEntries(
    Object.entries(responses).map(([status, response]) => {
      const content: Record<string, unknown> = {};
      if (response.schema) {
        if (response.example === undefined) {
          throw new Error(`Response ${status} must have an example (INV-11).`);
        }
        content['application/json'] = { schema: response.schema, example: response.example };
      }
      if (response.text !== undefined) {
        content[response.textType ?? 'text/plain'] = {
          schema: { type: 'string' },
          example: response.text,
        };
      }
      return [
        status,
        {
          description: response.description,
          ...(response.location ? { headers: locationHeader(response.location) } : {}),
          ...(Object.keys(content).length > 0 ? { content: content as never } : {}),
        },
      ];
    }),
  );
}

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
