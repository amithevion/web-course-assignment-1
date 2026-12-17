// Composition root of the reviews module (AD-1). It follows the pattern in
// `../auth/index.ts`: build every instance here, export what other code needs, and keep
// `reviews.routes.ts` a thin description of paths, schemas and docs that imports only the
// controller from this file.
//
//   repository + ratings port + author names -> review service -> controller
//
// Three exports leave this module:
//   - `reviewController`, for `reviews.routes.ts`;
//   - `reviewService`, for code that needs the same instance (tests, repair);
//   - `reviewCascade`, the `ReviewCascade` port (pair contract 3.5), on top of the same
//     service so the rating rules live in one place.
//
// Importing this file registers nothing: `../register-ports.ts` registers `reviewCascade`
// in the contract registry, and `createApp()` calls it first, so registration does not
// depend on which module is imported first.
import { getMovieRatings } from '../../contracts/registry.js';
import type { ReviewCascade } from '../../contracts/ports.js';
import { userRepository } from '../users/user.repository.js';
import { createReviewController } from './review.controller.js';
import { reviewRepository } from './review.repository.js';
import { createReviewService } from './review.service.js';

export const reviewService = createReviewService({
  repository: reviewRepository,
  // Looked up per call, so the movies module can register the real MovieRatings later.
  ratings: getMovieRatings,
  // The users module owns user data; reviews ask it for names and never query its model.
  authorNames: (ids) => userRepository.namesByIds(ids),
});

export const reviewController = createReviewController(reviewService);

export const reviewCascade: ReviewCascade = {
  removeAllByMovie: (movieId) => reviewService.removeAllByMovie(movieId),
  removeAllByUser: (userId) => reviewService.removeAllByUser(userId),
};
