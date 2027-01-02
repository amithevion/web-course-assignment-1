import { Request, Response } from 'express';
import httpStatus from 'http-status';
import { HydratedDocument, QueryFilter } from 'mongoose';
import { isOwnerOrAdmin } from '../common/auth_middleware';
import { AuthUser } from '../common/auth_middleware';
import {
  ANALYSIS_DONE_MESSAGE,
  ALREADY_REVIEWED_MESSAGE,
  MOVIE_NOT_FOUND,
  REVIEW_NOT_FOUND,
} from '../common/messages';
import { logError } from '../common/log_error';
import { sendCaughtError, sendError } from '../common/send_error';
import { getMovieRatings } from '../contracts/registry';
import Review from '../models/review_model';
import { IReview } from '../models/review_model';
import { CreateReviewBody, UpdateReviewBody } from '../schemas/review_schemas';
import { wake } from '../services/analysis_queue';
import { editedReview, requestAnalysis } from '../services/analysis_service';
import { BaseController } from './base_controller';

export interface ReviewRecord {
  id: string;
  movieId: string;
  userId: string;
  rating: number;
  text: string;
}

export interface Failure {
  error: string;
  status: typeof httpStatus.FORBIDDEN | typeof httpStatus.NOT_FOUND | typeof httpStatus.CONFLICT;
}

export type Outcome<T> = { value: T } | Failure;

const fail = (error: string, status: Failure['status']): Failure => ({ error, status });

const isHexId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

function toRecord(doc: HydratedDocument<IReview>): ReviewRecord {
  return {
    id: doc._id.toHexString(),
    movieId: doc.movie.toHexString(),
    userId: doc.user.toHexString(),
    rating: doc.rating,
    text: doc.text,
  };
}

export interface ReviewQuery {
  movie?: string;
  user?: string;
}

export class ReviewController extends BaseController<IReview> {
  notFoundMessage = REVIEW_NOT_FOUND;

  constructor() {
    super(Review);
  }

  protected override listFilter(req: Request): QueryFilter<IReview> {
    const { movie, user } = req.query as ReviewQuery;
    return { ...(movie ? { movie } : {}), ...(user ? { user } : {}) };
  }

