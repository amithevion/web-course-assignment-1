import type { AuthMode } from '../../common/register_doc';

/** The schema objects a `validate({ params, query, body })` call received. */
export interface ValidatedParts {
  params?: unknown;
  query?: unknown;
  body?: unknown;
}

/** What one route line holds, read from the handlers Express stored for it. */
export interface RouteLineFacts {
  key: string;
  authenticate: boolean;
  /** True when the line holds `authorize('admin')` and nothing but admin. */
  adminOnly: boolean;
  /** The schemas given to `validate(...)` on the line, or undefined when it has no `validate`. */
  validated?: ValidatedParts;
}

/** What one `registerDoc` call received for the same route. */
export interface DocFacts {
  key: string;
  auth: AuthMode;
  request?: ValidatedParts;
}

const PARTS = ['params', 'query', 'body'] as const;

/**
 * Compares one route line with its `registerDoc` registration and returns one message per
 * disagreement (empty when they agree):
 * - `auth: 'admin'` exactly when the line holds `authorize('admin')`;
 * - token security: `auth` 'user' or 'admin' exactly when the line holds `authenticate` (`auth: 'refresh'`
 *   routes read the refresh token inside the handler, so their line has no `authenticate`);
 * - the schema object for each request part is the same object in `validate(...)` and in `registerDoc`.
 */
export function disagreements(line: RouteLineFacts, doc: DocFacts): string[] {
  const found: string[] = [];
  const key = line.key;
  if ((doc.auth === 'admin') !== line.adminOnly) {
    found.push(
      doc.auth === 'admin'
        ? `${key}: the doc says auth 'admin' but the route line has no authorize('admin')`
        : `${key}: the route line has authorize('admin') but the doc says auth '${doc.auth}'`,
    );
  }
  if ((doc.auth === 'user' || doc.auth === 'admin') !== line.authenticate) {
    found.push(
      line.authenticate
        ? `${key}: the route line has authenticate but the doc says auth '${doc.auth}'`
        : `${key}: the doc says auth '${doc.auth}' but the route line has no authenticate`,
    );
  }
  for (const part of PARTS) {
    const inLine = line.validated?.[part];
    const inDoc = doc.request?.[part];
    if (inLine !== inDoc) {
      found.push(
        inLine === undefined || inDoc === undefined
          ? `${key}: the ${part} schema is on only one of validate(...) and registerDoc`
          : `${key}: the ${part} schema in validate(...) is not the object passed to registerDoc`,
      );
    }
  }
  return found;
}
