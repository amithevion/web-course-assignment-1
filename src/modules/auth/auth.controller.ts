import type { Response } from 'express';
import type { AuthService } from './auth.service.js';
import type { LoginBody, RegisterBody } from './auth.schemas.js';

type WithBody<T> = { validated: { body: T } };

export function createAuthController(service: AuthService) {
  return {
    async register(req: WithBody<RegisterBody>, res: Response): Promise<void> {
      res.status(201).json(await service.register(req.validated.body));
    },

    async login(req: WithBody<LoginBody>, res: Response): Promise<void> {
      res.status(200).json(await service.login(req.validated.body));
    },
  };
}
