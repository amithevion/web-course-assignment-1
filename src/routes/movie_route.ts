import express from 'express';
const router = express.Router();
import httpStatus from 'http-status';
import authenticate from '../common/auth_middleware';
import { registerDoc } from '../common/register_doc';
import { validate } from '../common/validate';
import { idParamsSchema } from '../common/object_id';
import { MOVIE_NOT_FOUND } from '../common/messages';
import {
  ErrorResponseSchema,
  MovieDetailsSchema,
  MoviePageSchema,
  MovieSchema,
} from '../contracts/schemas';
import {
  createMovieBodySchema,
  listMoviesQuerySchema,
  updateMovieBodySchema,
} from '../schemas/movie_schemas';
import movieController from '../controllers/movie_controller';
import { DUPLICATE_MOVIE_MESSAGE } from '../controllers/movie_controller';

const movieExample = {
  _id: '665f1c2e8a3b4c5d6e7f8092',
  title: 'Arrival',
  releaseYear: 2016,
  genres: ['Drama', 'Sci-Fi'],
  director: 'Denis Villeneuve',
  actors: ['Amy Adams', 'Jeremy Renner'],
  description: 'A linguist works to communicate with visitors from another world.',
  createdBy: '665f1c2e8a3b4c5d6e7f8093',
  ratingCount: 3,
  ratingSum: 13,
  averageRating: 4.333333333333333,
  createdAt: '2026-12-17T09:30:00.000Z',
  updatedAt: '2026-12-17T09:30:00.000Z',
  __v: 0,
} as const;

const movieDetailsExample = {
  ...movieExample,
  aspectSummary: {
    analyzedReviews: 2,
    totalReviews: 3,
    aspects: {
      acting: { positive: 2, negative: 0, mixed: 0 },
      plot: { positive: 1, negative: 0, mixed: 1 },
      directing: { positive: 1, negative: 0, mixed: 0 },
      cinematography: { positive: 0, negative: 0, mixed: 0 },
      music: { positive: 0, negative: 1, mixed: 0 },
    },
  },
} as const;

const notFound = {
  description: 'The movie does not exist.',
  schema: ErrorResponseSchema,
  example: { status: 'fail', message: MOVIE_NOT_FOUND },
};

const forbidden = (verb: string) => ({
  description: "The caller is neither the movie's creator nor an admin.",
  schema: ErrorResponseSchema,
  example: { status: 'fail', message: `Only the movie’s creator or an admin can ${verb} it.` },
});

router.get(
  '/',
  validate({ query: listMoviesQuerySchema }),
  movieController.getAll.bind(movieController),
);
registerDoc({
  method: 'get',
  path: '/movies',
  summary: 'List and search movies (anyone)',
  description:
    'One page (`data`) with the totals (`meta`), newest first unless `sort` says otherwise. Every filter is optional and they combine: `title`, `director` and `actor` match part of the text in any case; `genre`, `year`, `yearFrom`, `yearTo` and `minRating` narrow the list. Each movie carries its number of reviews (`ratingCount`) and `averageRating`.',
  tags: ['Movies'],
  auth: 'public',
  request: { query: listMoviesQuerySchema },
  responses: {
    [httpStatus.OK]: {
      description: 'The matching movies; `data` is empty when there are none.',
      schema: MoviePageSchema,
      example: { data: [movieExample], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } },
    },
    [httpStatus.BAD_REQUEST]: {
      description: 'A filter or the sort is invalid.',
      schema: ErrorResponseSchema,
      example: { status: 'fail', message: 'minRating must be a number from 1 to 5.' },
    },
  },
});

router.post(
  '/',
  authenticate,
  validate({ body: createMovieBodySchema }),
  movieController.post.bind(movieController),
);
registerDoc({
  method: 'post',
  path: '/movies',
  summary: 'Add a movie (member)',
  description:
    'The creator is the signed-in member, never a field of the body. The rating fields start at zero and only change through reviews. A title (any case) and release year that already exist are a 409.',
  tags: ['Movies'],
  auth: 'user',
  request: { body: createMovieBodySchema },
  responses: {
    [httpStatus.CREATED]: {
      description: 'The movie was created. The body is the stored movie.',
      location: `/movies/${movieExample._id}`,
      schema: MovieSchema,
      example: { ...movieExample, ratingCount: 0, ratingSum: 0, averageRating: null },
    },
    [httpStatus.CONFLICT]: {
      description: 'The movie already exists.',
      schema: ErrorResponseSchema,
      example: { status: 'fail', message: DUPLICATE_MOVIE_MESSAGE },
    },
  },
});

router.get(
  '/:id',
  validate({ params: idParamsSchema }),
  movieController.getById.bind(movieController),
);
registerDoc({
  method: 'get',
  path: '/movies/{id}',
  summary: 'Get a movie with its ratings and what its reviews say (anyone)',
  description:
    '`aspectSummary` counts what the analysed reviews say about each aspect. Only finished analyses are counted: `analyzedReviews` of `totalReviews`.',
  tags: ['Movies'],
  auth: 'public',
  request: { params: idParamsSchema },
  responses: {
    [httpStatus.OK]: {
      description: 'The movie.',
      schema: MovieDetailsSchema,
      example: movieDetailsExample,
    },
    [httpStatus.NOT_FOUND]: notFound,
  },
});

router.patch(
  '/:id',
  authenticate,
  validate({ params: idParamsSchema, body: updateMovieBodySchema }),
  movieController.update.bind(movieController),
);
registerDoc({
  method: 'patch',
  path: '/movies/{id}',
  summary: 'Update a movie (creator or admin)',
  description: 'Send only the fields to change. An empty body is a 400.',
  tags: ['Movies'],
  auth: 'user',
  request: { params: idParamsSchema, body: updateMovieBodySchema },
  responses: {
    [httpStatus.OK]: {
      description: 'The updated movie.',
      schema: MovieSchema,
      example: {
        ...movieExample,
        description: 'A new, longer description.',
        updatedAt: '2026-12-17T10:00:00.000Z',
      },
    },
    [httpStatus.BAD_REQUEST]: {
      description: 'The input is invalid.',
      schema: ErrorResponseSchema,
      example: { status: 'fail', message: 'Send at least one field to change.' },
    },
    [httpStatus.FORBIDDEN]: forbidden('change'),
    [httpStatus.NOT_FOUND]: notFound,
    [httpStatus.CONFLICT]: {
      description: 'Another movie has this title and year.',
      schema: ErrorResponseSchema,
      example: { status: 'fail', message: DUPLICATE_MOVIE_MESSAGE },
    },
  },
});

router.delete(
  '/:id',
  authenticate,
  validate({ params: idParamsSchema }),
  movieController.del.bind(movieController),
);
registerDoc({
  method: 'delete',
  path: '/movies/{id}',
  summary: 'Delete a movie and its reviews (creator or admin)',
  tags: ['Movies'],
  auth: 'user',
  request: { params: idParamsSchema },
  responses: {
    [httpStatus.NO_CONTENT]: { description: 'The movie and all of its reviews were deleted.' },
    [httpStatus.FORBIDDEN]: forbidden('delete'),
    [httpStatus.NOT_FOUND]: notFound,
  },
});

export = router;
