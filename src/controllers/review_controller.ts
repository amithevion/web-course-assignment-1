import type { Request, Response } from 'express';
import type { HydratedDocument, QueryFilter } from 'mongoose';
import { isOwnerOrAdmin } from '../common/auth_middleware';
import type { AuthUser } from '../common/auth_middleware';
import { ALREADY_REVIEWED_MESSAGE, MOVIE_NOT_FOUND, REVIEW_NOT_FOUND } from '../common/messages';
import { errorMessage, sendError } from '../common/send_error';
import { getMovieRatings } from '../contracts/registry';
import Review from '../models/review_model';
import type { IReview } from '../models/review_model';
import type { CreateReviewBody, UpdateReviewBody } from '../schemas/review_schemas';
import { BaseController } from './base_controller';

/** A stored review as the rules below work with it: ids are strings. */
export interface ReviewRecord {
  id: string;
  movieId: string;
  userId: string;
  rating: number;
  text: string;
}

/** What a rule answers when it refuses: the text and the status the handler sends with `sendError`. */
export interface Failure {
  error: string;
  status: 400 | 403 | 404;
}

/** A rule returns the review document (or nothing for a delete), or says why it refused. */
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

/** The query parameters of `GET /reviews` after `validate` (both are 24-hex ids when present). */
export interface ReviewQuery {
  movie?: string;
  user?: string;
}

/**
 * Reviews. It extends `BaseController` for the review model and overrides what differs: a
 * create names the movie, takes the author from the token and checks the movie exists, the list
 * can be filtered with `?movie=` and `?user=`, an update or delete is for the author or an
 * admin, and every write moves the movie's rating totals by one delta (AD-6). Each handler is a
 * thin wrapper over a rule that takes plain arguments and answers a document or a `Failure`, so
 * the rules can be tested without HTTP; the handler sends the document or `sendError`.
 */
export class ReviewController extends BaseController<IReview> {
  notFoundMessage = REVIEW_NOT_FOUND;

  constructor() {
    super(Review);
  }

  protected override listFilter(req: Request): QueryFilter<IReview> {
    const { movie, user } = req.query as ReviewQuery;
    return { ...(movie ? { movie } : {}), ...(user ? { user } : {}) };
  }

  // Handlers (bind them when passing them to a route) ---------------------------------------

  override async post(req: Request, res: Response): Promise<void> {
    console.log(req.body);
    try {
      const result = await this.createReview(req.user!, req.body as CreateReviewBody);
      if ('error' in result) return void sendError(res, result.error, result.status);
      res.status(201).json(result.value);
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }

  /** `?movie=` of a movie that does not exist is a 404; otherwise the base list with `listFilter`. */
  override async getAll(req: Request, res: Response): Promise<void> {
    const { movie } = req.query as ReviewQuery;
    try {
      if (movie && !(await getMovieRatings().exists(movie))) {
        return void sendError(res, MOVIE_NOT_FOUND, 404);
      }
    } catch (error) {
      console.log(error);
      return void sendError(res, errorMessage(error));
    }
    return super.getAll(req, res);
  }

  override async update(req: Request, res: Response): Promise<void> {
    console.log('update');
    try {
      const result = await this.updateReview(
        req.user!,
        String(req.params.id),
        req.body as UpdateReviewBody,
      );
      if ('error' in result) return void sendError(res, result.error, result.status);
      res.status(200).json(result.value);
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }

  override async del(req: Request, res: Response): Promise<void> {
    console.log('del');
    try {
      const result = await this.removeReview(req.user!, String(req.params.id));
      if ('error' in result) return void sendError(res, result.error, result.status);
      res.status(204).end();
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }

  // Rules ------------------------------------------------------------------------------------

  async createReview(
    actor: AuthUser,
    input: CreateReviewBody,
  ): Promise<Outcome<HydratedDocument<IReview>>> {
    const ratings = getMovieRatings();
    if (!(await ratings.exists(input.movie))) return fail(MOVIE_NOT_FOUND, 404);
    let saved: HydratedDocument<IReview>;
    try {
      saved = await new Review({
        movie: input.movie,
        user: actor._id,
        rating: input.rating,
        text: input.text,
      }).save();
    } catch (error) {
      if ((error as { code?: unknown }).code === 11000) return fail(ALREADY_REVIEWED_MESSAGE, 400);
      throw error;
    }
    await getMovieRatings().applyRatingDelta(input.movie, 1, input.rating);
    return { value: saved };
  }

  async updateReview(
    actor: AuthUser,
    id: string,
    input: UpdateReviewBody,
  ): Promise<Outcome<HydratedDocument<IReview>>> {
    const review = await this.findRecord(id);
    if (!review) return fail(REVIEW_NOT_FOUND, 404);
    if (!isOwnerOrAdmin(actor, review.userId)) {
      return fail("Only the review's author or an admin can change it.", 403);
    }
    const changes: { rating?: number; text?: string } = {};
    if (input.rating !== undefined) changes.rating = input.rating;
    if (input.text !== undefined) changes.text = input.text;
    // returnDocument 'before' returns the document as it was, so a rating delta is exact even under races.
    const replaced = await Review.findByIdAndUpdate(
      id,
      { $set: changes },
      { returnDocument: 'before', runValidators: true },
    );
    if (!replaced) return fail(REVIEW_NOT_FOUND, 404);
    const previous = toRecord(replaced);
    // A DELETE may remove the review between the write and this re-read; that is not a miss.
    const current = await Review.findById(id);
    // The write matched a review, so its delta is always applied (INV-5): a racing DELETE
    // subtracts the rating this write stored, and would leave the sum short without it.
    // The delta comes from the replaced document and the input, not from `current`, which
    // another request may already have changed again.
    const difference = (input.rating ?? previous.rating) - previous.rating;
    if (difference !== 0) await getMovieRatings().applyRatingDelta(previous.movieId, 0, difference);
    // Only now decide: a review deleted right after our write is gone, so the answer is 404.
    if (!current) return fail(REVIEW_NOT_FOUND, 404);
    return { value: current };
  }

  async removeReview(actor: AuthUser, id: string): Promise<Outcome<null>> {
    const review = await this.findRecord(id);
    if (!review) return fail(REVIEW_NOT_FOUND, 404);
    if (!isOwnerOrAdmin(actor, review.userId)) {
      return fail("Only the review's author or an admin can delete it.", 403);
    }
    const doc = await Review.findByIdAndDelete(id);
    if (!doc) return fail(REVIEW_NOT_FOUND, 404);
    const removed = toRecord(doc);
    await getMovieRatings().applyRatingDelta(removed.movieId, -1, -removed.rating);
    return { value: null };
  }

  // Helpers ----------------------------------------------------------------------------------

  private async findRecord(id: string): Promise<ReviewRecord | null> {
    if (!isHexId(id)) return null;
    const doc = await this.findDoc(id);
    return doc ? toRecord(doc) : null;
  }
}

const reviewController = new ReviewController();

export default reviewController;
