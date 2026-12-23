import express from 'express';
const router = express.Router();
import httpStatus from 'http-status';
import authenticate from '../common/auth_middleware';
import { registerDoc } from '../common/register_doc';
import { validate } from '../common/validate';
import { idParamsSchema } from '../common/object_id';
import { ErrorResponseSchema, ReviewPageSchema, ReviewSchema } from '../contracts/schemas';
import { ALREADY_REVIEWED_MESSAGE, MOVIE_NOT_FOUND, REVIEW_NOT_FOUND } from '../common/messages';
import {
  createReviewBodySchema,
  listReviewsQuerySchema,
  updateReviewBodySchema,
} from '../schemas/review_schemas';
import reviewController from '../controllers/review_controller';

const reviewExample = {
  _id: '665f1c2e8a3b4c5d6e7f8091',
  movie: '665f1c2e8a3b4c5d6e7f8092',
  user: '665f1c2e8a3b4c5d6e7f8093',
  rating: 4,
  text: 'Smart, patient and moving.',
  createdAt: '2026-12-17T09:30:00.000Z',
  updatedAt: '2026-12-17T09:30:00.000Z',
  __v: 0,
} as const;

const notFound = (message: string) => ({
  schema: ErrorResponseSchema,
  example: { status: 'fail', message },
});

const forbidden = (description: string, message: string) => ({
  description,
  schema: ErrorResponseSchema,
  example: { status: 'fail', message },
});

router.get(
  '/',
  validate({ query: listReviewsQuerySchema }),
  reviewController.getAll.bind(reviewController),
);
registerDoc({
  method: 'get',
  path: '/reviews',
  summary: 'List reviews, optionally of one movie or one user (anyone)',
  description:
    'One page (`data`) with the totals (`meta`), newest first. Filter with `?movie=<movieId>` (a movie that does not exist is a 404) and `?user=<userId>`; with neither, every review is listed. `?user=` with the id of the signed-in member lists their own reviews.',
  tags: ['Reviews'],
  auth: 'public',
  request: { query: listReviewsQuerySchema },
  responses: {
    [httpStatus.OK]: {
      description: 'The matching reviews; `data` is empty when there are none.',
      schema: ReviewPageSchema,
      example: { data: [reviewExample], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } },
    },
    [httpStatus.NOT_FOUND]: {
      description: 'The movie in `?movie=` does not exist.',
      ...notFound(MOVIE_NOT_FOUND),
    },
  },
});

router.post(
  '/',
  authenticate,
  validate({ body: createReviewBodySchema }),
  reviewController.post.bind(reviewController),
);
registerDoc({
  method: 'post',
  path: '/reviews',
  summary: 'Add a review to a movie (member)',
  description:
    "Each member can review a movie once. The author is the signed-in member, never a field of the body. The movie's rating count and average update at once.",
  tags: ['Reviews'],
  auth: 'user',
  request: { body: createReviewBodySchema },
  responses: {
    [httpStatus.CREATED]: {
      description: 'The review was created. The body is the stored review.',
      location: `/reviews/${reviewExample._id}`,
      schema: ReviewSchema,
      example: reviewExample,
    },
    [httpStatus.CONFLICT]: {
      description: 'The member already reviewed this movie.',
      schema: ErrorResponseSchema,
      example: { status: 'fail', message: ALREADY_REVIEWED_MESSAGE },
    },
    [httpStatus.NOT_FOUND]: {
      description: 'The movie does not exist.',
      ...notFound(MOVIE_NOT_FOUND),
    },
  },
});

router.get(
  '/:id',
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
    [httpStatus.OK]: { description: 'The review.', schema: ReviewSchema, example: reviewExample },
    [httpStatus.NOT_FOUND]: {
      description: 'The review does not exist.',
      ...notFound(REVIEW_NOT_FOUND),
    },
  },
});

router.patch(
  '/:id',
  authenticate,
  validate({ params: idParamsSchema, body: updateReviewBodySchema }),
  reviewController.update.bind(reviewController),
);
registerDoc({
  method: 'patch',
  path: '/reviews/{id}',
  summary: 'Update a review (author)',
  description:
    'Send `rating`, `text` or both. An empty body is a 400. An admin can delete a review of another member, but not change it.',
  tags: ['Reviews'],
  auth: 'user',
  request: { params: idParamsSchema, body: updateReviewBodySchema },
  responses: {
    [httpStatus.OK]: {
      description: 'The updated review.',
      schema: ReviewSchema,
      example: { ...reviewExample, rating: 5, updatedAt: '2026-12-17T10:00:00.000Z' },
    },
    [httpStatus.FORBIDDEN]: forbidden(
      "The caller is not the review's author.",
      "Only the review's author can change it.",
    ),
    [httpStatus.NOT_FOUND]: {
      description: 'The review does not exist.',
      ...notFound(REVIEW_NOT_FOUND),
    },
  },
});

router.delete(
  '/:id',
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
    [httpStatus.NO_CONTENT]: { description: 'The review was deleted.' },
    [httpStatus.FORBIDDEN]: forbidden(
      "The caller is neither the review's author nor an admin.",
      "Only the review's author or an admin can delete it.",
    ),
    [httpStatus.NOT_FOUND]: {
      description: 'The review does not exist.',
      ...notFound(REVIEW_NOT_FOUND),
    },
  },
});

export = router;
