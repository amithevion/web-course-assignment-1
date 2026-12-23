import httpStatus from 'http-status';
import { listOperations } from './document-shape';
import { OpenApiDocument } from './document-shape';

type Json = Record<string, unknown>;

const asObject = (value: unknown): Json | undefined =>
  typeof value === 'object' && value !== null ? (value as Json) : undefined;

function resolveSchema(document: OpenApiDocument, schema: Json | undefined): Json | undefined {
  let current = schema;
  for (let depth = 0; depth < 5; depth++) {
    const ref = typeof current?.$ref === 'string' ? current.$ref : undefined;
    if (!ref) return current;
    const name = /^#\/components\/schemas\/(.+)$/.exec(ref)?.[1];
    current = name ? asObject(document.components?.schemas?.[name]) : undefined;
  }
  return current;
}

function hasExample(document: OpenApiDocument, content: unknown): boolean {
  const media = asObject(Object.values(asObject(content) ?? {})[0]);
  if (!media) return false;
  if (media.example !== undefined) return true;
  if (Object.keys(asObject(media.examples) ?? {}).length > 0) return true;
  return resolveSchema(document, asObject(media.schema))?.example !== undefined;
}

export function findMissingExamples(document: OpenApiDocument): string[] {
  const problems: string[] = [];
  for (const { method, path, operation } of listOperations(document)) {
    const where = `${method} ${path}`;
    const responses = asObject(operation.responses) ?? {};
    const success = Object.keys(responses).filter((status) => /^2\d\d$/.test(status));
    if (success.length === 0) problems.push(`${where}: no 2xx response`);
    for (const status of success) {
      if (status === String(httpStatus.NO_CONTENT)) continue;
      if (!hasExample(document, asObject(responses[status])?.content)) {
        problems.push(`${where}: ${status} response has no example`);
      }
    }
    const body = asObject(operation.requestBody);
    if (body && !hasExample(document, body.content)) {
      problems.push(`${where}: request body has no example`);
    }
  }
  return problems;
}
