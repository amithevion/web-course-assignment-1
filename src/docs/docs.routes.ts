import { Router } from 'express';
import type { RequestHandler } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import type { SwaggerUiOptions } from 'swagger-ui-express';
import { API_TITLE, buildOpenApiDocument } from './openapi-document.js';
import { swaggerCss } from './swagger-theme.js';

/**
 * Swagger UI at `/api-docs/` and the OpenAPI document at `/api-docs.json` (Half A since pair
 * contract 3.4). It is mounted at the root by `src/app.ts`. These routes are not registered with
 * `defineRoute`, so they are not in the document, and they need no token.
 */
export const docsRouter: Router = Router();

const DOCS_PATH = '/api-docs';
const JSON_PATH = '/api-docs.json';

const uiOptions: SwaggerUiOptions = {
  customCss: swaggerCss,
  customSiteTitle: API_TITLE,
  // The UI fetches the document when the page loads, so it is as fresh as /api-docs.json.
  swaggerUrl: JSON_PATH,
  swaggerOptions: { persistAuthorization: true },
};

// helmet's default policy plus nothing external. It drops `upgrade-insecure-requests`, which makes
// some browsers load the page's own assets over https from a plain-http localhost server.
const docsPolicy: RequestHandler = helmet.contentSecurityPolicy({
  useDefaults: true,
  directives: {
    'upgrade-insecure-requests': null,
    'style-src': ["'self'", "'unsafe-inline'"],
    'font-src': ["'self'", 'data:'],
  },
});

docsRouter.get(JSON_PATH, (_req, res) => {
  res.json(buildOpenApiDocument());
});

// The page uses relative asset URLs, so it only works with a trailing slash.
docsRouter.get(DOCS_PATH, (req, res, next) => {
  const [path = DOCS_PATH, query] = req.originalUrl.split('?');
  if (path.endsWith('/')) return next();
  res.redirect(302, `${path}/${query === undefined ? '' : `?${query}`}`);
});

// Swagger UI's own scripts, styles and `swagger-ui-init.js`, served from node_modules.
docsRouter.use(DOCS_PATH, docsPolicy, ...swaggerUi.serveFiles(undefined, uiOptions));
docsRouter.get(`${DOCS_PATH}/`, swaggerUi.setup(undefined, uiOptions));
