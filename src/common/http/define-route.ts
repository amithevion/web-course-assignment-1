import type { RequestHandler, Response, Router } from 'express';
import type { Request } from 'express';
import type { z } from 'zod';
import { ErrorResponseSchema } from '../../contracts/schemas.js';
import type { AuthUser } from '../auth/auth-user.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { BEARER_AUTH, openApiRegistry } from '../openapi/registry.js';

export type AuthMode = 'public' | 'user' | 'admin';
export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** One documented response. A response with a body needs a schema and an example. */
export type RouteResponse =
  | { description: string; schema: z.ZodType; example: unknown }
  | { description: string; schema?: undefined; example?: undefined };

type Input<T> = T extends z.ZodType ? z.output<T> : undefined;

/** The request a handler receives: parsed input on `validated`, and `user` on protected routes. */
export type RouteRequest<
  P extends z.ZodType | undefined,
  Q extends z.ZodType | undefined,
  B extends z.ZodType | undefined,
  A extends AuthMode,
> = Request & {
  validated: { params: Input<P>; query: Input<Q>; body: Input<B> };
} & (A extends 'public' ? unknown : { user: AuthUser });

export interface RouteOptions<
  P extends z.ZodType | undefined,
  Q extends z.ZodType | undefined,
  B extends z.ZodType | undefined,
  A extends AuthMode,
> {
  method: HttpMethod;
  /** OpenAPI-style path such as `/movies/{id}`; registered in Express as `/movies/:id`. */
  path: string;
  /** Starts with a verb and says who may call it, e.g. "Update a movie (creator or admin)". */
  summary: string;
  description?: string;
  tags: string[];
  auth: A;
  request?: { params?: P; query?: Q; body?: B };
  /** Keyed by status code. Error responses for 400, 401 and 403 are added when they apply. */
  responses: Record<number, RouteResponse>;
  handler: (req: RouteRequest<P, Q, B, A>, res: Response) => unknown;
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
 * Registers a route in Express and in `openApiRegistry` from one definition (AD-11).
 * Order of checks: token, input, role, then the handler (pair contract 3.1: a caller with a
 * valid token and bad input gets 400 before 403).
 */
export function defineRoute<
  P extends z.ZodType | undefined = undefined,
  Q extends z.ZodType | undefined = undefined,
  B extends z.ZodType | undefined = undefined,
  A extends AuthMode = 'public',
>(router: Router, options: RouteOptions<P, Q, B, A>): void {
  const { method, path, summary, description, tags, auth, request, handler } = options;
  const hasInput = Boolean(request?.params ?? request?.query ?? request?.body);
  const responses = { ...standardResponses(auth, hasInput), ...options.responses };

  const middleware: RequestHandler[] = [];
  if (auth !== 'public') middleware.push(authenticate);
  // Always runs, so `req.validated` is set (to `{}` at least) on every route.
  middleware.push(
    validate({
      ...(request?.params ? { params: request.params } : {}),
      ...(request?.query ? { query: request.query } : {}),
      ...(request?.body ? { body: request.body } : {}),
    }),
  );
  if (auth === 'admin') middleware.push(authorize('admin'));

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

  const expressPath = path.replace(/\{(\w+)\}/g, ':$1');
  router[method](expressPath, ...middleware, (req, res) =>
    handler(req as RouteRequest<P, Q, B, A>, res),
  );
}
