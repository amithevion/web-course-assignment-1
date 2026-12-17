import type { Response } from 'express';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { CreateReviewBody, UpdateReviewBody } from './review.schemas.js';
import type { ReviewService } from './review.service.js';

type Validated<P, Q, B> = { validated: { params: P; query: Q; body: B } };
type Protected = { user: AuthUser };

export function createReviewController(service: ReviewService) {
  return {
    async create(
      req: Validated<{ movieId: string }, undefined, CreateReviewBody> & Protected,
      res: Response,
    ): Promise<void> {
      res
        .status(201)
        .json(await service.create(req.user, req.validated.params.movieId, req.validated.body));
    },

    async list(
      req: Validated<{ movieId: string }, { page: number; limit: number }, undefined>,
      res: Response,
    ): Promise<void> {
      const { movieId } = req.validated.params;
      const { page, limit } = req.validated.query;
      res.status(200).json(await service.list(movieId, { page, limit, skip: (page - 1) * limit }));
    },

    async listMine(
      req: Validated<undefined, { page: number; limit: number }, undefined> & Protected,
      res: Response,
    ): Promise<void> {
      const { page, limit } = req.validated.query;
      res
        .status(200)
        .json(await service.listByUser(req.user.id, { page, limit, skip: (page - 1) * limit }));
    },

    async get(req: Validated<{ id: string }, undefined, undefined>, res: Response): Promise<void> {
      res.status(200).json(await service.get(req.validated.params.id));
    },

    async update(
      req: Validated<{ id: string }, undefined, UpdateReviewBody> & Protected,
      res: Response,
    ): Promise<void> {
      res
        .status(200)
        .json(await service.update(req.user, req.validated.params.id, req.validated.body));
    },

    async remove(
      req: Validated<{ id: string }, undefined, undefined> & Protected,
      res: Response,
    ): Promise<void> {
      await service.remove(req.user, req.validated.params.id);
      res.status(204).end();
    },
  };
}
