import mongoose from 'mongoose';
import appPromise from '../../app';
import { createAnalyzer } from '../../analyzers';
import { AnalyzerError, AnalyzerRun, ReviewAnalyzer } from '../../contracts/analysis';
import { setMovieRatings } from '../../contracts/registry';
import reviewController from '../../controllers/review_controller';
import Review from '../../models/review_model';
import { analysisSchema } from '../../schemas/analysis_schemas';
import { onIdle, start, stop, wake } from '../../services/analysis_queue';
import { markForReanalysis } from '../../services/analysis_service';

const author = { _id: '1'.repeat(24), role: 'user' as const };
const pending = { status: 'pending' };
const SECRET = 'Great acting, and nobody may read this in a log.';

let lines: string[];

beforeAll(async () => {
  await appPromise;
  await Review.init();
  setMovieRatings({
    exists: async () => true,
    applyRatingDelta: async () => undefined,
    setRatingTotals: async () => undefined,
  });
});

beforeEach(async () => {
  await Review.deleteMany();
  lines = [];
  jest.spyOn(console, 'log').mockImplementation((line) => void lines.push(String(line)));
});

afterEach(async () => {
  await stop();
  jest.restoreAllMocks();
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

let minute = 0;
/** Writes a review past the model; each one is a minute younger than the one before. */
async function stored(text: string, analysis: object | undefined = pending, rating = 5) {
  const at = new Date(Date.UTC(2027, 0, 1, 0, minute++));
  const { insertedId } = await Review.collection.insertOne({
    movie: new mongoose.Types.ObjectId(),
    user: new mongoose.Types.ObjectId(author._id),
    rating,
    text,
    createdAt: at,
    updatedAt: at,
    __v: 0,
    ...(analysis && { analysis }),
  });
  return insertedId.toHexString();
}
const withoutAnalysis = async (text: string) => {
  const id = await stored(text);
  await Review.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(id) },
    { $unset: { analysis: '' } },
  );
  return id;
};

const raw = (id: string) => Review.collection.findOne({ _id: new mongoose.Types.ObjectId(id) });
const statusOf = async (id: string) => (await raw(id))?.analysis?.status;

const negative = async (): Promise<AnalyzerRun> => ({
  ...(await createAnalyzer('rules').analyze('The acting is awful.')),
  model: 'llama3.1:8b',
  promptVersion: 'basic-1',
  attempts: 2,
  rejectedQuotes: 1,
  promptTokens: 480,
  outputTokens: 160,
});

/** Records the texts it gets, and does `during` while it "thinks". */
function fake(during: (text: string) => Promise<unknown> | unknown = () => undefined) {
  const texts: string[] = [];
  const analyzer: ReviewAnalyzer = {
    name: 'llm-basic',
    async analyze(text) {
      texts.push(text);
      await during(text);
      return negative();
    },
  };
  return { analyzer, texts };
}

