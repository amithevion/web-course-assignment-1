// Registers Half A's implementations of the ports in `src/contracts/ports.ts` (pair contract
// 3.5). It sits outside the feature modules on purpose: it is a composition root of roots, and
// the only code that writes Half A's side of the registry.
//
// Call it first in `createApp()` (done) and first in any entry point that never builds the app,
// such as the seed script. Calling it twice is harmless: it registers the same object again.
import { setReviewCascade } from '../contracts/registry.js';
import { reviewCascade } from './reviews/index.js';

export function registerHalfAPorts(): void {
  setReviewCascade(reviewCascade);
}