  override async post(req: Request, res: Response): Promise<void> {
    try {
      const result = await this.createReview(req.user!, req.body as CreateReviewBody);
      if ('error' in result) return void sendError(res, result.error, result.status);
      res
        .status(httpStatus.CREATED)
        .location(`${req.baseUrl}/${result.value._id}`)
        .json(result.value);
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  override async getAll(req: Request, res: Response): Promise<void> {
    const { movie } = req.query as ReviewQuery;
    try {
      if (movie && !(await getMovieRatings().exists(movie))) {
        return void sendError(res, MOVIE_NOT_FOUND, httpStatus.NOT_FOUND);
      }
    } catch (error) {
      logError(error);
      return void sendCaughtError(res, error);
    }
    return super.getAll(req, res);
  }

  override async update(req: Request, res: Response): Promise<void> {
    try {
      const result = await this.updateReview(
        req.user!,
        String(req.params.id),
        req.body as UpdateReviewBody,
      );
      if ('error' in result) return void sendError(res, result.error, result.status);
      res.status(httpStatus.OK).json(result.value);
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  override async del(req: Request, res: Response): Promise<void> {
    try {
      const result = await this.removeReview(req.user!, String(req.params.id));
      if ('error' in result) return void sendError(res, result.error, result.status);
      res.status(httpStatus.NO_CONTENT).end();
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  async postAnalysis(req: Request, res: Response): Promise<void> {
    try {
      const result = await this.analyzeAgain(req.user!, String(req.params.id));
      if ('error' in result) return void sendError(res, result.error, result.status);
      res.status(httpStatus.ACCEPTED).json(result.value);
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  async createReview(
    actor: AuthUser,
    input: CreateReviewBody,
  ): Promise<Outcome<HydratedDocument<IReview>>> {
    const ratings = getMovieRatings();
    if (!(await ratings.exists(input.movie))) return fail(MOVIE_NOT_FOUND, httpStatus.NOT_FOUND);
    let saved: HydratedDocument<IReview>;
    try {
      saved = await new Review({
        movie: input.movie,
        user: actor._id,
        rating: input.rating,
        text: input.text,
        analysis: { status: 'pending' },
      }).save();
    } catch (error) {
      if ((error as { code?: unknown }).code === 11000)
        return fail(ALREADY_REVIEWED_MESSAGE, httpStatus.CONFLICT);
      throw error;
    }
    wake();
    await getMovieRatings().applyRatingDelta(input.movie, 1, input.rating);
    return { value: saved };
  }

  async updateReview(
    actor: AuthUser,
    id: string,
    input: UpdateReviewBody,
  ): Promise<Outcome<HydratedDocument<IReview>>> {
    const review = await this.findRecord(id);
    if (!review) return fail(REVIEW_NOT_FOUND, httpStatus.NOT_FOUND);
    // An admin can delete a member's review, but not rewrite it.
    if (actor._id !== review.userId) {
      return fail("Only the review's author can change it.", httpStatus.FORBIDDEN);
    }
    // 'before' returns the old document, so the rating delta is exact even under races.
    const replaced = await Review.findByIdAndUpdate(id, editedReview(input), {
      returnDocument: 'before',
      updatePipeline: true,
      timestamps: false,
    });
    if (!replaced) return fail(REVIEW_NOT_FOUND, httpStatus.NOT_FOUND);
    wake();
    const previous = toRecord(replaced);
    const current = await Review.findById(id);
    // Applied even if the review was just deleted: that DELETE subtracts the new rating.
    const difference = (input.rating ?? previous.rating) - previous.rating;
    if (difference !== 0) await getMovieRatings().applyRatingDelta(previous.movieId, 0, difference);
    if (!current) return fail(REVIEW_NOT_FOUND, httpStatus.NOT_FOUND);
    return { value: current };
  }

  async analyzeAgain(actor: AuthUser, id: string): Promise<Outcome<HydratedDocument<IReview>>> {
    const review = await this.findRecord(id);
    if (!review) return fail(REVIEW_NOT_FOUND, httpStatus.NOT_FOUND);
    if (!isOwnerOrAdmin(actor, review.userId)) {
      return fail(
        "Only the review's author or an admin can run its analysis again.",
        httpStatus.FORBIDDEN,
      );
    }
    const pending = await requestAnalysis(id);
    if (!pending) {
      return (await this.findRecord(id))
        ? fail(ANALYSIS_DONE_MESSAGE, httpStatus.CONFLICT)
        : fail(REVIEW_NOT_FOUND, httpStatus.NOT_FOUND);
    }
    wake();
    return { value: pending };
  }

  async removeReview(actor: AuthUser, id: string): Promise<Outcome<null>> {
    const review = await this.findRecord(id);
    if (!review) return fail(REVIEW_NOT_FOUND, httpStatus.NOT_FOUND);
    if (!isOwnerOrAdmin(actor, review.userId)) {
      return fail("Only the review's author or an admin can delete it.", httpStatus.FORBIDDEN);
    }
    const doc = await Review.findByIdAndDelete(id);
    if (!doc) return fail(REVIEW_NOT_FOUND, httpStatus.NOT_FOUND);
    const removed = toRecord(doc);
    await getMovieRatings().applyRatingDelta(removed.movieId, -1, -removed.rating);
    return { value: null };
  }

  private async findRecord(id: string): Promise<ReviewRecord | null> {
    if (!isHexId(id)) return null;
    const doc = await this.findDoc(id);
    return doc ? toRecord(doc) : null;
  }
}

const reviewController = new ReviewController();

export default reviewController;
