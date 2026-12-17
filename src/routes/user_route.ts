import express from 'express';
const router = express.Router();
import authenticate from '../common/auth_middleware';
import { registerDoc } from '../common/register_doc';
import { UserDtoSchema } from '../contracts/schemas';
import userController from '../controllers/user_controller';

router.get('/users/me', authenticate, userController.me.bind(userController));
registerDoc({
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
});

export = router;
