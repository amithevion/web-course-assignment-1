import type { Request, Response } from 'express';
import type { HydratedDocument } from 'mongoose';
import { ConflictError, NotFoundError } from '../common/errors';
import {
  ALREADY_REVIEWED_MESSAGE,
  DELETED_USER_NAME,
  MOVIE_NOT_FOUND,
  REVIEW_NOT_FOUND,
} from '../common/messages';
import { toPage } from '../common/paging';
import type { Paging } from '../common/paging';
import type { Page, ReviewDto } from '../contracts/dto';
import { getMovieRatings } from '../contracts/registry';
import { assertOwnerOrAdmin } from '../middleware/auth_middleware';
import type { AuthUser } from '../middleware/auth_middleware';
import { ReviewModel } from '../models/review_model';
import type { ReviewAttrs } from '../models/review_model';
import type { CreateReviewBody, UpdateReviewBody } from '../schemas/review_schemas';
import { userNamesByIds } from '../services/user_service';
import { BaseController } from './base_controller';

/** A `Request` that went through `validate` (and `authenticate`, for `Protected`). */
type Validated<P, Q, B> = Request & { validated: { params: P; query: Q; body: B } };
type Protected = { user: AuthUser };

/** A stored review as the rules below work with it: ids are strings. */
export interface ReviewRecord {
  id: string;
  movieId: string;
  userId: string;
  rating: number;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

const isHexId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

function toRecord(doc: HydratedDocument<ReviewAttrs>): ReviewRecord {
  return {
    id: doc._id.toHexString(),
    movieId: doc.movie.toHexString(),
    userId: doc.user.toHexString(),
    rating: doc.rating,
    text: doc.text,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/** Maps a stored review and its author's name to the public shape; copies fields one by one. */
export function toReviewDto(review: ReviewRecord, userName: string): ReviewDto {
  return {
    id: review.id,
    movieId: review.movieId,
    user: { id: review.userId, name: userName },
    rating: review.rating,
    text: review.text,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  };
}

/**
 * Reviews. It extends `BaseController` for the review model and overrides what differs: a
 * create names the movie and checks it exists, an update or delete is for the author or an admin,
 * and every write moves the movie's rating totals by one delta (AD-6). Each handler is a thin
 * wrapper over a method that takes plain arguments, so the rules can be tested without HTTP.
 */
export class ReviewsController extends BaseController<ReviewAttrs> {
  constructor() {
    super(ReviewModel, REVIEW_NOT_FOUND);
  }

  // Handlers (bind them when passing them to a route) ---------------------------------------

  override async create(
    req: Validated<{ movieId: string }, undefined, CreateReviewBody> & Protected,
    res: Response,
  ): Promise<void> {
    const { movieId } = req.validated.params;
    res.status(201).json(await this.createReview(req.user, movieId, req.validated.body));
  }

  async list(
    req: Validated<{ movieId: string }, { page: number; limit: number }, undefined>,
    res: Response,
  ): Promise<void> {
    const { movieId } = req.validated.params;
    const { page, limit } = req.validated.query;
    res
      .status(200)
      .json(await this.listByMovie(movieId, { page, limit, skip: (page - 1) * limit }));
  }

  async listMine(
    req: Validated<undefined, { page: number; limit: number }, undefined> & Protected,
    res: Response,
  ): Promise<void> {
    const { page, limit } = req.validated.query;
    res
      .status(200)
      .json(await this.listByUser(req.user.id, { page, limit, skip: (page - 1) * limit }));
  }

  override async getById(
    req: Validated<{ id: string }, undefined, undefined>,
    res: Response,
  ): Promise<void> {
    res.status(200).json(await this.getReview(req.validated.params.id));
  }

  override async update(
    req: Validated<{ id: string }, undefined, UpdateReviewBody> & Protected,
    res: Response,
  ): Promise<void> {
    res
      .status(200)
      .json(await this.updateReview(req.user, req.validated.params.id, req.validated.body));
  }

  override async del(
    req: Validated<{ id: string }, undefined, undefined> & Protected,
    res: Response,
  ): Promise<void> {
    await this.removeReview(req.user, req.validated.params.id);
    res.status(204).end();
  }

  // Rules ------------------------------------------------------------------------------------

  async createReview(
    actor: AuthUser,
    movieId: string,
    input: CreateReviewBody,
  ): Promise<ReviewDto> {
    const ratings = getMovieRatings();
    if (!(await ratings.exists(movieId))) throw new NotFoundError(MOVIE_NOT_FOUND);
    let review: ReviewRecord;
    try {
      const doc = await ReviewModel.create({
        movie: movieId,
        user: actor.id,
        rating: input.rating,
        text: input.text,
      });
      review = toRecord(doc);
    } catch (error) {
      if ((error as { code?: unknown }).code === 11000) {
        throw new ConflictError(ALREADY_REVIEWED_MESSAGE);
      }
      throw error;
    }
    await getMovieRatings().applyRatingDelta(movieId, 1, input.rating);
    return this.presentOne(review);
  }

  /** A movie's reviews, newest first. */
  async listByMovie(movieId: string, { page, limit, skip }: Paging): Promise<Page<ReviewDto>> {
    if (!(await getMovieRatings().exists(movieId))) throw new NotFoundError(MOVIE_NOT_FOUND);
    return this.pageOfRecords({ movie: movieId }, { page, limit, skip });
  }

  /** The caller's own reviews across movies, newest first (E03-REQ-16). */
  async listByUser(userId: string, { page, limit, skip }: Paging): Promise<Page<ReviewDto>> {
    if (!isHexId(userId)) return toPage([], 0, page, limit);
    return this.pageOfRecords({ user: userId }, { page, limit, skip });
  }

  async getReview(id: string): Promise<ReviewDto> {
    return this.presentOne(await this.requireReview(id));
  }

  async updateReview(actor: AuthUser, id: string, input: UpdateReviewBody): Promise<ReviewDto> {
    const review = await this.requireReview(id);
    assertOwnerOrAdmin(actor, review.userId, "Only the review's author or an admin can change it.");
    const changes: { rating?: number; text?: string } = {};
    if (input.rating !== undefined) changes.rating = input.rating;
    if (input.text !== undefined) changes.text = input.text;
    // returnDocument 'before' returns the document as it was, so a rating delta is exact even under races.
    const replaced = await ReviewModel.findByIdAndUpdate(
      id,
      { $set: changes },
      { returnDocument: 'before', runValidators: true },
    );
    if (!replaced) throw new NotFoundError(REVIEW_NOT_FOUND);
    const previous = toRecord(replaced);
    // A DELETE may remove the review between the write and this re-read; that is not a miss.
    const reread = await ReviewModel.findById(id);
    const current = reread ? toRecord(reread) : null;
    // The write matched a review, so its delta is always applied (INV-5): a racing DELETE
    // subtracts the rating this write stored, and would leave the sum short without it.
    // The delta comes from the replaced document and the input, not from `current`, which
    // another request may already have changed again.
    const difference = (input.rating ?? previous.rating) - previous.rating;
    if (difference !== 0) await getMovieRatings().applyRatingDelta(previous.movieId, 0, difference);
    // Only now decide: a review deleted right after our write is gone, so the answer is 404.
    if (!current) throw new NotFoundError(REVIEW_NOT_FOUND);
    return this.presentOne(current);
  }

  async removeReview(actor: AuthUser, id: string): Promise<void> {
    const review = await this.requireReview(id);
    assertOwnerOrAdmin(actor, review.userId, "Only the review's author or an admin can delete it.");
    const doc = await ReviewModel.findByIdAndDelete(id);
    if (!doc) throw new NotFoundError(REVIEW_NOT_FOUND);
    const removed = toRecord(doc);
    await getMovieRatings().applyRatingDelta(removed.movieId, -1, -removed.rating);
  }

  // Helpers ----------------------------------------------------------------------------------

  private async requireReview(id: string): Promise<ReviewRecord> {
    const doc = await this.findDoc(id);
    if (!doc) throw new NotFoundError(REVIEW_NOT_FOUND);
    return toRecord(doc);
  }

  private async pageOfRecords(
    filter: { movie: string } | { user: string },
    { page, limit, skip }: Paging,
  ): Promise<Page<ReviewDto>> {
    const [docs, total] = await Promise.all([
      ReviewModel.find(filter).sort(this.listSort()).skip(skip).limit(limit),
      ReviewModel.countDocuments(filter),
    ]);
    return toPage(await this.present(docs.map(toRecord)), total, page, limit);
  }

  /** Maps records to DTOs, asking for all the distinct authors' names in one call. */
  private async present(records: ReviewRecord[]): Promise<ReviewDto[]> {
    if (records.length === 0) return [];
    const names = await userNamesByIds([...new Set(records.map((record) => record.userId))]);
    return records.map((record) =>
      toReviewDto(record, names.get(record.userId) ?? DELETED_USER_NAME),
    );
  }

  private async presentOne(record: ReviewRecord): Promise<ReviewDto> {
    return (await this.present([record]))[0]!;
  }
}

export const reviewsController = new ReviewsController();