describe('the worker (E06-REQ-08)', () => {
  test('does nothing before start', async () => {
    const id = await stored('One.');
    wake();
    await onIdle();
    expect(await statusOf(id)).toBe('pending');
  });

  test('analyses the pending reviews one at a time, the oldest first', async () => {
    let running = 0;
    const { analyzer, texts } = fake(async () => {
      running += 1;
      expect(running).toBe(1);
      await new Promise((resolve) => setImmediate(resolve));
      running -= 1;
    });
    const ids = [await stored('One.'), await stored('Two.'), await stored('Three.')];
    start(analyzer);
    wake();
    wake();
    await onIdle();
    expect(texts).toEqual(['One.', 'Two.', 'Three.']);
    for (const id of ids) expect(await statusOf(id)).toBe('done');
  });

  test('a saved review and an edited text wake it', async () => {
    const { analyzer, texts } = fake();
    start(analyzer);
    await onIdle();
    const outcome = await reviewController.createReview(author, {
      movie: 'a'.repeat(24),
      rating: 4,
      text: 'First text.',
    });
    if ('error' in outcome) throw new Error(outcome.error);
    expect(outcome.value.analysis?.status).toBe('pending');
    await onIdle();
    const id = outcome.value._id.toHexString();
    await reviewController.updateReview(author, id, { text: 'Second text.' });
    await onIdle();
    expect(texts).toEqual(['First text.', 'Second text.']);
    expect(await statusOf(id)).toBe('done');
  });

  test('finds by itself what another process marked, every 30 seconds by default', async () => {
    const timer = jest.spyOn(global, 'setInterval');
    start(fake().analyzer);
    expect(timer).toHaveBeenCalledWith(expect.any(Function), 30_000);
    await stop();

    start(fake().analyzer, 20);
    await onIdle();
    const id = await stored('Marked elsewhere.');
    for (let tries = 0; tries < 100 && (await statusOf(id)) !== 'done'; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(await statusOf(id)).toBe('done');
  });
});

describe('the edges of a round', () => {
  test('a wake is not lost when the round has just seen an empty queue', async () => {
    const { analyzer } = fake();
    start(analyzer);
    await onIdle();
    let id = '';
    const exec = jest.fn(async () => {
      id = await stored('Just in time.');
      wake();
      return null;
    });
    const query = { sort: () => query, lean: () => query, exec };
    jest.spyOn(Review, 'findOne').mockReturnValueOnce(query as never);
    wake();
    await onIdle();
    expect(await statusOf(id)).toBe('done');
  });

  test('a text that the API would trim is analysed once, and blocks no other', async () => {
    const padded = await stored(' Padded by an import. ');
    const next = await stored('Next.');
    const { analyzer, texts } = fake(() => {
      if (texts.length > 5) throw new Error('a loop without an end');
    });
    start(analyzer);
    await onIdle();
    expect(texts).toEqual([' Padded by an import. ', 'Next.']);
    expect(await statusOf(padded)).toBe('done');
    expect(await statusOf(next)).toBe('done');
  });

  test('a stop while the next review is read leaves it pending, without an analysis', async () => {
    const id = await stored('Later.');
    const { analyzer, texts } = fake();
    start(analyzer);
    await stop();
    expect(texts).toEqual([]);
    expect(lines).toEqual([]);
    expect(await statusOf(id)).toBe('pending');
  });
});

describe('the start (E06-REQ-06)', () => {
  test('picks up pending and missing analyses, and those that failed as unavailable', async () => {
    const done = { status: 'done', sentiment: 'neutral' };
    const invalid = { status: 'failed', error: 'invalid_output' };
    const untouched = [await stored('Done.', done), await stored('Invalid.', invalid)];
    await stored('Pending.');
    await withoutAnalysis('Old.');
    await stored('Down.', { status: 'failed', error: 'unavailable' });
    const { analyzer, texts } = fake();
    start(analyzer);
    await onIdle();
    expect(texts).toEqual(['Pending.', 'Old.', 'Down.']);
    expect((await raw(untouched[0]!))!.analysis).toEqual(done);
    expect((await raw(untouched[1]!))!.analysis).toEqual(invalid);
  });
});

describe('the stored result (E06-REQ-05, E06-REQ-12)', () => {
  test('is a full analysis, without what the quote check removed, and keeps updatedAt', async () => {
    const id = await stored('The acting is awful.');
    const before = (await raw(id))!;
    const { analyzer } = fake();
    const run = await negative();
    jest
      .spyOn(analyzer, 'analyze')
      .mockResolvedValue({ ...run, beforeQuoteCheck: run.findings } satisfies AnalyzerRun);
    start(analyzer);
    await onIdle();
    const after = (await raw(id))!;
    expect(after).toEqual({ ...before, analysis: expect.anything() });
    expect(after.analysis).toEqual({
      status: 'done',
      ...run.findings,
      ratingMismatch: true, // five stars and a negative text
      analyzer: 'llm-basic',
      model: 'llama3.1:8b',
      promptVersion: 'basic-1',
      analyzedAt: expect.any(Date),
    });
    const sent = JSON.parse(JSON.stringify(await Review.findById(id))).analysis;
    expect(analysisSchema.safeParse(sent).error).toBeUndefined();
  });

  test('works the same with the rules', async () => {
    const id = await stored('Great acting, but the plot was a mess.', pending, 3);
    start(createAnalyzer('rules'));
    await onIdle();
    expect((await raw(id))!.analysis).toMatchObject({
      status: 'done',
      aspects: { acting: { label: 'positive', quote: 'Great acting' } },
      ratingMismatch: false,
      analyzer: 'rules',
      model: null,
      promptVersion: null,
    });
  });
});

describe('a review that changes during its analysis (E06-REQ-04, E06-REQ-05)', () => {
  test.each([
    ['a result', () => undefined],
    [
      'a failure',
      () => {
        throw new AnalyzerError('invalid_output', 'No JSON.');
      },
    ],
  ])('%s of an old text is not written; the new text is analysed', async (_name, end) => {
    const id = await stored('Old text.');
    const { analyzer, texts } = fake(async (text) => {
      if (text !== 'Old text.') return;
      await reviewController.updateReview(author, id, { text: 'New text.' });
      end();
    });
    start(analyzer);
    await onIdle();
    expect(texts).toEqual(['Old text.', 'New text.']);
    expect(await raw(id)).toMatchObject({ text: 'New text.', analysis: { status: 'done' } });
  });

  test('the mismatch comes from the rating at the moment of writing', async () => {
    const id = await stored('Awful.', pending, 5);
    start(fake(() => reviewController.updateReview(author, id, { rating: 1 })).analyzer);
    await onIdle();
    expect(await raw(id)).toMatchObject({ rating: 1, analysis: { ratingMismatch: false } });
  });

  test('a deleted review is not written again', async () => {
    const id = await stored('Gone.');
    start(fake(() => Review.deleteOne({ _id: id })).analyzer);
    await onIdle();
    expect(await raw(id)).toBeNull();
    expect(await Review.countDocuments()).toBe(0);
  });

  test('a result that another server wrote first stays', async () => {
    const id = await stored('Twice.');
    const first = { status: 'done', sentiment: 'positive' };
    const write = () =>
      Review.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(id) },
        { $set: { analysis: first } },
      );
    start(fake(write).analyzer);
    await onIdle();
    expect((await raw(id))!.analysis).toEqual(first);
  });
});

