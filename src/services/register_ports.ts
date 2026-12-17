// Registers Half A's implementations of the ports in `src/contracts/ports.ts` (pair contract
// 3.5). It is the only code that writes Half A's side of the registry.
//
// The app promise in `src/app.ts` calls it once MongoDB is connected, before it builds the app.
// Any entry point that never builds the app, such as the seed script, calls it itself. Calling it
// twice is harmless: it registers the same object again.
import { setReviewCascade } from '../contracts/registry';
import { reviewCascade } from './review_service';

export function registerHalfAPorts(): void {
  setReviewCascade(reviewCascade);
}
