export interface MovieRatings {
  exists(movieId: string): Promise<boolean>;
  applyRatingDelta(movieId: string, countDelta: number, sumDelta: number): Promise<void>;
  setRatingTotals(movieId: string, count: number, sum: number): Promise<void>;
}

export interface ReviewCascade {
  removeAllByMovie(movieId: string): Promise<number>;
  removeAllByUser(userId: string): Promise<number>;
}
