import { z } from 'zod';
import { ErrorResponseSchema } from '../contracts/schemas';
import { JWT_AUTH, openApiRegistry, REFRESH_AUTH } from './openapi_registry';

/**
 * Who may call the operation. `user` and `admin` hold `authenticate` in the route line (and
 * `admin` also `authorize('admin')`); `refresh` is the refresh and logout routes, which read a
 * refresh token from the same header themselves.
 */
export type AuthMode = 'public' | 'user' | 'admin' | 'refresh';
export type HttpMethod = 'get' | 'post' | 'put' | 'delete';

/**
 * One documented response. A JSON body needs a schema and an example. `text` is the example of a
 * plain-text body (`res.sendStatus(401)`, `res.send(err.message)`, the index route); a response
 * may have both, when a status answers in either form.
 */
export type RouteResponse = {
  description: string;
  schema?: z.ZodType;
  example?: unknown;
  text?: string;
  /**
   * The content type of `text`: `res.sendStatus` answers `text/plain` (the default), and
   * `res.send('...')` of a string answers `text/html`, as Express does.
   */
  textType?: 'text/plain' | 'text/html';
};

export interface DocOptions {
  method: HttpMethod;
  /** OpenAPI-style path such as `/movies/{id}`; the route line beside it says `/movies/:id`. */
  path: string;
  /** Starts with a verb and says who may call it, e.g. "Update a movie (creator or admin)". */
  summary: string;
  description?: string;
  tags: string[];
  /** Says whether the operation carries token security. The route line holds `authenticate`. */
  auth: AuthMode;
  request?: { params?: z.ZodType; query?: z.ZodType; body?: z.ZodType };
  /** Keyed by status code. Error responses for 400, 401 and 403 are added when they apply. */
  responses: Record<number, RouteResponse>;
}

const failExample = (message: string) => ({ status: 'fail', message });

/** The answers every operation of this mode can give, which the route's own responses extend or replace. */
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
    // `authenticate` (02 A s29): `res.sendStatus(401)` and `res.status(403).send(err.message)`.
    responses[401] = { description: 'No token was sent.', text: 'Unauthorized' };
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

/** A route's own response wins; a status that `authenticate` also answers keeps its plain-text form. */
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

/**
 * Registers one OpenAPI operation in `openApiRegistry` (Swagger, AD-11). It never touches an
 * Express router: the route file writes the `router.<verb>(...)` line as in the lectures and
 * calls `registerDoc` beside it. The docs-parity test and `route_files.test.ts` fail when the
 * two drift apart.
 */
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
