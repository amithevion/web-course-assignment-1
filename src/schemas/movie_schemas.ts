import { z } from 'zod';
import '../common/openapi_extend';
import { GENRES } from '../contracts/dto';
import { MAX_RELEASE_YEAR_AHEAD } from '../models/movie_model';

// Request schemas of the movie routes (Half B). The limits match the Movie model, so a bad value
// is a 400 with a clear message before Mongoose ever sees it.

export const MIN_RELEASE_YEAR = 1888;
export const maxReleaseYear = () => new Date().getFullYear() + MAX_RELEASE_YEAR_AHEAD;

const TITLE_MESSAGE = 'Title must be 1 to 200 characters.';
const YEAR_MESSAGE = `Release year must be a whole number from ${MIN_RELEASE_YEAR} to ${MAX_RELEASE_YEAR_AHEAD} years from now.`;
const GENRES_MESSAGE = `Genres must hold 1 to 5 of: ${GENRES.join(', ')}.`;
const DIRECTOR_MESSAGE = 'Director must be 1 to 100 characters.';
const ACTORS_MESSAGE = 'Actors must be a list of at most 50 names, each 1 to 100 characters.';
const DESCRIPTION_MESSAGE = 'Description must be at most 2000 characters.';

const titleSchema = z
  .string({ error: TITLE_MESSAGE })
  .trim()
  .min(1, { error: TITLE_MESSAGE })
  .max(200, { error: TITLE_MESSAGE })
  .openapi({ example: 'Arrival' });

const releaseYearSchema = z
  .number({ error: YEAR_MESSAGE })
  .int({ error: YEAR_MESSAGE })
  .min(MIN_RELEASE_YEAR, { error: YEAR_MESSAGE })
  .refine((year) => year <= maxReleaseYear(), { error: YEAR_MESSAGE })
  .openapi({ example: 2016 });

const genresSchema = z
  .array(z.enum(GENRES, { error: GENRES_MESSAGE }), { error: GENRES_MESSAGE })
  .min(1, { error: GENRES_MESSAGE })
  .max(5, { error: GENRES_MESSAGE })
  .openapi({ example: ['Drama', 'Sci-Fi'] });

const directorSchema = z
  .string({ error: DIRECTOR_MESSAGE })
  .trim()
  .min(1, { error: DIRECTOR_MESSAGE })
  .max(100, { error: DIRECTOR_MESSAGE })
  .openapi({ example: 'Denis Villeneuve' });

const actorsSchema = z
  .array(
    z
      .string({ error: ACTORS_MESSAGE })
      .trim()
      .min(1, { error: ACTORS_MESSAGE })
      .max(100, { error: ACTORS_MESSAGE }),
    { error: ACTORS_MESSAGE },
  )
  .max(50, { error: ACTORS_MESSAGE })
  .openapi({ example: ['Amy Adams', 'Jeremy Renner'] });

const descriptionSchema = z
  .string({ error: DESCRIPTION_MESSAGE })
  .trim()
  .max(2000, { error: DESCRIPTION_MESSAGE })
  .openapi({ example: 'A linguist works to communicate with visitors from another world.' });

/** `POST /movies`. The creator comes from the token; rating fields are never part of the body. */
export const createMovieBodySchema = z
  .object({
    title: titleSchema,
    releaseYear: releaseYearSchema,
    genres: genresSchema,
    director: directorSchema,
    actors: actorsSchema.optional(),
    description: descriptionSchema.optional(),
  })
  .openapi('CreateMovieRequest', {
    example: {
      title: 'Arrival',
      releaseYear: 2016,
      genres: ['Drama', 'Sci-Fi'],
      director: 'Denis Villeneuve',
      actors: ['Amy Adams', 'Jeremy Renner'],
      description: 'A linguist works to communicate with visitors from another world.',
    },
  });

/** `PUT /movies/{id}`: any subset of the create fields; an empty body is a 400. */
export const updateMovieBodySchema = z
  .object({
    title: titleSchema.optional(),
    releaseYear: releaseYearSchema.optional(),
    genres: genresSchema.optional(),
    director: directorSchema.optional(),
    actors: actorsSchema.optional(),
    description: descriptionSchema.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    error: 'Send at least one field to change.',
  })
  .openapi('UpdateMovieRequest', { example: { description: 'A new, longer description.' } });

export const MOVIE_SORTS = [
  'title',
  '-title',
  'releaseYear',
  '-releaseYear',
  'rating',
  '-rating',
  'createdAt',
  '-createdAt',
] as const;
export type MovieSort = (typeof MOVIE_SORTS)[number];

const SORT_MESSAGE = `sort must be one of: ${MOVIE_SORTS.join(', ')}.`;
const YEAR_QUERY_MESSAGE = 'year must be a whole number.';
const RATING_QUERY_MESSAGE = 'minRating must be a number from 1 to 5.';

const searchText = (name: string) =>
  z
    .string({ error: `${name} must be text.` })
    .trim()
    .min(1, { error: `${name} must not be empty.` })
    .max(100, { error: `${name} must be at most 100 characters.` });

const yearQuery = (description: string) =>
  z.coerce
    .number({ error: YEAR_QUERY_MESSAGE })
    .int({ error: YEAR_QUERY_MESSAGE })
    .optional()
    .openapi({ description, example: 2016 });

/** The filters and sort of `GET /movies` (01 B s41-42). Every one is optional. */
export const listMoviesQuerySchema = z.object({
  title: searchText('title')
    .optional()
    .openapi({ description: 'Part of the title, any case.', example: 'arr' }),
  genre: z
    .enum(GENRES, { error: `genre must be one of: ${GENRES.join(', ')}.` })
    .optional()
    .openapi({ description: 'Only movies with this genre.', example: 'Drama' }),
  year: yearQuery('Only movies released in this year.'),
  yearFrom: yearQuery('Only movies released in this year or later.'),
  yearTo: yearQuery('Only movies released in this year or earlier.'),
  director: searchText('director')
    .optional()
    .openapi({ description: "Part of the director's name, any case.", example: 'villeneuve' }),
  actor: searchText('actor')
    .optional()
    .openapi({ description: "Part of an actor's name, any case.", example: 'adams' }),
  minRating: z.coerce
    .number({ error: RATING_QUERY_MESSAGE })
    .min(1, { error: RATING_QUERY_MESSAGE })
    .max(5, { error: RATING_QUERY_MESSAGE })
    .optional()
    .openapi({ description: 'Only movies whose average rating is at least this.', example: 4 }),
  sort: z.enum(MOVIE_SORTS, { error: SORT_MESSAGE }).optional().openapi({
    description:
      'Sort key; a leading `-` sorts descending. The default is `-createdAt` (newest first).',
    example: '-rating',
  }),
});

export type CreateMovieBody = z.output<typeof createMovieBodySchema>;
export type UpdateMovieBody = z.output<typeof updateMovieBodySchema>;
export type MovieQuery = z.output<typeof listMoviesQuerySchema>;
