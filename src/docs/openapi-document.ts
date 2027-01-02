import { OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';
import { openApiRegistry } from '../common/openapi_registry';

export const API_TITLE = 'Movie Reviews API';
export const API_VERSION = 'v1';
export const SERVER_URL = '/';
export const README_URL = 'https://github.com/amithevion/movie-reviews/tree/assignment-2#readme';

export const TAGS = [
  { name: 'System', description: 'Service status' },
  { name: 'Auth', description: 'Register, log in, refresh, log out' },
  { name: 'Movies', description: 'Catalog, search, filters' },
  { name: 'Reviews', description: 'Ratings and opinions' },
  { name: 'Users', description: 'Profile and administration' },
];

export const DESCRIPTION = [
  `Base URL \`${SERVER_URL}\`: the paths start at the root, for example \`/reviews\`. Reading movies and reviews needs no token.`,
  'To write: register once, then log in and copy `accessToken`. Click **Authorize** and paste only the token. It lasts 15 minutes. To get a new pair, send `refreshToken` in the body of `POST /auth/refresh-token`.',
  `How to run the project and the design decisions are in the [README](${README_URL}).`,
].join('\n\n');

export function buildOpenApiDocument() {
  return new OpenApiGeneratorV3(openApiRegistry.definitions).generateDocument({
    openapi: '3.0.3',
    info: { title: API_TITLE, version: API_VERSION, description: DESCRIPTION },
    servers: [{ url: SERVER_URL }],
    tags: TAGS,
  });
}
