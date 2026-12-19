import { ReviewSchema } from '../../contracts/schemas';
import Review from '../../models/review_model';
import { api, createUser, insertMovie, setupTestDb } from '../helpers';

setupTestDb();

// Rows R4, R5, H14: "my reviews" is `GET /reviews?user=<id>` now, a public filter as `?sender=`
// on 01 B s42; `GET /users/me/reviews` is gone.
const URL = '/reviews';

async function seed() {
  const { user, token } = await createUser({ name: 'Dana Levi' });
  const { user: other } = await createUser({ name: 'Omer Other' });
  const [first, second] = [await insertMovie(), await insertMovie()];
  const base = Date.now() - 100_000;
  await Review.create({
    movie: first.id,
    user: user._id,
    rating: 4,
    text: 'older',
    createdAt: new Date(base),
  });
  await Review.create({
    movie: second.id,
    user: user._id,
    rating: 2,
    text: 'newer',
    createdAt: new Date(base + 5000),
  });
  await Review.create({ movie: first.id, user: other._id, rating: 5, text: 'not mine' });
  return { user, token, other, first, second };
}

describe('GET /reviews?user=<userId>', () => {
  it("E03-REQ-16: returns an array of the user's reviews on both movies, newest first", async () => {
    const { user, first, second } = await seed();
    const res = await api().get(`${URL}?user=${user._id}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(() => ReviewSchema.array().parse(res.body)).not.toThrow();
    expect(res.body.map((r: { text: string }) => r.text)).toEqual(['newer', 'older']);
    expect(res.body.map((r: { movie: string }) => r.movie)).toEqual([second.id, first.id]);
    expect(res.body.every((r: { user: string }) => r.user === user._id)).toBe(true);
  });

  it('needs no token: the filter is public', async () => {
    const { user } = await seed();
    expect((await api().get(`${URL}?user=${user._id}`)).status).toBe(200);
  });

  it('shows another user only their own reviews', async () => {
    const { other } = await seed();
    const res = await api().get(`${URL}?user=${other._id}`);
    expect(res.body.map((r: { text: string }) => r.text)).toEqual(['not mine']);
  });

  it('a user without reviews gets 200 and an empty array', async () => {
    const { user } = await createUser();
    const res = await api().get(`${URL}?user=${user._id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('INV-9: a user that is not an id is 400 in the sendError shape', async () => {
    const res = await api().get(`${URL}?user=not-an-id`);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'fail', message: 'user must be a valid id.' });
  });

  it('combines with ?movie=', async () => {
    const { user, first } = await seed();
    const res = await api().get(`${URL}?user=${user._id}&movie=${first.id}`);
    expect(res.body.map((r: { text: string }) => r.text)).toEqual(['older']);
  });

  it('the old path GET /users/me/reviews is gone (row R4)', async () => {
    const { token } = await seed();
    const res = await api().get('/users/me/reviews').set('Authorization', `JWT ${token}`);
    expect(res.status).toBe(404);
  });
});
