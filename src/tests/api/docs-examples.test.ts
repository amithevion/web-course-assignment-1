import request from 'supertest';
import appPromise from '../../app';
import type { OpenApiDocument } from '../../docs/document-shape';
import { findMissingExamples } from '../../docs/examples-check';
import { setupTestDb } from '../helpers';

setupTestDb();

// INV-11 / OKR-3 (Excellent): every operation of the served document has a request example where
// it has a body and a success response example.

describe('examples in the served document', () => {
  it('has an example on every operation that needs one', async () => {
    const document = (await request(await appPromise).get('/api-docs.json'))
      .body as OpenApiDocument;
    expect(Object.keys(document.paths ?? {}).length).toBeGreaterThan(5);
    expect(findMissingExamples(document)).toEqual([]);
  });

  it('would fail on a document whose operation lacks them', async () => {
    const document = (await request(await appPromise).get('/api-docs.json'))
      .body as OpenApiDocument;
    const broken = structuredClone(document) as OpenApiDocument;
    const login = broken.paths!['/auth/login']!.post as {
      responses: Record<string, { content: Record<string, unknown> }>;
      requestBody: { content: Record<string, unknown> };
    };
    login.responses['200']!.content['application/json'] = { schema: { type: 'object' } };
    login.requestBody.content['application/json'] = { schema: { type: 'object' } };
    expect(findMissingExamples(broken)).toEqual([
      'POST /auth/login: 200 response has no example',
      'POST /auth/login: request body has no example',
    ]);
  });
});
