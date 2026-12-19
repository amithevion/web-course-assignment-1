// Registers Half B's implementations of the ports in `src/contracts/ports.ts` (pair contract
// 3.5), mirroring `registerHalfAPorts()`. The app promise and the seed script call it; calling it
// twice is harmless.
import { setMovieRatings } from '../contracts/registry';
import { movieRatings } from './movie_service';

export function registerHalfBPorts(): void {
  setMovieRatings(movieRatings);
}
