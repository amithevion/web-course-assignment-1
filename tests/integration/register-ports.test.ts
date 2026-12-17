import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { ReviewCascade } from '../../src/contracts/ports.js';
import {
  defaultReviewCascade,
  getReviewCascade,
  setReviewCascade,
} from '../../src/contracts/registry.js';
import { registerHalfAPorts } from '../../src/modules/register-ports.js';
import { reviewCascade } from '../../src/modules/reviews/index.js';

// Pair contract 3.5: Half A's ReviewCascade is registered by one function, not by import order.
// The helper puts the registry back to a known state so each test starts from the stub.
function reset(): void {
  setReviewCascade(defaultReviewCascade);
}

describe('registerHalfAPorts', () => {
  it('registers the real ReviewCascade without building the app (seed script, isolated tests)', () => {
    reset();
    expect(getReviewCascade()).toBe(defaultReviewCascade);
    registerHalfAPorts();
    expect(getReviewCascade()).toBe(reviewCascade);
    expect(getReviewCascade()).not.toBe(defaultReviewCascade);
  });

  it('is idempotent: a second call leaves the same registration', () => {
    reset();
    registerHalfAPorts();
    const first = getReviewCascade();
    registerHalfAPorts();
    expect(getReviewCascade()).toBe(first);
  });

  it('runs first in createApp(), so a cascade set earlier is replaced by the real one', () => {
    const custom: ReviewCascade = {
      removeAllByMovie: async () => 99,
      removeAllByUser: async () => 99,
    };
    setReviewCascade(custom);
    createApp();
    expect(getReviewCascade()).toBe(reviewCascade);
    reset();
  });
});
