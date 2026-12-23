import mongoose from 'mongoose';
import { GENRES } from '../contracts/dto';
import { Genre } from '../contracts/dto';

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
        validator: (value: string[]) =>
          value.length >= 1 && value.length <= 5 && new Set(value).size === value.length,
        message: 'genres must hold 1 to 5 different values',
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
