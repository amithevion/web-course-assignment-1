import { Router } from 'express';
import { defineRoute } from '../../common/http/define-route.js';
import { UserDtoSchema } from '../../contracts/schemas.js';
import { createUsersController } from './users.controller.js';
import { userService } from './user-admin.js';

const controller = createUsersController(userService);

export const usersRouter: Router = Router();

defineRoute(usersRouter, {
  method: 'get',
  path: '/users/me',
  summary: 'Get my profile (any member)',
  description:
    'Returns the account that owns the bearer token. The password hash is never included.',
  tags: ['Users'],
  auth: 'user',
  responses: {
    200: {
      description: 'The caller profile.',
      schema: UserDtoSchema,
      example: {
        id: '665f1c2e8a3b4c5d6e7f8091',
        name: 'Dana Levi',
        email: 'dana@example.com',
        role: 'user',
        createdAt: '2026-12-17T09:30:00.000Z',
      },
    },
  },
  handler: controller.me,
});
