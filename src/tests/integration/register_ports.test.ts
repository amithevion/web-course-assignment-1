import { ReviewCascade } from '../../contracts/ports';
import { defaultReviewCascade, getReviewCascade, setReviewCascade } from '../../contracts/registry';
import { reviewCascade } from '../../services/review_service';
import { registerHalfAPorts } from '../../services/register_ports';

function reset(): void {
  setReviewCascade(defaultReviewCascade);
}

describe('registerHalfAPorts', () => {
  test('registers the real ReviewCascade without building the app (seed script, isolated tests)', () => {
    reset();
    expect(getReviewCascade()).toBe(defaultReviewCascade);
    registerHalfAPorts();
    expect(getReviewCascade()).toBe(reviewCascade);
    expect(getReviewCascade()).not.toBe(defaultReviewCascade);
  });

  test('is idempotent: a second call leaves the same registration', () => {
    reset();
    registerHalfAPorts();
    const first = getReviewCascade();
    registerHalfAPorts();
    expect(getReviewCascade()).toBe(first);
  });

  test('runs in the app promise before it resolves, so a cascade set earlier is replaced by the real one', async () => {
    const custom: ReviewCascade = {
      removeAllByMovie: async () => 99,
      removeAllByUser: async () => 99,
    };
    await jest.isolateModulesAsync(async () => {
      const registry = await import('../../contracts/registry');
      registry.setReviewCascade(custom);
      const app = (await import('../../app')) as unknown as { default: Promise<unknown> };
      await app.default;
      const real = (await import('../../services/review_service')).reviewCascade;
      expect(registry.getReviewCascade()).toBe(real);
      await (await import('mongoose')).default.connection.close();
    });
  });
});
