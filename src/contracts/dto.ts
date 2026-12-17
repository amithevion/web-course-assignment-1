// Shared types between the two halves. Pair contract section 3.2.
// A change here needs both partners' OK.

export type Role = 'user' | 'admin';

export const GENRES = [
  'Action',
  'Adventure',
  'Animation',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Family',
  'Fantasy',
  'History',
  'Horror',
  'Music',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Thriller',
  'War',
  'Western',
] as const;
export type Genre = (typeof GENRES)[number];

export interface PublicUser {
  id: string;
  name: string;
}

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

/** What refresh returns; login returns it with the user (lecture 02 A). */
export interface TokenPair {
  /** Short-lived; sent as `Authorization: JWT <token>` or `Bearer <token>`. */
  accessToken: string;
  /** Single use: posting it to `POST /auth/refresh` returns a new pair. */
  refreshToken: string;
  /** How long the access token lasts, e.g. `15m`. */
  expiresIn: string;
}

/** Returned by login. Register returns the `UserDto` alone, with no tokens. */
export interface AuthResult extends TokenPair {
  user: UserDto;
}

/** `average` is rounded to one decimal and is null when `count` is 0. */
export interface RatingSummary {
  average: number | null;
  count: number;
}

export interface MovieDto {
  id: string;
  title: string;
  releaseYear: number;
  genres: Genre[];
  director: string;
  actors: string[];
  description: string;
  rating: RatingSummary;
  /** null when the creator account was deleted */
  createdBy: PublicUser | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewDto {
  id: string;
  movieId: string;
  user: PublicUser;
  rating: number;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export interface Page<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export type ErrorCode =
  'VALIDATION_ERROR' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'INTERNAL_ERROR';

export interface ErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: { path: string; message: string }[];
  };
}
