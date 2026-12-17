// Ports between the halves. Pair contract section 3.5.
// A change here needs both partners' OK.

/** Half B implements (movies module), Half A calls (reviews service). */
export interface MovieRatings {
  /** Resolves true when the movie exists. */
  exists(movieId: string): Promise<boolean>;
  /** Atomically adds countDelta to ratingCount and sumDelta to ratingSum, and recomputes averageRating. */
  applyRatingDelta(movieId: string, countDelta: number, sumDelta: number): Promise<void>;
  /** Overwrites the stored totals (used by recalculation). */
  setRatingTotals(movieId: string, count: number, sum: number): Promise<void>;
}

/** Half A implements (reviews service), Half B calls (movie delete and admin user delete). */
export interface ReviewCascade {
  /** Deletes every review of the movie. Returns how many. */
  removeAllByMovie(movieId: string): Promise<number>;
  /** Deletes every review by the user and updates each affected movie's summary. Returns how many. */
  removeAllByUser(userId: string): Promise<number>;
}
