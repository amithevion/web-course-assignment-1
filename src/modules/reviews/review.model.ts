import mongoose, { Schema } from 'mongoose';
import type { Model, Types } from 'mongoose';

export interface ReviewAttrs {
  movie: Types.ObjectId;
  user: Types.ObjectId;
  /** whole number 1 to 5 */
  rating: number;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

export const reviewSchema = new Schema<ReviewAttrs>(
  {
    movie: { type: Schema.Types.ObjectId, ref: 'Movie', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: { validator: Number.isInteger, message: 'rating must be a whole number' },
    },
    text: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
  },
  { timestamps: true },
);

// One review per user per movie (INV-4); also serves cascades by movie.
reviewSchema.index({ movie: 1, user: 1 }, { unique: true });
// Newest-first list under a movie.
reviewSchema.index({ movie: 1, createdAt: -1 });
// "My reviews" newest first; its prefix also serves the cascade by user.
reviewSchema.index({ user: 1, createdAt: -1 });

export const ReviewModel: Model<ReviewAttrs> =
  (mongoose.models.Review as Model<ReviewAttrs> | undefined) ??
  mongoose.model<ReviewAttrs>('Review', reviewSchema);
