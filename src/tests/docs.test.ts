import { readFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { z } from 'zod';
import appPromise from '../app';
import { openApiRegistry, registerDoc } from '../common/index';
import type { OpenApiDocument } from '../docs/document-shape';
import { findMissingExamples } from '../docs/examples-check';
import { compareRoutes, listExpressRoutes, listOpenApiRoutes } from '../docs/route-parity';

// E01-REQ-11: Swagger UI at /api-docs and the OpenAPI JSON at /api-docs.json, themed with the
// DESIGN.md colors, served with no token and no external assets. The documents do not read the
// database; the app promise connects it anyway. The documents are built when they are requested,
// so the `describe`s at the end of this file, which register routes and documents on the shared
// app and registry, run last and each removes or accounts for what it added.

let app: Express;

beforeAll(async () => {
  app = await appPromise;
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

const designFile = readFileSync(
  join(
    process.cwd(),
    '_bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md',
  ),
  'utf8',
);

/** The hex value of a color token in DESIGN.md's frontmatter, e.g. `ink` gives `#1C1917`. */
function designColor(token: string): string {
  const match = new RegExp(`^  ${token}: '(#[0-9A-Fa-f]{6})'`, 'm').exec(designFile);
  expect(match).not.toBeNull();
  return match![1]!;
}

describe('GET /api-docs.json', () => {
  test('serves an OpenAPI 3 document without a token', async () => {
    const res = await request(app).get('/api-docs.json');
    expect(res.statusCode).toEqual(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.openapi).toMatch(/^3\./);
  });

  test('documents Half A routes and the JWT and RefreshJWT schemes (E01-REQ-151)', async () => {
    const { body } = await request(app).get('/api-docs.json');
    expect(Object.keys(body.paths)).toEqual(
      expect.arrayContaining(['/auth/register', '/auth/login', '/reviews/{id}', '/users/me']),
    );
    // The slides send `Authorization: JWT <token>`, so the schemes are header keys, not `bearer`.
    expect(body.components.securitySchemes.JWT).toMatchObject({
      type: 'apiKey',
      in: 'header',
      name: 'Authorization',
    });
    expect(body.components.securitySchemes.RefreshJWT).toMatchObject({
      type: 'apiKey',
      in: 'header',
      name: 'Authorization',
    });
    expect(body.components.securitySchemes).not.toHaveProperty('bearerAuth');
    expect(body.paths['/users/me'].get.security).toEqual([{ JWT: [] }]);
    expect(body.paths['/auth/refreshToken'].post.security).toEqual([{ RefreshJWT: [] }]);
    expect(body.paths['/auth/logout'].post.security).toEqual([{ RefreshJWT: [] }]);
    expect(body.paths['/auth/login'].post.security).toBeUndefined();
  });

  test('has the title, version, server URL and a description with base URL, token steps and README link', async () => {
    const { body } = await request(app).get('/api-docs.json');
    expect(body.info.title).toBe('Movie Reviews API');
    expect(body.info.version).toBe('v1');
    expect(body.servers).toEqual([{ url: '/' }]);
    const description: string = body.info.description;
    expect(description).toContain('Base URL `/`');
    expect(description).not.toContain('/api/v1');
    expect(Object.keys(body.paths).filter((path) => path.startsWith('/api'))).toEqual([]);
    expect(description).toMatch(/POST \/auth\/login/);
    expect(description).toMatch(/Authorize/);
    expect(description).toMatch(/\[README\]\(https:\/\/github\.com\/[^)]+\)/);
  });

  test('says the token is held only for the open page and to click Authorize again after a reload', async () => {
    const { body } = await request(app).get('/api-docs.json');
    const description: string = body.info.description;
    expect(description).toMatch(/only for the open page/);
    expect(description).toMatch(/after a reload,? click \*\*Authorize\*\* again/);
    expect(description).not.toMatch(/keeps the token/i);
    expect(description).not.toMatch(/across reloads/i);
    // The rest of the token steps stay.
    expect(description).toContain('`JWT <token>`');
    expect(description).toContain('15 minutes');
    expect(description).toContain('POST /auth/refreshToken');
  });

  test('lists the tags in journey order', async () => {
    const { body } = await request(app).get('/api-docs.json');
    expect(body.tags.map((tag: { name: string }) => tag.name)).toEqual([
      'System',
      'Auth',
      'Movies',
      'Reviews',
      'Users',
    ]);
  });

  test('uses only listed tags on operations', async () => {
    const { body } = await request(app).get('/api-docs.json');
    const listed = body.tags.map((tag: { name: string }) => tag.name);
    const used = Object.values(body.paths as Record<string, Record<string, { tags?: string[] }>>)
      .flatMap((item) => Object.values(item))
      .flatMap((operation) => operation.tags ?? []);
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((tag) => !listed.includes(tag))).toEqual([]);
  });

  test('does not list the docs routes', async () => {
    const { body } = await request(app).get('/api-docs.json');
    expect(Object.keys(body.paths).filter((path) => path.includes('api-docs'))).toEqual([]);
  });

  test('E03-REQ-20, INV-11: lists PUT /reviews/{id} with an example and no PATCH operation', async () => {
    const { body } = await request(app).get('/api-docs.json');
    const operations = Object.values(body.paths as Record<string, Record<string, unknown>>);
    expect(operations.flatMap((item) => Object.keys(item))).not.toContain('patch');
    const put = body.paths['/reviews/{id}'].put;
    expect(put.summary).toBe('Update a review (author or admin)');
    expect(put.responses['200'].content['application/json'].example).toMatchObject({ rating: 5 });
  });
});

describe('GET /api-docs', () => {
  test('redirects to /api-docs/ so the page finds its assets, keeping the query', async () => {
    const res = await request(app).get('/api-docs?x=1');
    expect(res.statusCode).toEqual(302);
    expect(res.headers.location).toBe('/api-docs/?x=1');
    expect((await request(app).get('/api-docs')).headers.location).toBe('/api-docs/');
  });

  test('builds the Location from the docs path, never from an absolute request target', async () => {
    // supertest always sends an origin-form target, so send the absolute form by hand.
    const server = http.createServer(app).listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const location = await new Promise<string | undefined>((resolve, reject) => {
        http
          .request(
            {
              port,
              path: 'http://evil.example/api-docs?x=1&y=2',
              headers: { host: 'evil.example' },
            },
            (res) => {
              res.resume();
              expect(res.statusCode).toEqual(302);
              resolve(res.headers.location);
            },
          )
          .on('error', reject)
          .end();
      });
      expect(location).toBe('/api-docs/?x=1&y=2');
    } finally {
      server.close();
    }
  });
});