describe('failures (E06-REQ-07)', () => {
  test.each([
    ['unavailable', new AnalyzerError('unavailable', 'No answer.')],
    ['invalid_output', new AnalyzerError('invalid_output', 'No JSON.')],
    ['unavailable', new TypeError('a bug')],
  ])('%s is stored, and the next review is analysed', async (code, error) => {
    const id = await stored('Fails.');
    const next = await stored('Works.');
    const { analyzer } = fake((text) => {
      if (text === 'Fails.') throw error;
    });
    start(analyzer);
    await onIdle();
    expect((await raw(id))!.analysis).toEqual({ status: 'failed', error: code });
    expect(await statusOf(next)).toBe('done');
  });

  test('a database error ends the round, and the next wake goes on', async () => {
    const id = await stored('Later.');
    const find = jest.spyOn(Review, 'findOne').mockImplementationOnce(() => {
      throw new Error('no database');
    });
    start(fake().analyzer);
    await onIdle();
    expect(find).toHaveBeenCalled();
    expect(await statusOf(id)).toBe('pending');
    wake();
    await onIdle();
    expect(await statusOf(id)).toBe('done');
  });

  test('a database error at the start does not lose the reviews to pick up', async () => {
    const id = await withoutAnalysis('Old.');
    jest.spyOn(Review, 'updateMany').mockImplementationOnce(() => {
      throw new Error('no database');
    });
    start(fake().analyzer);
    await onIdle();
    wake();
    await onIdle();
    expect(await statusOf(id)).toBe('done');
  });
});

describe('the log line (E06-REQ-14)', () => {
  test('says what the analysis was and what it cost, without the text', async () => {
    const id = await stored(SECRET);
    start(fake().analyzer);
    await onIdle();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(
      new RegExp(
        `^Analysis of review ${id}: done version=llm-basic model=llama3.1:8b prompt=basic-1 ms=\\d+ attempts=2 promptTokens=480 outputTokens=160 rejectedQuotes=1$`,
      ),
    );
  });

  test.each([
    [
      new AnalyzerError('invalid_output', SECRET, 900, 320),
      'error=invalid_output promptTokens=900 outputTokens=320$',
    ],
    [
      new AnalyzerError('invalid_output', SECRET, 900, 320, 2),
      'error=invalid_output attempts=2 promptTokens=900 outputTokens=320 rejectedQuotes=0$',
    ],
    [
      new TypeError(SECRET),
      'error=unavailable promptTokens=0 outputTokens=0 unexpected=TypeError$',
    ],
  ])('names the code of a failure, and never an error message', async (error, end) => {
    const id = await stored(SECRET);
    const { analyzer } = fake(() => {
      throw error;
    });
    start(analyzer);
    await onIdle();
    expect(lines.join('\n')).toMatch(
      new RegExp(`^Analysis of review ${id}: failed version=llm-basic ms=\\d+ ${end}`),
    );
    expect(lines.join('\n')).not.toContain('nobody may read this');
  });
});

describe('the log line of a model that fails (E06-REQ-14)', () => {
  test('names the configured model and the prompt', async () => {
    await stored(SECRET);
    const { analyzer } = fake(() => {
      throw new AnalyzerError('invalid_output', 'No JSON.');
    });
    start(Object.assign(analyzer, { promptVersion: 'basic-1' }));
    await onIdle();
    expect(lines[0]).toContain('version=llm-basic model=llama3.1:8b prompt=basic-1 ms=');
  });
});

describe('markForReanalysis (E06-REQ-11)', () => {
  test('makes the analyses of other versions pending, and leaves the current ones', async () => {
    const current = await stored('Current.', { status: 'done', analyzer: 'rules' });
    const other = await stored('Other.', { status: 'done', analyzer: 'llm-basic' });
    const failed = await stored('Failed.', { status: 'failed', error: 'invalid_output' });
    const old = await withoutAnalysis('Old.');
    await stored('Pending.');
    const before = (await raw(other))!.updatedAt;
    expect(await markForReanalysis('rules')).toBe(3);
    expect(await statusOf(current)).toBe('done');
    for (const id of [other, failed, old]) expect((await raw(id))!.analysis).toEqual(pending);
    expect((await raw(other))!.updatedAt).toEqual(before);
  });
});
