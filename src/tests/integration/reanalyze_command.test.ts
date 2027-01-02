import os from 'node:os';
import mongoose from 'mongoose';
import { main } from '../../../scripts/reanalyze_reviews';
import Review from '../../models/review_model';

const env = { ...process.env };
const connect = () =>
  mongoose.connect(process.env.MONGO_URI as string, { runtimeAdapters: { os } });

beforeEach(async () => {
  await connect();
  await Review.deleteMany();
  await new Review({
    movie: 'a'.repeat(24),
    user: 'b'.repeat(24),
    rating: 4,
    text: 'Great acting.',
    analysis: { status: 'failed', error: 'invalid_output' },
  }).save();
  await mongoose.connection.close();
});

afterEach(() => {
  jest.restoreAllMocks();
  process.env = { ...env };
});

describe('npm run reanalyze (E06-REQ-11)', () => {
  test('marks the reviews, says so and closes the connection', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    await main();
    expect(log.mock.calls).toEqual([
      ['1 review is marked for analysis by rules. A running server finds it within 30 seconds.'],
    ]);
    expect(mongoose.connection.readyState).toBe(mongoose.ConnectionStates.disconnected);
    await connect();
    const review = await Review.findOne().lean();
    await mongoose.connection.close();
    expect(review?.analysis).toEqual({ status: 'pending' });
    await main();
    expect(log).toHaveBeenLastCalledWith(
      '0 reviews are marked for analysis by rules. A running server finds them within 30 seconds.',
    );
  });

  test('refuses an unknown version before it touches a review', async () => {
    process.env.REVIEW_ANALYZER = 'banana';
    await expect(main()).rejects.toThrow('REVIEW_ANALYZER must be one of');
  });

  test('the script ends with 1 when it fails', async () => {
    process.env.REVIEW_ANALYZER = 'banana';
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await jest.isolateModulesAsync(async () => {
      await import('../../../scripts/reanalyze');
    });
    await new Promise((resolve) => setImmediate(resolve));
    expect(error).toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(1);
  });
});
