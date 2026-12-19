import { Request, Response } from 'express';
import { QueryFilter } from 'mongoose';
import { isOwnerOrAdmin } from '../common/auth_middleware';
import { MOVIE_NOT_FOUND } from '../common/messages';
import { errorMessage, sendError } from '../common/send_error';
import { getReviewCascade } from '../contracts/registry';
import Movie from '../models/movie_model';
import { IMovie } from '../models/movie_model';
import { CreateMovieBody, MovieQuery, MovieSort, UpdateMovieBody } from '../schemas/movie_schemas';
import { contains } from '../services/movie_service';
import { BaseController } from './base_controller';

/** The 400 for a second movie with the same title (any case) and release year. */
export const DUPLICATE_MOVIE_MESSAGE = 'A movie with this title and year already exists.';

const SORT_FIELDS: Record<string, keyof IMovie> = {
  title: 'title',
  releaseYear: 'releaseYear',
  rating: 'averageRating',
  createdAt: 'createdAt',
};

const isDuplicate = (error: unknown) => (error as { code?: unknown }).code === 11000;

/**
 * Movies (Half B). It extends `BaseController` for the movie model and overrides what differs:
 * the list takes filters and a sort from the query, a create stores the signed-in member as
 * `createdBy`, an update or delete is for the creator or an admin, a duplicate title and year is
 * a 400 with its own text, and a delete also removes the movie's reviews through the
 * `ReviewCascade` port (read at call time, pair contract 3.5). The rating fields are never
 * written here: only Half A's reviews code changes them, through `MovieRatings`.
 */
export class MovieController extends BaseController<IMovie> {
  notFoundMessage = MOVIE_NOT_FOUND;

  constructor() {
    super(Movie);
  }

  protected override listFilter(req: Request): QueryFilter<IMovie> {
    const { title, genre, year, yearFrom, yearTo, director, actor, minRating } =
      req.query as MovieQuery;
    const filter: Record<string, unknown> = {};
    if (title) filter.title = contains(title);
    if (genre) filter.genres = genre;
    if (director) filter.director = contains(director);
    if (actor) filter.actors = contains(actor);
    if (year !== undefined || yearFrom !== undefined || yearTo !== undefined) {
      filter.releaseYear = {
        ...(year !== undefined ? { $eq: year } : {}),
        ...(yearFrom !== undefined ? { $gte: yearFrom } : {}),
        ...(yearTo !== undefined ? { $lte: yearTo } : {}),
      };
    }
    if (minRating !== undefined) filter.averageRating = { $gte: minRating };
    return filter as QueryFilter<IMovie>;
  }

  /** The sort of `?sort=` (a leading `-` is descending), then `_id` so equal keys keep one order. */
  movieSort(sort: MovieSort | undefined): Record<string, 1 | -1> {
    const key = sort ?? '-createdAt';
    const direction = key.startsWith('-') ? -1 : 1;
    const field = SORT_FIELDS[key.replace(/^-/, '')];
    return { [field]: direction, _id: direction };
  }

  // Handlers (bind them when passing them to a route) ---------------------------------------

  override async getAll(req: Request, res: Response): Promise<void> {
    console.log('getAll');
    try {
      const { sort } = req.query as MovieQuery;
      const movies = await Movie.find(this.listFilter(req)).sort(this.movieSort(sort));
      res.status(200).json(movies);
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }

  override async post(req: Request, res: Response): Promise<void> {
    console.log(req.body);
    try {
      const body = req.body as CreateMovieBody;
      const saved = await new Movie({ ...body, createdBy: req.user!._id }).save();
      res.status(201).json(saved);
    } catch (error) {
      console.log(error);
      sendError(res, isDuplicate(error) ? DUPLICATE_MOVIE_MESSAGE : errorMessage(error));
    }
  }

  override async update(req: Request, res: Response): Promise<void> {
    console.log('update');
    try {
      const id = String(req.params.id);
      const movie = await this.findDoc(id);
      if (movie == null) return void sendError(res, MOVIE_NOT_FOUND, 404);
      if (!isOwnerOrAdmin(req.user!, movie.createdBy.toHexString())) {
        return void sendError(res, 'Only the movie’s creator or an admin can change it.', 403);
      }
      const changes = req.body as UpdateMovieBody;
      const updated = await Movie.findByIdAndUpdate(
        id,
        { $set: changes },
        { returnDocument: 'after', runValidators: true },
      );
      if (updated == null) return void sendError(res, MOVIE_NOT_FOUND, 404);
      res.status(200).json(updated);
    } catch (error) {
      console.log(error);
      sendError(res, isDuplicate(error) ? DUPLICATE_MOVIE_MESSAGE : errorMessage(error));
    }
  }

  override async del(req: Request, res: Response): Promise<void> {
    console.log('del');
    try {
      const id = String(req.params.id);
      const movie = await this.findDoc(id);
      if (movie == null) return void sendError(res, MOVIE_NOT_FOUND, 404);
      if (!isOwnerOrAdmin(req.user!, movie.createdBy.toHexString())) {
        return void sendError(res, 'Only the movie’s creator or an admin can delete it.', 403);
      }
      const deleted = await Movie.findByIdAndDelete(id);
      if (deleted == null) return void sendError(res, MOVIE_NOT_FOUND, 404);
      // After the movie is gone, so no new review can land on it; the ratings go with it.
      await getReviewCascade().removeAllByMovie(id);
      res.status(204).end();
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }
}

const movieController = new MovieController();

export default movieController;
