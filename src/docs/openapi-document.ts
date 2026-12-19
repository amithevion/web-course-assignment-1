import { OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';
import { openApiRegistry } from '../common/openapi_registry';

export const API_TITLE = 'Movie Reviews API';
export const API_VERSION = 'v1';
export const SERVER_URL = '/';
export const README_URL = 'https://github.com/amithevion/web-course-assignment-1#readme';

/** The tags in journey order (EXPERIENCE.md, Information Architecture): token, browse, review, administer. */
export const TAGS = [
  { name: 'System', description: 'Service status' },
  { name: 'Auth', description: 'Register, log in, refresh, log out' },
  { name: 'Movies', description: 'Catalog, search, filters' },
  { name: 'Reviews', description: 'Ratings and opinions' },
  { name: 'Users', description: 'Profile and administration' },
];

// Three short paragraphs: base URL, how to get a token, link to the README (DESIGN.md, Components).
export const DESCRIPTION = [
  `Base URL \`${SERVER_URL}\`: the paths start at the root, for example \`/reviews\`. Reading movies and reviews needs no token.`,
  'To write, call **Auth: `POST /auth/register`**, then **`POST /auth/login`**, copy `accessToken` from the response, click **Authorize** and paste `JWT <token>` (the word JWT, a space, then the token). The same header, `Authorization: JWT <token>`, works outside Swagger UI. It lasts 15 minutes; send `refreshToken` the same way to `POST /auth/refreshToken` for a new pair. The token is held only for the open page: after a reload, click **Authorize** again.',
  `The requirement map, design decisions and demo script are in the [README](${README_URL}).`,
].join('\n\n');

/**
 * Builds the OpenAPI 3 document from every operation registered so far. It runs on each request
 * (about 8 ms), so an operation registered after the app was built, such as Half B's movie and
 * admin routes, shows up at once with nothing to invalidate.
 */
export function buildOpenApiDocument() {
  return new OpenApiGeneratorV3(openApiRegistry.definitions).generateDocument({
    openapi: '3.0.3',
    info: { title: API_TITLE, version: API_VERSION, description: DESCRIPTION },
    servers: [{ url: SERVER_URL }],
    tags: TAGS,
  });
}
