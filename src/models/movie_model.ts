// The one Mongoose schema for Movie, compiled and registered once (pair contract section 3.6).
// This file compiles the model on import, so nothing can add methods, statics or virtuals to
// the schema afterwards: Mongoose reads the schema when the model is compiled. The schema is not
// exported; code that needs it reads `Movie.schema`.
// Half B imports `Movie` and keeps movie behaviour in its controller. A change to the schema
// itself (fields, indexes, virtuals, statics) is made here, in a PR both partners approve.
import mongoose from 'mongoose';
import { GENRES } from '../contracts/dto';
import type { Genre } from '../contracts/dto';

export interface IMovie {
  title: string;
  releaseYear: number;
  genres: Genre[];
  director: string;
  actors: string[];
  description: string;
  createdBy: mongoose.Types.ObjectId;
  ratingCount: number;
  ratingSum: number;
  /** null when ratingCount is 0 */
  averageRating: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export const MAX_RELEASE_YEAR_AHEAD = 5;

const movieSchema = new mongoose.Schema<IMovie>(
  {
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
    releaseYear: {
      type: Number,
      required: true,
      min: 1888,
      max: [new Date().getFullYear() + MAX_RELEASE_YEAR_AHEAD, 'releaseYear is too far ahead'],
      validate: { validator: Number.isInteger, message: 'releaseYear must be a whole number' },
    },
    genres: {
      type: [{ type: String, enum: GENRES }],
      validate: {
        validator: (value: string[]) => value.length >= 1 && value.length <= 5,
        message: 'genres must hold 1 to 5 values',
      },
    },
    director: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
    actors: {
      type: [{ type: String, trim: true, minlength: 1, maxlength: 100 }],
      default: [],
      validate: {
        validator: (value: string[]) => value.length <= 50,
        message: 'actors must hold at most 50 names',
      },
    },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    ratingCount: { type: Number, default: 0, min: 0 },
    ratingSum: { type: Number, default: 0, min: 0 },
    averageRating: { type: Number, default: null },
  },
  { timestamps: true },
);

// Case-insensitive duplicate movie: the unique index makes the save fail with a duplicate-key error, which the error helper answers as a 400.
movieSchema.index(
  { title: 1, releaseYear: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
);
movieSchema.index({ genres: 1 });
movieSchema.index({ releaseYear: 1 });
movieSchema.index({ averageRating: -1 });
movieSchema.index({ createdAt: -1 });

const Movie = mongoose.model<IMovie>('Movie', movieSchema);

export default Movie;
