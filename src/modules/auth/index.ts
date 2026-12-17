// Composition root of the auth module (AD-1). This is the one place that wires the layers:
//
//   user service (shared, from `../users/index.ts`) -> auth service -> controller
//
// Each layer receives the one below it as an argument, so unit tests can pass fakes. Routes
// (`auth.routes.ts`) import only the controller from here, plus schemas and `defineRoute`;
// they never import a service, a repository or a model. Copy this shape for every module:
// build the instances in `index.ts`, export the controller, and let `*.routes.ts` stay a
// thin description of paths, schemas and docs.
import { signAccessToken } from '../../common/auth/token.js';
import { config } from '../../config/env.js';
import { userService } from '../users/index.js';
import { createAuthController } from './auth.controller.js';
import { createAuthService } from './auth.service.js';

const authService = createAuthService({
  users: userService,
  signToken: signAccessToken,
  expiresIn: config.JWT_EXPIRES_IN,
});

export const authController = createAuthController(authService);
