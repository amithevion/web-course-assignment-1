import mongoose from 'mongoose';
import {
  AnalyzerError,
  AnalyzerName,
  ANALYZERS,
  Aspect,
  ASPECT_LABELS,
  ASPECTS,
  Findings,
  SENTIMENTS,
} from '../contracts/analysis';

interface IAnalysis extends Partial<Findings> {
  status: 'pending' | 'done' | 'failed';
  ratingMismatch?: boolean;
  analyzer?: AnalyzerName;
  model?: string | null;
  promptVersion?: string | null;
  analyzedAt?: Date;
  error?: AnalyzerError['code'];
}

export interface IReview {
  movie: mongoose.Types.ObjectId;
  user: mongoose.Types.ObjectId;
  rating: number;
  text: string;
  /** Missing in a review from before the feature, until the server starts. */
  analysis?: IAnalysis;
  createdAt: Date;
  updatedAt: Date;
}

const embedded = { _id: false };

const aspectSchema = new mongoose.Schema<Findings['aspects'][Aspect]>(
  {
    label: { type: String, enum: ASPECT_LABELS, required: true },
    quote: { type: String, default: null },
  },
  embedded,
);

// Only `status` is always there: the other fields belong to a finished or a failed analysis.
const analysisSchema = new mongoose.Schema<IAnalysis>(
  {
    status: { type: String, enum: ['pending', 'done', 'failed'], required: true },
    aspects: {
      type: new mongoose.Schema(
        Object.fromEntries(ASPECTS.map((aspect) => [aspect, aspectSchema])),
        embedded,
      ),
    },
    spoiler: {
      type: new mongoose.Schema({ hasSpoiler: Boolean, reason: String }, embedded),
    },
    sentiment: { type: String, enum: SENTIMENTS },
    ratingMismatch: Boolean,
    analyzer: { type: String, enum: ANALYZERS },
    model: String,
    promptVersion: String,
    analyzedAt: Date,
    error: { type: String, enum: ['unavailable', 'invalid_output'] },
  },
  embedded,
);

const reviewSchema = new mongoose.Schema<IReview>(
  {
    movie: { type: mongoose.Schema.Types.ObjectId, ref: 'Movie', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: { validator: Number.isInteger, message: 'rating must be a whole number' },
    },
    text: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
    analysis: analysisSchema,
  },
  { timestamps: true },
);

reviewSchema.index({ movie: 1, user: 1 }, { unique: true });
reviewSchema.index({ movie: 1, createdAt: -1 });
reviewSchema.index({ user: 1, createdAt: -1 });
// For the worker, which takes the oldest pending review.
reviewSchema.index({ 'analysis.status': 1, createdAt: 1, _id: 1 });

const Review = mongoose.model<IReview>('Review', reviewSchema);

export default Review;
