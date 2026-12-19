import express from 'express';
const router = express.Router();
import authenticate from '../common/auth_middleware';
import { authorize } from '../common/auth_middleware';
import { registerDoc } from '../common/register_doc';
import { validate } from '../common/validate';
import { idParamsSchema } from '../common/object_id';
import { USER_NOT_FOUND_MESSAGE } from '../common/messages';
import { ErrorResponseSchema, UserSchema } from '../contracts/schemas';
import { roleBodySchema } from '../schemas/admin_schemas';
import userController from '../controllers/user_controller';

router.get('/me', authenticate, userController.me.bind(userController));
registerDoc({
  method: 'get',
  path: '/users/me',
  summary: 'Get my profile (any member)',
  description:
    'Returns the user document of the account that owns the token. The password hash and the refresh tokens are never included.',
  tags: ['Users'],
  auth: 'user',
  responses: {
    200: {
      description: 'The caller profile.',
      schema: UserSchema,
      example: {
        _id: '665f1c2e8a3b4c5d6e7f8091',
        name: 'Dana Levi',
        email: 'dana@example.com',
        role: 'user',
        createdAt: '2026-12-17T09:30:00.000Z',
        updatedAt: '2026-12-17T09:30:00.000Z',
        __v: 0,
      },
    },
  },
});

// Admin routes (Half B, pair contract 3.4): authenticate, validate, then authorize('admin').
const userExample = {
  _id: '665f1c2e8a3b4c5d6e7f8091',
  name: 'Dana Levi',
  email: 'dana@example.com',
  role: 'user',
  createdAt: '2026-12-17T09:30:00.000Z',
  updatedAt: '2026-12-17T09:30:00.000Z',
  __v: 0,
} as const;

const userNotFound = {
  description: 'The user does not exist.',
  schema: ErrorResponseSchema,
  example: { status: 'fail', message: USER_NOT_FOUND_MESSAGE },
};

router.get('/', authenticate, authorize('admin'), userController.listUsers.bind(userController));
registerDoc({
  method: 'get',
  path: '/users',
  summary: 'List all users (admin)',
  description: 'A plain array of user documents, oldest first. Secrets are never included.',
  tags: ['Users'],
  auth: 'admin',
  responses: {
    200: { description: 'Every user.', schema: UserSchema.array(), example: [userExample] },
  },
});

router.put(
  '/:id/role',
  authenticate,
  validate({ params: idParamsSchema, body: roleBodySchema }),
  authorize('admin'),
  userController.setRole.bind(userController),
);
registerDoc({
  method: 'put',
  path: '/users/{id}/role',
  summary: "Change a user's role (admin)",
  tags: ['Users'],
  auth: 'admin',
  request: { params: idParamsSchema, body: roleBodySchema },
  responses: {
    200: {
      description: 'The user with the new role.',
      schema: UserSchema,
      example: { ...userExample, role: 'admin', updatedAt: '2026-12-17T10:00:00.000Z' },
    },
    404: userNotFound,
  },
});

router.delete(
  '/:id',
  authenticate,
  validate({ params: idParamsSchema }),
  authorize('admin'),
  userController.removeUser.bind(userController),
);
registerDoc({
  method: 'delete',
  path: '/users/{id}',
  summary: 'Delete a user and their reviews (admin)',
  description: 'The rating count and average of every movie they reviewed update at once.',
  tags: ['Users'],
  auth: 'admin',
  request: { params: idParamsSchema },
  responses: {
    204: { description: 'The user and their reviews were deleted.' },
    404: userNotFound,
  },
});

export = router;
