import type { MovieRatings } from '../../contracts/ports';
import { defaultMovieRatings, setMovieRatings } from '../../contracts/registry';

/** A recording `MovieRatings` for tests that need no movie in the database. */
export function fakeRatings(existing: string[]) {
  const calls: { delta: [string, number, number][]; set: [string, number, number][] } = {
    delta: [],
    set: [],
  };
  const ratings: MovieRatings = {
    async exists(id) {
      return existing.includes(id);
    },
    async applyRatingDelta(id, count, sum) {
      calls.delta.push([id, count, sum]);
    },
    async setRatingTotals(id, count, sum) {
      calls.set.push([id, count, sum]);
    },
  };
  return { ratings, calls };
}

/** Registers `ratings` as the movie port; `restoreRatings()` puts the default back. */
export function useRatings(ratings: MovieRatings): void {
  setMovieRatings(ratings);
}

export function restoreRatings(): void {
  setMovieRatings(defaultMovieRatings);
}
