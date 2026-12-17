// Composition root of the users module (AD-1); same shape as `../auth/index.ts`:
//
//   repository -> user service -> controller, and repository + user service -> UserAdmin
//
// This file builds the one `userService` of the app (one instance, one bcrypt decoy hash) and
// exports it for other composition roots, such as `../auth/index.ts`. It never imports a route
// file, so routes can import it without a cycle. `users.routes.ts` imports only the controller.
import { config } from '../../config/env';
import { createUserAdmin } from './user-admin.factory';
import type { UserAdmin } from './user-admin.factory';
import { userRepository } from './user.repository';
import { createUserService } from './user.service';
import type { UserService } from './user.service';
import { createUsersController } from './users.controller';

export const userService: UserService = createUserService({
  repository: userRepository,
  bcryptRounds: config.BCRYPT_ROUNDS,
});

export const usersController = createUsersController(userService);

export const userAdmin: UserAdmin = createUserAdmin({
  repository: userRepository,
  service: userService,
});
