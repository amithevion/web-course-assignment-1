import express from 'express';
const router = express.Router();
import authenticate from '../common/auth_middleware';
import { registerDoc } from '../common/register_doc';
import { UserSchema } from '../contracts/schemas';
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

export = router;
