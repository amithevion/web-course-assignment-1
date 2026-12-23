import { z } from 'zod';
import { ErrorResponseSchema } from '../contracts/schemas';
import { JWT_AUTH, openApiRegistry, REFRESH_AUTH } from './openapi_registry';

export type AuthMode = 'public' | 'user' | 'admin' | 'refresh';
export type HttpMethod = 'get' | 'post' | 'put' | 'delete';

export type RouteResponse = {
  description: string;
  schema?: z.ZodType;
  example?: unknown;
  text?: string;
  textType?: 'text/plain' | 'text/html';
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
    responses[400] = {
      description: 'The request is invalid.',
      schema: ErrorResponseSchema,
      example: failExample('name is required.'),
    };
  }
  if (auth === 'user' || auth === 'admin') {
    responses[401] = {
      description: 'No token was sent, or the header is not `Bearer <token>` or `JWT <token>`.',
      text: 'Unauthorized',
    };
    responses[403] = {
      description: 'The token is invalid or expired (the text says which), or its user is gone.',
      text: 'jwt expired',
      textType: 'text/html',
    };
  }
  if (auth === 'admin') {
    responses[403] = {
      description: 'The token is invalid or expired, or the caller is not an admin.',
      schema: ErrorResponseSchema,
      example: failExample('Only an admin can do this.'),
      text: 'jwt expired',
      textType: 'text/html',
    };
  }
  return responses;
}

function mergeResponses(
  standard: Record<number, RouteResponse>,
  own: Record<number, RouteResponse>,
): Record<number, RouteResponse> {
  const merged = { ...standard, ...own };
  for (const status of [401, 403]) {
    const automatic = standard[status];
    const route = own[status];
    if (route && automatic?.text !== undefined && route.text === undefined)
      merged[status] = { ...route, text: automatic.text, textType: automatic.textType };
  }
  return merged;
}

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
        Object.keys(content).length > 0
          ? { description: response.description, content: content as never }
          : { description: response.description },
      ];
    }),
  );
}

export function registerDoc(options: DocOptions): void {
  const { method, path, summary, description, tags, auth, request } = options;
  const hasInput = Boolean(request?.params ?? request?.query ?? request?.body);
  const responses = mergeResponses(standardResponses(auth, hasInput), options.responses);

  openApiRegistry.registerPath({
    method,
    path,
    summary,
    ...(description ? { description } : {}),
    tags,
    ...(auth !== 'public'
      ? { security: [{ [auth === 'refresh' ? REFRESH_AUTH : JWT_AUTH]: [] }] }
      : {}),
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
