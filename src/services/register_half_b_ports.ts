import { setMovieRatings } from '../contracts/registry';
import { movieRatings } from './movie_service';

export function registerHalfBPorts(): void {
  setMovieRatings(movieRatings);
}
