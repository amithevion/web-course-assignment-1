import mongoose from 'mongoose';
import { ConflictError } from '../../common/errors/index.js';
import { UserModel } from '../users/user.model.js';
import { ReviewModel } from './review.model.js';

export const ALREADY_REVIEWED_MESSAGE = 'You have already reviewed this movie.';
export const DELETED_USER_NAME = 'Deleted user';

/** A stored review as the service layer sees it, with the author's name resolved. */
export interface ReviewRecord {
  id: string;
  movieId: string;
  userId: string;
  userName: string;
  rating: number;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewReview {
  movieId: string;
  userId: string;
  rating: number;
  text: string;
}

export interface ReviewPatch {
  rating?: number;
  text?: string;
}

export interface ReviewRepository {
  /** Inserts a review; throws ConflictError when the user already reviewed the movie. */
  create(input: NewReview): Promise<ReviewRecord>;
  findById(id: string): Promise<ReviewRecord | null>;
  /** Newest first. `total` counts all reviews of the movie. */
  listByMovie(
    movieId: string,
    paging: { skip: number; limit: number },
  ): Promise<{ items: ReviewRecord[]; total: number }>;
  /**
   * Applies the patch in one step. Null when no review matched. Otherwise `previous` is the
   * stored review the patch replaced, and `current` is the re-read result, which is null when
   * a racing delete removed the review after the write. The caller must apply its rating
   * delta from `previous` whenever this returns a result, whatever `current` is (INV-5).
   */
  update(
    id: string,
    patch: ReviewPatch,
  ): Promise<{ previous: ReviewRecord; current: ReviewRecord | null } | null>;
  /** Deletes and returns the removed review, or null when it was already gone. */
  remove(id: string): Promise<ReviewRecord | null>;
  /** Count and rating sum computed from the movie's reviews. */
  totalsByMovie(movieId: string): Promise<{ count: number; sum: number }>;
}

interface StoredReview {
  _id: { toHexString(): string };
  movie: { toHexString(): string };
  user: { toHexString(): string };
  rating: number;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

const isHexId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

async function toRecords(docs: StoredReview[]): Promise<ReviewRecord[]> {
  const userIds = [...new Set(docs.map((doc) => doc.user.toHexString()))];
  const users = userIds.length
    ? await UserModel.find({ _id: { $in: userIds } })
        .select('name')
        .lean()
    : [];
  const names = new Map(users.map((user) => [String(user._id), user.name]));
  return docs.map((doc) => ({
    id: doc._id.toHexString(),
    movieId: doc.movie.toHexString(),
    userId: doc.user.toHexString(),
    userName: names.get(doc.user.toHexString()) ?? DELETED_USER_NAME,
    rating: doc.rating,
    text: doc.text,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }));
}

async function toRecord(doc: StoredReview): Promise<ReviewRecord> {
  const [record] = await toRecords([doc]);
  return record!;
}

export function createReviewRepository(): ReviewRepository {
  return {
    async create(input) {
      try {
        const doc = await ReviewModel.create({
          movie: input.movieId,
          user: input.userId,
          rating: input.rating,
          text: input.text,
        });
        return await toRecord(doc as unknown as StoredReview);
      } catch (error) {
        if ((error as { code?: unknown }).code === 11000) {
          throw new ConflictError(ALREADY_REVIEWED_MESSAGE);
        }
        throw error;
      }
    },

    async findById(id) {
      if (!isHexId(id)) return null;
      const doc = await ReviewModel.findById(id).lean();
      return doc ? toRecord(doc as unknown as StoredReview) : null;
    },

    async listByMovie(movieId, { skip, limit }) {
      const filter = { movie: movieId };
      const [docs, total] = await Promise.all([
        ReviewModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
        ReviewModel.countDocuments(filter),
      ]);
      return { items: await toRecords(docs as unknown as StoredReview[]), total };
    },

    async update(id, patch) {
      if (!isHexId(id)) return null;
      const changes: ReviewPatch = {};
      if (patch.rating !== undefined) changes.rating = patch.rating;
      if (patch.text !== undefined) changes.text = patch.text;
      // returnDocument 'before' returns the document as it was, so a rating delta is exact even under races.
      const previous = await ReviewModel.findByIdAndUpdate(
        id,
        { $set: changes },
        { returnDocument: 'before', runValidators: true },
      ).lean();
      if (!previous) return null;
      // A DELETE may remove the review between the write and this re-read; that is not a miss.
      const current = await ReviewModel.findById(id).lean();
      const [previousRecord, currentRecord] = await toRecords(
        [previous, current].filter(Boolean) as unknown as StoredReview[],
      );
      return { previous: previousRecord!, current: current ? currentRecord! : null };
    },

    async remove(id) {
      if (!isHexId(id)) return null;
      const doc = await ReviewModel.findByIdAndDelete(id).lean();
      return doc ? toRecord(doc as unknown as StoredReview) : null;
    },

    async totalsByMovie(movieId) {
      const [row] = await ReviewModel.aggregate<{ count: number; sum: number }>([
        { $match: { movie: new mongoose.Types.ObjectId(movieId) } },
        { $group: { _id: null, count: { $sum: 1 }, sum: { $sum: '$rating' } } },
      ]);
      return { count: row?.count ?? 0, sum: row?.sum ?? 0 };
    },
  };
}

/** The shared repository used by the app. */
export const reviewRepository: ReviewRepository = createReviewRepository();
