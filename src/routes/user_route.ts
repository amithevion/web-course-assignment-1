import express from 'express';
const router = express.Router();
import httpStatus from 'http-status';
import authenticate from '../common/auth_middleware';
import { authorize } from '../common/auth_middleware';
import { registerDoc } from '../common/register_doc';
import { validate } from '../common/validate';
import { idParamsSchema } from '../common/object_id';
import {
  DELETE_SELF_MESSAGE,
  DEMOTE_SELF_MESSAGE,
  USER_NOT_FOUND_MESSAGE,
} from '../common/messages';
import { pagingQuerySchema } from '../common/paging';
import { ErrorResponseSchema, UserPageSchema, UserSchema } from '../contracts/schemas';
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
    [httpStatus.OK]: {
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

router.delete('/me', authenticate, userController.removeMe.bind(userController));
registerDoc({
  method: 'delete',
  path: '/users/me',
  summary: 'Delete my account and my reviews (any member except an admin)',
  description:
    'The rating count and average of every movie the caller reviewed update at once. Movies the caller added stay in the catalog. The tokens of the account stop working. An admin cannot delete their own account.',
  tags: ['Users'],
  auth: 'user',
  responses: {
    [httpStatus.NO_CONTENT]: { description: 'The account and its reviews were deleted.' },
    [httpStatus.FORBIDDEN]: {
      description: 'The caller is an admin.',
      schema: ErrorResponseSchema,
      example: { status: 'fail', message: DELETE_SELF_MESSAGE },
    },
  },
});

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

router.get(
  '/',
  authenticate,
  validate({ query: pagingQuerySchema }),
  authorize('admin'),
  userController.listUsers.bind(userController),
);
registerDoc({
  method: 'get',
  path: '/users',
  summary: 'List all users (admin)',
  description:
    'One page of user documents (`data`) with the totals (`meta`), oldest first. Secrets are never included.',
  tags: ['Users'],
  auth: 'admin',
  request: { query: pagingQuerySchema },
  responses: {
    [httpStatus.OK]: {
      description: 'The users.',
      schema: UserPageSchema,
      example: { data: [userExample], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } },
    },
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
    [httpStatus.OK]: {
      description: 'The user with the new role.',
      schema: UserSchema,
      example: { ...userExample, role: 'admin', updatedAt: '2026-12-17T10:00:00.000Z' },
    },
    [httpStatus.FORBIDDEN]: {
      description: 'The caller is not an admin, or an admin tries to remove their own admin role.',
      schema: ErrorResponseSchema,
      example: { status: 'fail', message: DEMOTE_SELF_MESSAGE },
    },
    [httpStatus.NOT_FOUND]: userNotFound,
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
    [httpStatus.NO_CONTENT]: { description: 'The user and their reviews were deleted.' },
    [httpStatus.FORBIDDEN]: {
      description: 'The caller is not an admin, or an admin tries to delete their own account.',
      schema: ErrorResponseSchema,
      example: { status: 'fail', message: DELETE_SELF_MESSAGE },
    },
    [httpStatus.NOT_FOUND]: userNotFound,
  },
});

export = router;
