import express from 'express';
const router = express.Router();
import authenticate from '../common/auth_middleware';
import { registerDoc } from '../common/register_doc';
import { validate } from '../common/validate';
import { idParamsSchema } from '../common/object_id';
import { pagingQuerySchema } from '../common/paging';
import { ErrorResponseSchema, ReviewDtoSchema } from '../contracts/schemas';
import { ALREADY_REVIEWED_MESSAGE, MOVIE_NOT_FOUND, REVIEW_NOT_FOUND } from '../common/messages';
import {
  createReviewBodySchema,
  movieReviewsParamsSchema,
  reviewPageSchema,
  updateReviewBodySchema,
} from '../schemas/review_schemas';
import reviewController from '../controllers/review_controller';

const idExample = '665f1c2e8a3b4c5d6e7f8091';
const reviewExample = {
  id: idExample,
  movieId: '665f1c2e8a3b4c5d6e7f8092',
  user: { id: '665f1c2e8a3b4c5d6e7f8093', name: 'Dana Levi' },
  rating: 4,
  text: 'Smart, patient and moving.',
  createdAt: '2026-12-17T09:30:00.000Z',
  updatedAt: '2026-12-17T09:30:00.000Z',
} as const;

const notFound = (message: string) => ({
  schema: ErrorResponseSchema,
  example: { error: { code: 'NOT_FOUND', message } },
});

const forbidden = (verb: string) => ({
  description: "The caller is neither the review's author nor an admin.",
  schema: ErrorResponseSchema,
  example: {
    error: { code: 'FORBIDDEN', message: `Only the review's author or an admin can ${verb} it.` },
  },
});

router.get(
  '/movies/:movieId/reviews',
  validate({ params: movieReviewsParamsSchema, query: pagingQuerySchema }),
  reviewController.list.bind(reviewController),
);
registerDoc({
  method: 'get',
  path: '/movies/{movieId}/reviews',
  summary: "List a movie's reviews (anyone)",
  description: 'Newest first. Paged with `page` (default 1) and `limit` (default 20, max 100).',
  tags: ['Reviews'],
  auth: 'public',
  request: { params: movieReviewsParamsSchema, query: pagingQuerySchema },
  responses: {
    200: {
      description: 'One page of reviews; `data` is empty when there are none.',
      schema: reviewPageSchema,
      example: {
        data: [reviewExample],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    },
    404: { description: 'The movie does not exist.', ...notFound(MOVIE_NOT_FOUND) },
  },
});

router.post(
  '/movies/:movieId/reviews',
  authenticate,
  validate({ params: movieReviewsParamsSchema, body: createReviewBodySchema }),
  reviewController.post.bind(reviewController),
);
registerDoc({
  method: 'post',
  path: '/movies/{movieId}/reviews',
  summary: 'Add a review to a movie (member)',
  description:
    "Each member can review a movie once. The movie's rating count and average update at once.",
  tags: ['Reviews'],
  auth: 'user',
  request: { params: movieReviewsParamsSchema, body: createReviewBodySchema },
  responses: {
    201: {
      description: 'The review was created.',
      schema: ReviewDtoSchema,
      example: reviewExample,
    },
    404: { description: 'The movie does not exist.', ...notFound(MOVIE_NOT_FOUND) },
    409: {
      description: 'The member already reviewed this movie.',
      schema: ErrorResponseSchema,
      example: { error: { code: 'CONFLICT', message: ALREADY_REVIEWED_MESSAGE } },
    },
  },
});

router.get(
  '/reviews/:id',
  validate({ params: idParamsSchema }),
  reviewController.getById.bind(reviewController),
);
registerDoc({
  method: 'get',
  path: '/reviews/{id}',
  summary: 'Get a review (anyone)',
  tags: ['Reviews'],
  auth: 'public',
  request: { params: idParamsSchema },
  responses: {
    200: { description: 'The review.', schema: ReviewDtoSchema, example: reviewExample },
    404: { description: 'The review does not exist.', ...notFound(REVIEW_NOT_FOUND) },
  },
});

router.put(
  '/reviews/:id',
  authenticate,
  validate({ params: idParamsSchema, body: updateReviewBodySchema }),
  reviewController.update.bind(reviewController),
);
registerDoc({
  method: 'put',
  path: '/reviews/{id}',
  summary: 'Update a review (author or admin)',
  description: 'Send `rating`, `text` or both. An empty body is a 400.',
  tags: ['Reviews'],
  auth: 'user',
  request: { params: idParamsSchema, body: updateReviewBodySchema },
  responses: {
    200: {
      description: 'The updated review.',
      schema: ReviewDtoSchema,
      example: { ...reviewExample, rating: 5, updatedAt: '2026-12-17T10:00:00.000Z' },
    },
    403: forbidden('change'),
    404: { description: 'The review does not exist.', ...notFound(REVIEW_NOT_FOUND) },
  },
});

router.delete(
  '/reviews/:id',
  authenticate,
  validate({ params: idParamsSchema }),
  reviewController.del.bind(reviewController),
);
registerDoc({
  method: 'delete',
  path: '/reviews/{id}',
  summary: 'Delete a review (author or admin)',
  description: "The movie's rating count and average update at once.",
  tags: ['Reviews'],
  auth: 'user',
  request: { params: idParamsSchema },
  responses: {
    204: { description: 'The review was deleted.' },
    403: forbidden('delete'),
    404: { description: 'The review does not exist.', ...notFound(REVIEW_NOT_FOUND) },
  },
});

router.get(
  '/users/me/reviews',
  authenticate,
  validate({ query: pagingQuerySchema }),
  reviewController.listMine.bind(reviewController),
);
registerDoc({
  method: 'get',
  path: '/users/me/reviews',
  summary: 'List my reviews (any member)',
  description:
    'Your own reviews across movies, newest first. Paged with `page` (default 1) and `limit` (default 20, max 100).',
  tags: ['Users'],
  auth: 'user',
  request: { query: pagingQuerySchema },
  responses: {
    200: {
      description: 'One page of your reviews; `data` is empty when you have none.',
      schema: reviewPageSchema,
      example: {
        data: [reviewExample],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    },
  },
});

export = router;
