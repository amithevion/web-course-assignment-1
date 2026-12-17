import { posix } from 'node:path';
import { Router } from 'express';
import type { RequestHandler } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import type { SwaggerUiOptions } from 'swagger-ui-express';
import { NotFoundError } from '../common/errors';
import { API_TITLE, buildOpenApiDocument } from '../docs/openapi-document';
import { swaggerCss } from '../docs/swagger-theme';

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
  // `persistAuthorization: false` keeps the token in the open page only, as a real client app would
  // (story 1.7): a reload clears it and the user clicks Authorize again. It is the Swagger UI
  // default; it is written out so the intent is visible.
  // `validatorUrl: null` turns off the online badge, which would call validator.swagger.io.
  swaggerOptions: { persistAuthorization: false, validatorUrl: null },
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
// The Location is the docs path plus the original query string, never the request's own URL: a
// request target in absolute form (`GET http://host/api-docs`) must not choose where we redirect.
docsRouter.get(DOCS_PATH, (req, res, next) => {
  if (req.path.endsWith('/')) return next();
  const queryStart = req.originalUrl.indexOf('?');
  res.redirect(302, `${DOCS_PATH}/${queryStart === -1 ? '' : req.originalUrl.slice(queryStart)}`);
});

// swagger-ui-express serves the whole swagger-ui-dist folder. Its stock `index.html` and
// `swagger-initializer.js` load the Swagger petstore, an external URL; the themed page never uses
// them, so they answer 404 in the ErrorResponse shape.
const STOCK_FILES = new Set(['/index.html', '/swagger-initializer.js']);
const hideStockFiles: RequestHandler = (req, _res, next) => {
  let file: string;
  try {
    // Windows file systems read `\` as `/` and drop trailing dots and spaces, so a name that is
    // spelled that way must be refused too.
    file = posix
      .normalize(decodeURIComponent(req.path).replace(/\\/g, '/'))
      .toLowerCase()
      .replace(/[. ]+$/, '');
  } catch {
    return next(); // a malformed escape never names a file; the static handler rejects it
  }
  if (!STOCK_FILES.has(file)) return next();
  const path = req.originalUrl.split('?')[0];
  next(new NotFoundError(`Route not found: ${req.method} ${path}.`));
};

// Swagger UI's own scripts, styles and `swagger-ui-init.js`, served from node_modules.
docsRouter.use(
  DOCS_PATH,
  docsPolicy,
  hideStockFiles,
  ...swaggerUi.serveFiles(undefined, uiOptions),
);
docsRouter.get(`${DOCS_PATH}/`, swaggerUi.setup(undefined, uiOptions));