describe('GET /api-docs/', () => {
  test('serves the Swagger UI page without a token', async () => {
    const res = await request(app).get('/api-docs/');
    expect(res.statusCode).toEqual(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('<title>Movie Reviews API</title>');
    expect(res.text).toContain('swagger-ui-bundle.js');
  });

  test('applies the DESIGN.md colors as one customCss string', async () => {
    const { text } = await request(app).get('/api-docs/');
    const styles = [...text.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((match) => match[1]!);
    const themed = styles.filter((css) => css.includes('.topbar'));
    expect(themed).toHaveLength(1);
    for (const token of ['ink', 'paper', 'reel-red', 'marquee-gold']) {
      expect(themed[0]!.toLowerCase()).toContain(designColor(token).toLowerCase());
    }
  });

  test('hides the Swagger logo and URL box and leaves the method colors alone', async () => {
    const { text } = await request(app).get('/api-docs/');
    const css = text.slice(text.lastIndexOf('<style>'));
    expect(css).toMatch(/\.topbar[^{]*\.link[^{]*\{\s*display:\s*none/);
    expect(css).toMatch(/download-url-wrapper\s*\{\s*display:\s*none/);
    expect(css).not.toMatch(/opblock-(get|post|put|patch|delete)/);
  });

  test('changes only the top bar, title, info text, Authorize button and page background', async () => {
    const { text } = await request(app).get('/api-docs/');
    const css = text.slice(text.lastIndexOf('<style>'));
    expect(css).not.toContain('opblock-tag');
    expect(css).toMatch(/\.info \.title/);
    expect(css).toMatch(/\.btn\.authorize/);
  });

  test('points the UI at /api-docs.json and does not keep the token between reloads', async () => {
    const res = await request(app).get('/api-docs/swagger-ui-init.js');
    expect(res.statusCode).toEqual(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('"swaggerUrl": "/api-docs.json"');
    expect(res.text).toContain('"persistAuthorization": false');
    expect(res.text).not.toContain('"persistAuthorization": true');
    expect(res.text).toContain('"validatorUrl": null');
  });

  test('serves the Swagger UI assets itself', async () => {
    for (const asset of [
      'swagger-ui-bundle.js',
      'swagger-ui-standalone-preset.js',
      'swagger-ui.css',
    ]) {
      const res = await request(app).get(`/api-docs/${asset}`);
      expect(res.statusCode).toEqual(200);
    }
  });

  test('loads no external fonts, images, styles or scripts', async () => {
    const page = (await request(app).get('/api-docs/')).text;
    const init = (await request(app).get('/api-docs/swagger-ui-init.js')).text;
    // XML namespace names in the inline SVG sprite are identifiers, not downloads.
    const urls = [page, init]
      .join('\n')
      .replace(/xmlns(:\w+)?="[^"]*"/g, '')
      .match(/(?:https?:)?\/\/[^\s"'<>)]+/g);
    expect(urls).toBeNull();
    const references = [...page.matchAll(/\b(?:src|href)=["']([^"']+)["']/g)].map((m) => m[1]!);
    expect(references.length).toBeGreaterThan(0);
    expect(references.filter((ref) => !/^\.\//.test(ref) && !ref.startsWith('/'))).toEqual([]);
  });

  test('does not ask browsers to upgrade plain-http requests, which breaks localhost', async () => {
    const docs = await request(app).get('/api-docs/');
    expect(docs.headers['content-security-policy']).toBeDefined();
    expect(docs.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
    expect(docs.headers['content-security-policy']).toContain("script-src 'self'");
    // Other routes keep helmet's default policy.
    const health = await request(app).get('/health');
    expect(health.headers['content-security-policy']).toContain('upgrade-insecure-requests');
  });

  test('answers an unknown path under /api-docs/ with the standard 404', async () => {
    const res = await request(app).get('/api-docs/nope');
    expect(res.statusCode).toEqual(404);
    expect(res.body.status).toBe('fail');
  });

  test('answers the stock Swagger pages, which point at the petstore, with the standard 404', async () => {
    for (const path of [
      '/api-docs/index.html',
      '/api-docs/swagger-initializer.js',
      '/api-docs/index.html?url=https://example.com/spec.json',
      '/api-docs/%69ndex.html',
      '/api-docs/./swagger-initializer.js',
      '/api-docs//index.html',
      '/api-docs/INDEX.HTML',
      '/api-docs/%5Cindex.html',
      '/api-docs/%5cswagger-initializer.js',
      '/api-docs/index.html.',
      '/api-docs/index.html...',
      '/api-docs/index.html%20',
      '/api-docs/swagger-initializer.js.',
      '/api-docs/.%5Cindex.html',
    ]) {
      const res = await request(app).get(path);
      expect(res.statusCode).toEqual(404);
      expect(res.body.status).toBe('fail');
      expect(res.text).not.toContain('petstore');
    }
  });

  test('a malformed escape never names a file: the stock-file check lets it through to the static handler', async () => {
    const res = await request(app).get('/api-docs/%E0%A4%A');
    expect(res.statusCode).not.toEqual(200);
    expect(res.status).toBeLessThan(500);
    expect(res.text).not.toContain('petstore');
  });

  test('still serves the themed page and its assets after blocking the stock files', async () => {
    const page = await request(app).get('/api-docs/');
    expect(page.statusCode).toEqual(200);
    expect(page.text).toContain('<title>Movie Reviews API</title>');
    expect(page.text).not.toContain('petstore');
    for (const asset of [
      'swagger-ui-init.js',
      'swagger-ui-bundle.js',
      'swagger-ui-standalone-preset.js',
      'swagger-ui.css',
      'favicon-32x32.png',
    ]) {
      expect((await request(app).get(`/api-docs/${asset}`)).statusCode).toEqual(200);
    }
  });

  test('does not serve the dist package manifest', async () => {
    expect((await request(app).get('/api-docs/package.json')).statusCode).toEqual(404);
  });
});

// E01-REQ-12 (OKR-3, INV-11): every route of the built app is in the OpenAPI document served at
// /api-docs.json, and every operation in it has a route. This runs the real app and the real HTTP
// document; the logic itself is unit-tested in src/tests/unit/docs_parity.test.ts.

describe('docs parity over the real app', () => {
  test('has a documented operation for every Express route, and the reverse', async () => {
    const document = (await request(app).get('/api-docs.json')).body as OpenApiDocument;
    const express = listExpressRoutes(app);
    expect(express.length).toBeGreaterThan(10);

    const result = compareRoutes({ express, openapi: listOpenApiRoutes(document) });
    expect(result).toEqual({ undocumented: [], unrouted: [] });
  });

  test('sees every mounted router and the docs routes in the app', async () => {
    const express = listExpressRoutes(app).map((r) => `${r.method} ${r.path}`);
    expect(express).toEqual(
      expect.arrayContaining([
        'GET /',
        'GET /health',
        'GET /api-docs.json',
        'GET /api-docs',
        'POST /auth/login',
        'POST /auth/refreshToken',
        'GET /reviews',
        'PUT /reviews/:id',
        'GET /users/me',
      ]),
    );
    expect(express.filter((entry) => entry.startsWith('HEAD'))).toEqual([]);
  });
});

// INV-11 / OKR-3 (Excellent): every operation of the served document has a request example where
// it has a body and a success response example.

describe('examples in the served document', () => {
  test('has an example on every operation that needs one', async () => {
    const document = (await request(app).get('/api-docs.json')).body as OpenApiDocument;
    expect(Object.keys(document.paths ?? {}).length).toBeGreaterThan(5);
    expect(findMissingExamples(document)).toEqual([]);
  });

  test('would fail on a document whose operation lacks them', async () => {
    const document = (await request(app).get('/api-docs.json')).body as OpenApiDocument;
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

// E01-REQ-12: the check really fails on the real app when the two sides drift. Each case changes
// the app or the registry, which are shared inside this file: the Express route is removed again,
// and the registered operations stay, so these cases and the one after them run after every test
// that compares the two sides.

async function check() {
  const document = (await request(app).get('/api-docs.json')).body as OpenApiDocument;
  return compareRoutes({
    express: listExpressRoutes(app),
    openapi: listOpenApiRoutes(document),
  });
}

describe('docs parity catches drift on the real app', () => {
  test('reports an Express route added without registerDoc', async () => {
    app.get('/sneaky/:id', (_req, res) => {
      res.json({});
    });
    try {
      const result = await check();
      expect(result.undocumented).toEqual(['GET /sneaky/{id}']);
      expect(result.unrouted).toEqual([]);
    } finally {
      app.router.stack.pop();
    }
  });

  test('reports an operation registered without an Express route', async () => {
    openApiRegistry.registerPath({
      method: 'get',
      path: '/ghost',
      tags: ['System'],
      responses: { 200: { description: 'Nothing serves this.' } },
    });
    const result = await check();
    expect(result.unrouted).toEqual(['GET /ghost']);
    expect(result.undocumented).toEqual([]);
  });
});

// "Fresh document": the document is built when it is requested, so an operation registered after
// the app was built (Half B's movie and admin routes, in the future) appears at once.

describe('GET /api-docs.json after a later registration', () => {
  test('includes an operation registered with registerDoc after the app promise resolved', async () => {
    const before = await request(app).get('/api-docs.json');
    expect(before.body.paths['/zz-fresh']).toBeUndefined();

    registerDoc({
      method: 'get',
      path: '/zz-fresh',
      summary: 'Registered after the app was built (anyone)',
      tags: ['System'],
      auth: 'public',
      responses: {
        200: {
          description: 'Fine.',
          schema: z.object({ ok: z.boolean() }),
          example: { ok: true },
        },
      },
    });

    const after = await request(app).get('/api-docs.json');
    expect(after.body.paths['/zz-fresh'].get.summary).toBe(
      'Registered after the app was built (anyone)',
    );
  });
});
