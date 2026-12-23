import { posix } from 'node:path';
import express from 'express';
import { RequestHandler } from 'express';
import helmet from 'helmet';
import httpStatus from 'http-status';
import swaggerUi from 'swagger-ui-express';
import { SwaggerUiOptions } from 'swagger-ui-express';
import { sendError } from '../common/send_error';
import { API_TITLE, buildOpenApiDocument } from '../docs/openapi-document';
import { swaggerCss } from '../docs/swagger-theme';

const router = express.Router();

const DOCS_PATH = '/api-docs';
const JSON_PATH = '/api-docs.json';

const uiOptions: SwaggerUiOptions = {
  customCss: swaggerCss,
  customSiteTitle: API_TITLE,
  swaggerUrl: JSON_PATH,
  swaggerOptions: { persistAuthorization: false, validatorUrl: null },
};

const docsPolicy: RequestHandler = helmet.contentSecurityPolicy({
  useDefaults: true,
  directives: {
    // It makes some browsers load the assets over https from http://localhost.
    'upgrade-insecure-requests': null,
    'style-src': ["'self'", "'unsafe-inline'"],
    'font-src': ["'self'", 'data:'],
  },
});

router.get(JSON_PATH, (_req, res) => {
  res.json(buildOpenApiDocument());
});

// Redirects to a fixed path, so the request cannot choose the target.
router.get(DOCS_PATH, (req, res, next) => {
  if (req.path.endsWith('/')) return next();
  const queryStart = req.originalUrl.indexOf('?');
  res.redirect(
    httpStatus.FOUND,
    `${DOCS_PATH}/${queryStart === -1 ? '' : req.originalUrl.slice(queryStart)}`,
  );
});

// Swagger UI's stock pages load an external petstore.
const STOCK_FILES = new Set(['/index.html', '/swagger-initializer.js']);
const hideStockFiles: RequestHandler = (req, res, next) => {
  let file: string;
  try {
    // Windows reads `\` as `/` and drops trailing dots and spaces.
    file = posix
      .normalize(decodeURIComponent(req.path).replace(/\\/g, '/'))
      .toLowerCase()
      .replace(/[. ]+$/, '');
  } catch {
    return next();
  }
  if (!STOCK_FILES.has(file)) return next();
  const path = req.originalUrl.split('?')[0];
  sendError(res, `Route not found: ${req.method} ${path}.`, httpStatus.NOT_FOUND);
};

router.use(DOCS_PATH, docsPolicy, hideStockFiles, ...swaggerUi.serveFiles(undefined, uiOptions));
router.get(`${DOCS_PATH}/`, swaggerUi.setup(undefined, uiOptions));

export = router;
