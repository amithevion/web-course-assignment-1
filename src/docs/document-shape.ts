/**
 * The few parts of an OpenAPI document the docs checks read. A structural type on purpose: the
 * checks take the generated document, the JSON a test fetched, or a small hand-written one.
 */
export interface OpenApiDocument {
  openapi?: string;
  info?: { title?: string; version?: string; description?: string };
  paths?: Record<string, Record<string, unknown>>;
  components?: { schemas?: Record<string, unknown> };
}

export interface RouteKey {
  /** Upper-case HTTP method. */
  method: string;
  path: string;
}

export interface OpenApiOperation extends RouteKey {
  operation: Record<string, unknown>;
}

const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

/** Every operation of the document, in document order. Path-level keys such as `parameters` are skipped. */
export function listOperations(document: OpenApiDocument): OpenApiOperation[] {
  return Object.entries(document.paths ?? {}).flatMap(([path, item]) =>
    Object.entries(item)
      .filter(([key]) => HTTP_METHODS.includes(key))
      .map(([method, operation]) => ({
        method: method.toUpperCase(),
        path,
        operation: operation as Record<string, unknown>,
      })),
  );
}
