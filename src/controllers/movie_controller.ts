import { Request, Response } from 'express';
import httpStatus from 'http-status';
import { QueryFilter } from 'mongoose';
import { isOwnerOrAdmin } from '../common/auth_middleware';
import { MOVIE_NOT_FOUND } from '../common/messages';
import { logError } from '../common/log_error';
import { sendCaughtError, sendError } from '../common/send_error';
import { getReviewCascade } from '../contracts/registry';
import Movie from '../models/movie_model';
import { IMovie } from '../models/movie_model';
import { CreateMovieBody, MovieQuery, MovieSort, UpdateMovieBody } from '../schemas/movie_schemas';
import { aspectSummaryOf } from '../services/analysis_service';
import { contains } from '../services/movie_service';
import { BaseController } from './base_controller';

export const DUPLICATE_MOVIE_MESSAGE = 'A movie with this title and year already exists.';

const SORT_FIELDS: Record<string, keyof IMovie> = {
  title: 'title',
  releaseYear: 'releaseYear',
  rating: 'averageRating',
  createdAt: 'createdAt',
};

const isDuplicate = (error: unknown) => (error as { code?: unknown }).code === 11000;

export class MovieController extends BaseController<IMovie> {
  notFoundMessage = MOVIE_NOT_FOUND;

  constructor() {
    super(Movie);
  }

  protected override listFilter(req: Request): QueryFilter<IMovie> {
    const { title, genre, year, yearFrom, yearTo, director, actor, minRating } =
      req.query as Partial<MovieQuery>;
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

  movieSort(sort: MovieSort | undefined): Record<string, 1 | -1> {
    const key = sort ?? '-createdAt';
    const direction = key.startsWith('-') ? -1 : 1;
    const field = SORT_FIELDS[key.replace(/^-/, '')];
    return { [field]: direction, _id: direction };
  }

  protected override listSort(req: Request): Record<string, 1 | -1> {
    return this.movieSort((req.query as Partial<MovieQuery>).sort);
  }

  override async getById(req: Request, res: Response): Promise<void> {
    try {
      const movie = await this.findDoc(String(req.params.id));
      if (movie == null) return void sendError(res, MOVIE_NOT_FOUND, httpStatus.NOT_FOUND);
      const aspectSummary = await aspectSummaryOf(movie._id);
      res.status(httpStatus.OK).json({ ...movie.toJSON(), aspectSummary });
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  override async post(req: Request, res: Response): Promise<void> {
    try {
      const body = req.body as CreateMovieBody;
      const saved = await new Movie({ ...body, createdBy: req.user!._id }).save();
      res.status(httpStatus.CREATED).location(`${req.baseUrl}/${saved._id}`).json(saved);
    } catch (error) {
      logError(error);
      if (isDuplicate(error))
        return void sendError(res, DUPLICATE_MOVIE_MESSAGE, httpStatus.CONFLICT);
      sendCaughtError(res, error);
    }
  }

  override async update(req: Request, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const movie = await this.findDoc(id);
      if (movie == null) return void sendError(res, MOVIE_NOT_FOUND, httpStatus.NOT_FOUND);
      if (!isOwnerOrAdmin(req.user!, movie.createdBy.toHexString())) {
        return void sendError(
          res,
          'Only the movie’s creator or an admin can change it.',
          httpStatus.FORBIDDEN,
        );
      }
      const changes = req.body as UpdateMovieBody;
      const updated = await Movie.findByIdAndUpdate(
        id,
        { $set: changes },
        { returnDocument: 'after', runValidators: true },
      );
      if (updated == null) return void sendError(res, MOVIE_NOT_FOUND, httpStatus.NOT_FOUND);
      res.status(httpStatus.OK).json(updated);
    } catch (error) {
      logError(error);
      if (isDuplicate(error))
        return void sendError(res, DUPLICATE_MOVIE_MESSAGE, httpStatus.CONFLICT);
      sendCaughtError(res, error);
    }
  }

  override async del(req: Request, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const movie = await this.findDoc(id);
      if (movie == null) return void sendError(res, MOVIE_NOT_FOUND, httpStatus.NOT_FOUND);
      if (!isOwnerOrAdmin(req.user!, movie.createdBy.toHexString())) {
        return void sendError(
          res,
          'Only the movie’s creator or an admin can delete it.',
          httpStatus.FORBIDDEN,
        );
      }
      const deleted = await Movie.findByIdAndDelete(id);
      if (deleted == null) return void sendError(res, MOVIE_NOT_FOUND, httpStatus.NOT_FOUND);
      await getReviewCascade().removeAllByMovie(id);
      res.status(httpStatus.NO_CONTENT).end();
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }
}

const movieController = new MovieController();

export default movieController;
