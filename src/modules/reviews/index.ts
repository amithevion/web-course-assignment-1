// Composition root of the reviews module (AD-1). It follows the pattern in
// `../auth/index.ts`: build every instance here, export what other code needs, and keep
// `reviews.routes.ts` a thin description of paths, schemas and docs that imports only the
// controller from this file.
//
//   repository + ratings port + author names -> review service -> controller
//
// Two exports leave this module:
//   - `reviewController`, for `reviews.routes.ts`;
//   - `reviewService`, for story 3.2, which registers `ReviewCascade` and the "my reviews"
//     read here, on top of the same instance, so the rating rules live in one place.
import { getMovieRatings } from '../../contracts/registry.js';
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
