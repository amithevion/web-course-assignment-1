import mongoose from 'mongoose';
import { ConflictError } from '../../common/errors/index.js';
import { ALREADY_REVIEWED_MESSAGE } from './review.messages.js';
import { ReviewModel } from './review.model.js';

/** A stored review as the service layer sees it. The author is an id; the service names them. */
export interface ReviewRecord {
  id: string;
  movieId: string;
  userId: string;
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
  /** Newest first. `total` counts all of the user's reviews. */
  listByUser(
    userId: string,
    paging: { skip: number; limit: number },
  ): Promise<{ items: ReviewRecord[]; total: number }>;
  /** Deletes every review of the movie and returns how many were deleted. */
  removeAllByMovie(movieId: string): Promise<number>;
  /** Deletes one review of the user and returns it, or null when the user has none left. */
  removeOneByUser(userId: string): Promise<ReviewRecord | null>;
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

function toRecord(doc: StoredReview): ReviewRecord {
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
        return toRecord(doc as unknown as StoredReview);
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
      return { items: (docs as unknown as StoredReview[]).map(toRecord), total };
    },

    async listByUser(userId, { skip, limit }) {
      if (!isHexId(userId)) return { items: [], total: 0 };
      const filter = { user: userId };
      const [docs, total] = await Promise.all([
        ReviewModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
        ReviewModel.countDocuments(filter),
      ]);
      return { items: (docs as unknown as StoredReview[]).map(toRecord), total };
    },

    async removeAllByMovie(movieId) {
      if (!isHexId(movieId)) return 0;
      const { deletedCount } = await ReviewModel.deleteMany({ movie: movieId });
      return deletedCount;
    },

    async removeOneByUser(userId) {
      if (!isHexId(userId)) return null;
      const doc = await ReviewModel.findOneAndDelete({ user: userId }).lean();
      return doc ? toRecord(doc as unknown as StoredReview) : null;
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
      return {
        previous: toRecord(previous as unknown as StoredReview),
        current: current ? toRecord(current as unknown as StoredReview) : null,
      };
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
