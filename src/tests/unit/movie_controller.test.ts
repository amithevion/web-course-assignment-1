import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { getReviewCascade } from '../../contracts/registry';
import { MovieController } from '../../controllers/movie_controller';
import Movie from '../../models/movie_model';
import Review from '../../models/review_model';

afterEach(() => {
  jest.restoreAllMocks();
});

function fakeResponse() {
  const sent: { status?: number; body?: unknown } = {};
  const res = {
    status(code: number) {
      sent.status = code;
      return res;
    },
    send(body: unknown) {
      sent.body = body;
      return res;
    },
    json(body: unknown) {
      sent.body = body;
      return res;
    },
  };
  return { res: res as unknown as Response, sent };
}

const OWNER = '1'.repeat(24);
const MOVIE = 'a'.repeat(24);
const req = {
  params: { id: MOVIE },
  query: {},
  body: { title: 'New' },
  user: { _id: OWNER, role: 'user' },
} as unknown as Request;
const databaseDown = {
  status: 500,
  body: { status: 'fail', message: 'Something went wrong. Try again.' },
};
const movieNotFound = { status: 404, body: { status: 'fail', message: 'Movie not found.' } };

function movieIsFound() {
  jest
    .spyOn(Movie, 'findById')
    .mockResolvedValue({ createdBy: new mongoose.Types.ObjectId(OWNER) } as never);
}

describe('movies controller: the database fails', () => {
  const failure = new Error('database down');

  test('getById answers 500 when the summary cannot be computed', async () => {
    movieIsFound();
    jest.spyOn(Review, 'aggregate').mockImplementation(() => {
      throw failure;
    });
    const { res, sent } = fakeResponse();
    await new MovieController().getById(req, res);
    expect(sent).toEqual(databaseDown);
  });

  test('getAll answers 500 without the error text', async () => {
    jest.spyOn(Movie, 'find').mockImplementation(() => {
      throw failure;
    });
    const { res, sent } = fakeResponse();
    await new MovieController().getAll(req, res);
    expect(sent).toEqual(databaseDown);
  });

  test('post answers 500 without the error text, not the duplicate message', async () => {
    jest.spyOn(Movie.prototype, 'save').mockRejectedValue(failure);
    const { res, sent } = fakeResponse();
    await new MovieController().post(req, res);
    expect(sent).toEqual(databaseDown);
  });

  test('update answers 500 without the error text, not the duplicate message', async () => {
    movieIsFound();
    jest.spyOn(Movie, 'findByIdAndUpdate').mockRejectedValue(failure);
    const { res, sent } = fakeResponse();
    await new MovieController().update(req, res);
    expect(sent).toEqual(databaseDown);
  });

  test('del answers 500 without the error text and leaves the reviews alone', async () => {
    movieIsFound();
    jest.spyOn(Movie, 'findByIdAndDelete').mockRejectedValue(failure);
    const cascade = jest.spyOn(getReviewCascade(), 'removeAllByMovie');
    const { res, sent } = fakeResponse();
    await new MovieController().del(req, res);
    expect(sent).toEqual(databaseDown);
    expect(cascade).not.toHaveBeenCalled();
  });
});

describe('movies controller: the movie vanishes between the read and the write', () => {
  test('update answers 404', async () => {
    movieIsFound();
    jest.spyOn(Movie, 'findByIdAndUpdate').mockResolvedValue(null);
    const { res, sent } = fakeResponse();
    await new MovieController().update(req, res);
    expect(sent).toEqual(movieNotFound);
  });

  test('del answers 404 and leaves the reviews to the request that deleted the movie', async () => {
    movieIsFound();
    jest.spyOn(Movie, 'findByIdAndDelete').mockResolvedValue(null);
    const cascade = jest.spyOn(getReviewCascade(), 'removeAllByMovie');
    const { res, sent } = fakeResponse();
    await new MovieController().del(req, res);
    expect(sent).toEqual(movieNotFound);
    expect(cascade).not.toHaveBeenCalled();
  });
});
