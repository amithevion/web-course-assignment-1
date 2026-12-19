import bcrypt from 'bcrypt';
import type { Express } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import appPromise from '../app';
import { UserSchema } from '../contracts/schemas';
import User from '../models/user_model';
import { TokenPairSchema } from '../schemas/auth_schemas';

// Lecture 02 A s46 to s54 and s60, 02 B s20 to s26: the auth tests run in order against the app
// from `appPromise` and the local MongoDB. The first `describe` is the lecture flow (register,
// login, access, a changed token, refresh, reuse, logout, timeout); the others check every edge
// of register, login, refresh and logout. A test that needs its own member registers one with a
// new email, so no test depends on a clean database between tests.

jest.setTimeout(30000);

const userEmail = 'test@test.com';
const userPassword = 'Secret123';
let app: Express;
let accessToken = '';
let refreshToken = '';
let counter = 0;

beforeAll(async () => {
  app = await appPromise;
  await User.init();
  await User.deleteMany();
  await request(app)
    .post('/auth/register')
    .send({ name: 'Test', email: userEmail, password: userPassword });
});

async function loginUser() {
  const response = await request(app)
    .post('/auth/login')
    .send({ email: userEmail, password: userPassword });
  accessToken = response.body.accessToken;
  refreshToken = response.body.refreshToken;
}

afterAll((done) => {
  mongoose.connection.close();
  done();
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const uniqueEmail = (label = 'member') => `${label}${(counter += 1)}@example.com`;
const users = () => mongoose.connection.collection('users');

/** Registers a member through the API and returns the saved user document. */
async function registerUser(email: string, password: string = userPassword) {
  const res = await request(app)
    .post('/auth/register')
    .send({ name: 'Dana Levi', email, password });
  expect(res.statusCode).toEqual(200);
  return res.body as { _id: string; email: string };
}

/** Logs in through the API (as a client would) and returns the token pair. */
async function loginWith(email: string, password: string = userPassword) {
  const res = await request(app).post('/auth/login').send({ email, password });
  expect(res.statusCode).toEqual(200);
  return {
    accessToken: res.body.accessToken as string,
    refreshToken: res.body.refreshToken as string,
  };
}

/** A new member (register, then login) with an email of its own. */
async function member(label?: string) {
  const email = uniqueEmail(label);
  const user = await registerUser(email);
  return { user, email, password: userPassword, session: await loginWith(email) };
}

/** Posts a refresh token to `POST /auth/refreshToken` in the `Authorization: JWT <token>` header (02 A s41). */
const refresh = (token?: string) => {
  const req = request(app).post('/auth/refreshToken');
  return token === undefined ? req : req.set('Authorization', 'JWT ' + token);
};

/** Refreshes with `token` and checks that it worked; returns the new pair. */
async function rotate(token: string) {
  const res = await refresh(token);
  expect(res.statusCode).toEqual(200);
  return res.body as { accessToken: string; refreshToken: string };
}

/** Posts a refresh token to `POST /auth/logout` in the `Authorization: JWT <token>` header (02 A s43). */
const logout = (token?: string) => {
  const req = request(app).post('/auth/logout');
  return token === undefined ? req : req.set('Authorization', 'JWT ' + token);
};

/** The refresh tokens stored for a user, read straight from the users collection. */
async function storedTokens(userId: string): Promise<string[]> {
  const doc = await users().findOne({ _id: new mongoose.Types.ObjectId(userId) });
  return (doc?.refresh_tokens as string[] | undefined) ?? [];
}

const ME = '/users/me';

describe('Auth Tests', () => {
  beforeEach(async () => {
    await loginUser();
  });

  let usedRefreshToken = '';

  test('GET / answers 200 with the text Movie Reviews API (E01-REQ-114, row R10)', async () => {
    const res = await request(app).get('/');
    expect(res.statusCode).toEqual(200);
    expect(res.text).toEqual('Movie Reviews API');
  });

  test('auth register', async () => {
    const email = uniqueEmail('dana');
    const res = await request(app)
      .post('/auth/register')
      .send({ name: 'Dana Levi', email, password: userPassword });
    expect(res.statusCode).toEqual(200);
    expect(() => UserSchema.parse(res.body)).not.toThrow();
    expect(res.body).toHaveProperty('_id');
    expect(res.body).toMatchObject({ name: 'Dana Levi', email, role: 'user' });
  });

  test('auth login', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: userEmail, password: userPassword });
    expect(res.statusCode).toEqual(200);
    expect(res.body.accessToken).not.toBeNull();
    expect(res.body.refreshToken).not.toBeNull();
    expect(res.body).toHaveProperty('accessToken');
    expect(res.body).toHaveProperty('refreshToken');
  });

  test('auth login with a wrong password', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: userEmail, password: 'Wrong1234' });
    expect(res.statusCode).toEqual(400);
  });

  test('forbidden access without a token', async () => {
    const res = await request(app).get(ME);
    expect(res.statusCode).toEqual(401);
    expect(res.text).toEqual('Unauthorized');
  });

  test('access with a valid JWT token', async () => {
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + accessToken);
    expect(res.statusCode).toEqual(200);
    expect(res.body.email).toEqual(userEmail);
  });

  test('access with a token that has one character changed (02 A s50)', async () => {
    const i = accessToken.lastIndexOf('.') + 5;
    const tampered = `${accessToken.slice(0, i)}${accessToken[i] === 'A' ? 'B' : 'A'}${accessToken.slice(i + 1)}`;
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + tampered);
    expect(res.statusCode).not.toEqual(200);
  });

  test('refresh token gives a new pair', async () => {
    usedRefreshToken = refreshToken;
    const res = await request(app)
      .post('/auth/refreshToken')
      .set('Authorization', 'JWT ' + refreshToken);
    expect(res.statusCode).toEqual(200);
    expect(res.body.accessToken).not.toBeNull();
    expect(res.body.refreshToken).not.toBeNull();
    const me = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + res.body.accessToken);
    expect(me.statusCode).toEqual(200);
  });

  test('a refresh token that was already used gets 400', async () => {
    const res = await request(app)
      .post('/auth/refreshToken')
      .set('Authorization', 'JWT ' + usedRefreshToken);
    expect(res.statusCode).toEqual(400);
  });

  test('auth logout', async () => {
    const res = await request(app)
      .post('/auth/logout')
      .set('Authorization', 'JWT ' + refreshToken);
    expect(res.statusCode).toEqual(200);
  });

  test('timeout token: refused after TOKEN_EXPIRATION (02 A s55)', async () => {
    const original = process.env.TOKEN_EXPIRATION;
    process.env.TOKEN_EXPIRATION = '3s';
    try {
      await loginUser();
    } finally {
      process.env.TOKEN_EXPIRATION = original;
    }
    const before = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + accessToken);
    expect(before.statusCode).toEqual(200);
    await sleep(3100);
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + accessToken);
    expect(res.statusCode).toEqual(403);
    expect(res.text).toEqual('jwt expired');
  });
});

describe('POST /auth/register', () => {
  const valid = () => ({ name: 'Dana Levi', email: uniqueEmail('dana'), password: 'Secret123' });

  test('E01-REQ-39: creates a user and returns 200 with the saved user document and no tokens', async () => {
    const body = valid();
    const res = await request(app).post('/auth/register').send(body);
    expect(res.statusCode).toEqual(200);
    expect(() => UserSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({ name: 'Dana Levi', email: body.email, role: 'user' });
    expect(Object.keys(res.body).sort()).toEqual(
      ['__v', '_id', 'createdAt', 'email', 'name', 'role', 'updatedAt'].sort(),
    );
    expect(JSON.stringify(res.body)).not.toMatch(/token|expiresIn/i);
  });

  test('E01-REQ-39: stores no refresh token; the user logs in to get one', async () => {
    const body = valid();
    expect((await request(app).post('/auth/register').send(body)).statusCode).toEqual(200);
    const stored = await users().findOne({ email: body.email });
    expect(stored?.refresh_tokens ?? []).toEqual([]);
  });

  test('E01-REQ-01: the returned user id is the stored document id', async () => {
    const body = valid();
    const res = await request(app).post('/auth/register').send(body);
    const stored = await users().findOne({ email: body.email });
    expect(stored?._id.toHexString()).toEqual(res.body._id);
  });

  test('E01-REQ-02: a second registration with the same email returns 400 user already registered', async () => {
    const body = valid();
    expect((await request(app).post('/auth/register').send(body)).statusCode).toEqual(200);
    const res = await request(app)
      .post('/auth/register')
      .send({ ...body, name: 'Other', email: body.email.toUpperCase() });
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'user already registered' });
    expect(await users().countDocuments({ email: body.email })).toEqual(1);
  });

  test('concurrent registrations of one email produce exactly one user', async () => {
    const body = valid();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => request(app).post('/auth/register').send(body)),
    );
    const statuses = results.map((r) => r.statusCode).sort();
    expect(statuses).toEqual([200, 400, 400, 400, 400]);
    expect(await users().countDocuments({ email: body.email })).toEqual(1);
  });

  test.each([
    ['short1', 'shorter than 8'],
    ['lettersonly', 'no digit'],
    ['12345678', 'no letter'],
    ['a'.repeat(72) + '1', 'longer than 72'],
  ])(
    'E01-REQ-03: password %j (%s) returns 400 with a password message and creates nobody',
    async (password) => {
      const body = { ...valid(), password };
      const res = await request(app).post('/auth/register').send(body);
      expect(res.statusCode).toEqual(400);
      expect(res.body.status).toEqual('fail');
      expect(res.body.message).toMatch(/^Password /);
      expect(await users().countDocuments({ email: body.email })).toEqual(0);
    },
  );

  test('counts bytes: a multibyte password of 73 bytes returns 400, 72 bytes returns 200', async () => {
    const body = valid();
    const tooLong = await request(app)
      .post('/auth/register')
      .send({ ...body, password: 'é'.repeat(34) + 'abcd1' });
    expect(tooLong.statusCode).toEqual(400);
    expect(tooLong.body).toEqual({
      status: 'fail',
      message: 'Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit.',
    });
    expect(await users().countDocuments({ email: body.email })).toEqual(0);
    const fits = await request(app)
      .post('/auth/register')
      .send({ ...body, password: 'é'.repeat(34) + 'abc1' });
    expect(fits.statusCode).toEqual(200);
  });

  test('INV-9: reports every invalid field in one message and writes nothing', async () => {
    const before = await users().countDocuments();
    const res = await request(app)
      .post('/auth/register')
      .send({ name: '', email: 'nope', password: 'x' });
    expect(res.statusCode).toEqual(400);
    expect(res.body.status).toEqual('fail');
    expect(res.body.message).toContain('Name must be 1 to 60 characters.');
    expect(res.body.message).toContain('Email must be a valid email address.');
    expect(res.body.message).toContain('Password must be');
    expect(await users().countDocuments()).toEqual(before);
  });

  test('returns 400 when the body is missing', async () => {
    const res = await request(app).post('/auth/register');
    expect(res.statusCode).toEqual(400);
    expect(res.body.status).toEqual('fail');
  });

  test('INV-10: stores role user even when the body asks for admin', async () => {
    const body = valid();
    const res = await request(app)
      .post('/auth/register')
      .send({ ...body, role: 'admin' });
    expect(res.statusCode).toEqual(200);
    expect(res.body.role).toEqual('user');
    const stored = await users().findOne({ email: body.email });
    expect(stored?.role).toEqual('user');
  });

  test('INV-7: stores a bcrypt hash and never the plain password', async () => {
    const body = valid();
    expect((await request(app).post('/auth/register').send(body)).statusCode).toEqual(200);
    const stored = await users().findOne({ email: body.email });
    expect(stored?.password).toMatch(/^\$2[aby]\$10\$/);
    expect(JSON.stringify(stored)).not.toContain('Secret123');
    expect(await bcrypt.compare('Secret123', stored?.password as string)).toEqual(true);
  });

  test('INV-8: the response has no password, refresh token, plain secret or bcrypt hash anywhere', async () => {
    const body = valid();
    const res = await request(app).post('/auth/register').send(body);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/password|refresh_tokens|\$2[aby]\$/i);
    expect(text).not.toContain(body.password);
  });
});

describe('POST /auth/login', () => {
  test('E01-REQ-33: returns 200 with the token pair; the accessToken verifies with ACCESS_TOKEN_SECRET', async () => {
    const email = uniqueEmail('dana');
    const user = await registerUser(email);
    const res = await request(app).post('/auth/login').send({ email, password: userPassword });
    expect(res.statusCode).toEqual(200);
    expect(() => TokenPairSchema.parse(res.body)).not.toThrow();
    expect(Object.keys(res.body).sort()).toEqual(['accessToken', 'refreshToken']);
    const payload = jwt.verify(
      res.body.accessToken,
      process.env.ACCESS_TOKEN_SECRET as string,
    ) as jwt.JwtPayload;
    expect(payload).toMatchObject({ _id: user._id });
    expect(payload.exp! - payload.iat!).toEqual(15 * 60);
    expect(typeof res.body.refreshToken).toEqual('string');
  });

  test('matches the email whatever its letter case', async () => {
    const email = uniqueEmail('dana');
    await registerUser(email);
    const res = await request(app)
      .post('/auth/login')
      .send({ email: email.toUpperCase(), password: userPassword });
    expect(res.statusCode).toEqual(200);
  });

  test('E01-REQ-05: unknown email and wrong password both return 400 with the same message', async () => {
    const email = uniqueEmail('dana');
    await registerUser(email);
    const unknown = await request(app)
      .post('/auth/login')
      .send({ email: 'nobody@example.com', password: 'Secret123' });
    const wrong = await request(app).post('/auth/login').send({ email, password: 'Wrong1234' });
    expect(unknown.statusCode).toEqual(400);
    expect(wrong.statusCode).toEqual(400);
    expect(unknown.body).toEqual({ status: 'fail', message: 'bad email or password' });
    expect(wrong.body).toEqual(unknown.body);
  });

  test('INV-8: the response has no password and no refresh_tokens array', async () => {
    const email = uniqueEmail('dana');
    await registerUser(email);
    const res = await request(app).post('/auth/login').send({ email, password: userPassword });
    expect(JSON.stringify(res.body)).not.toMatch(/password|refresh_tokens|\$2[aby]\$/);
  });

  test('a failed login stores and returns no token', async () => {
    const email = uniqueEmail('dana');
    const user = await registerUser(email);
    const res = await request(app).post('/auth/login').send({ email, password: 'Wrong1234' });
    expect(res.statusCode).toEqual(400);
    expect(await storedTokens(user._id)).toEqual([]);
  });

  test('INV-9: a body that is not valid returns 400 before any lookup', async () => {
    for (const body of [{}, { email: 'nope', password: 'x' }, { email: 'd@example.com' }]) {
      const res = await request(app).post('/auth/login').send(body);
      expect(res.statusCode).toEqual(400);
      expect(res.body.status).toEqual('fail');
    }
  });

  test('a login without a password returns 400 with the validator text Password is required.', async () => {
    const email = uniqueEmail('dana');
    await registerUser(email);
    const res = await request(app).post('/auth/login').send({ email });
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'Password is required.' });
  });

  test('INV-9: operator objects in place of strings are rejected with 400, not queried', async () => {
    await registerUser(uniqueEmail('dana'));
    const res = await request(app)
      .post('/auth/login')
      .send({ email: { $ne: null }, password: { $ne: null } });
    expect(res.statusCode).toEqual(400);
    expect(res.body.status).toEqual('fail');
  });

  test('a deleted user can no longer log in', async () => {
    const email = uniqueEmail('gone');
    const user = await registerUser(email);
    await users().deleteOne({ _id: new mongoose.Types.ObjectId(user._id) });
    const res = await request(app).post('/auth/login').send({ email, password: userPassword });
    expect(res.statusCode).toEqual(400);
  });

  test('a password longer than 72 bytes gets the same 400 as a wrong one (bcrypt would match P + any suffix)', async () => {
    const stored = `Pw1${'x'.repeat(69)}`; // exactly 72 bytes
    const email = uniqueEmail('long');
    await registerUser(email, stored);
    const ok = await request(app).post('/auth/login').send({ email, password: stored });
    expect(ok.statusCode).toEqual(200);
    const wrong = await request(app).post('/auth/login').send({ email, password: 'Wrong1234' });
    for (const password of [`${stored}-anything`, `${stored}${'y'.repeat(100)}`, `${stored}é`]) {
      const res = await request(app).post('/auth/login').send({ email, password });
      expect(res.statusCode).toEqual(400);
      expect(res.body).toEqual(wrong.body);
    }
  });

  test('counts bytes, not characters: 37 two-byte characters are refused, 36 are accepted', async () => {
    const stored = `Pw1${'é'.repeat(34)}`; // 3 + 68 = 71 bytes
    const email = uniqueEmail('bytes');
    await registerUser(email, stored);
    const ok = await request(app).post('/auth/login').send({ email, password: stored });
    expect(ok.statusCode).toEqual(200);
    const longer = await request(app)
      .post('/auth/login')
      .send({ email, password: `${stored}éé` }); // 75 bytes, 39 characters
    expect(longer.statusCode).toEqual(400);
  });
});

describe('POST /auth/login hands out a pair (E01-REQ-33, E01-REQ-34)', () => {
  test('returns accessToken and refreshToken, and stores the refresh token', async () => {
    const email = uniqueEmail('dana');
    const user = await registerUser(email);
    const res = await request(app).post('/auth/login').send({ email, password: userPassword });
    expect(res.statusCode).toEqual(200);
    expect(Object.keys(res.body).sort()).toEqual(['accessToken', 'refreshToken']);
    const access = jwt.verify(
      res.body.accessToken,
      process.env.ACCESS_TOKEN_SECRET as string,
    ) as jwt.JwtPayload;
    expect(access).toMatchObject({ _id: user._id });
    expect(access).not.toHaveProperty('sub');
    expect(access).not.toHaveProperty('role');
    expect(access.exp! - access.iat!).toEqual(15 * 60);
    const refreshPayload = jwt.verify(
      res.body.refreshToken,
      process.env.REFRESH_TOKEN_SECRET as string,
    ) as jwt.JwtPayload;
    expect(refreshPayload._id).toEqual(user._id);
    expect(refreshPayload.exp! - refreshPayload.iat!).toEqual(7 * 24 * 60 * 60);
    expect(await storedTokens(user._id)).toEqual([res.body.refreshToken]);
  });

  test('keeps the two kinds of token apart: each verifies only with its own secret', async () => {
    const { session } = await member();
    expect(() =>
      jwt.verify(session.accessToken, process.env.REFRESH_TOKEN_SECRET as string),
    ).toThrow();
    expect(() =>
      jwt.verify(session.refreshToken, process.env.ACCESS_TOKEN_SECRET as string),
    ).toThrow();
  });

  test('gives every refresh token a unique id, so two logins in one second differ and both are stored', async () => {
    const { user, email } = await member();
    await users().updateOne(
      { _id: new mongoose.Types.ObjectId(user._id) },
      { $set: { refresh_tokens: [] } },
    );
    const [a, b] = await Promise.all([loginWith(email), loginWith(email)]);
    expect(a.refreshToken).not.toEqual(b.refreshToken);
    expect(jwt.decode(a.refreshToken)).toMatchObject({ jti: expect.any(String) });
    expect((jwt.decode(a.refreshToken) as jwt.JwtPayload).jti).not.toEqual(
      (jwt.decode(b.refreshToken) as jwt.JwtPayload).jti,
    );
    expect((await storedTokens(user._id)).sort()).toEqual([a.refreshToken, b.refreshToken].sort());
  });
});

describe('the stored refresh tokens stay bounded', () => {
  test('twelve logins keep the newest ten; the two oldest devices must log in again', async () => {
    const { user, email } = await member('many');
    await users().updateOne(
      { _id: new mongoose.Types.ObjectId(user._id) },
      { $set: { refresh_tokens: [] } },
    );
    const sessions = [];
    for (let i = 0; i < 12; i += 1) sessions.push(await loginWith(email));
    const stored = await storedTokens(user._id);
    expect(stored).toEqual(sessions.slice(2).map((session) => session.refreshToken));
    expect((await refresh(sessions[11]!.refreshToken)).statusCode).toEqual(200);
    expect((await refresh(sessions[0]!.refreshToken)).statusCode).toEqual(400);
  });

  test('a login drops an expired refresh token that was stored earlier', async () => {
    const { user, email } = await member('stale');
    const stale = jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string, {
      expiresIn: -120,
      jwtid: 'stale',
    });
    await users().updateOne(
      { _id: new mongoose.Types.ObjectId(user._id) },
      { $set: { refresh_tokens: [stale] } },
    );
    const session = await loginWith(email);
    expect(await storedTokens(user._id)).toEqual([session.refreshToken]);
  });
});

describe('POST /auth/refreshToken rotates the pair (E01-REQ-35)', () => {
  test('returns 200 with a new pair that works, and the old refresh token stops working', async () => {
    const { user, session } = await member();
    const res = await refresh(session.refreshToken);
    expect(res.statusCode).toEqual(200);
    expect(() => TokenPairSchema.parse(res.body)).not.toThrow();
    expect(Object.keys(res.body).sort()).toEqual(['accessToken', 'refreshToken']);
    expect(res.body.refreshToken).not.toEqual(session.refreshToken);
    const me = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + res.body.accessToken);
    expect(me.statusCode).toEqual(200);
    expect(me.body._id).toEqual(user._id);
    expect(await storedTokens(user._id)).toEqual([res.body.refreshToken]);
    const again = await refresh(session.refreshToken);
    expect(again.statusCode).toEqual(400);
    expect(again.body).toEqual({ status: 'fail', message: 'invalid request' });
  });

  test('replaces the old refresh token in place (s41): the new one takes its index, the others stay', async () => {
    const { user, session, email } = await member();
    const second = await loginWith(email);
    const third = await loginWith(email);
    const res = await rotate(second.refreshToken);
    expect(await storedTokens(user._id)).toEqual([
      session.refreshToken,
      res.refreshToken,
      third.refreshToken,
    ]);
  });

  test('a device that logged in first but refreshed recently survives the eleventh login; the token with the oldest iat is dropped and its refresh counts as reuse', async () => {
    const { user, email } = await member();
    // Nine more devices, issued over the last minutes (the iat is in seconds, so a real login
    // loop would put them all in one second).
    const issue = (iat: number, jwtid: string) =>
      jwt.sign({ _id: user._id, iat }, process.env.REFRESH_TOKEN_SECRET as string, {
        expiresIn: '7d',
        jwtid,
      });
    const now = Math.floor(Date.now() / 1000);
    const others = Array.from({ length: 9 }, (_, i) => issue(now - 600 + i, `device${i}`));
    const first = issue(now - 1000, 'first');
    await users().updateOne(
      { _id: new mongoose.Types.ObjectId(user._id) },
      { $set: { refresh_tokens: [first, ...others] } },
    );
    // The first device refreshes: its new token takes index 0.
    const rotated = await rotate(first);
    expect((await storedTokens(user._id))[0]).toEqual(rotated.refreshToken);
    const eleventh = await loginWith(email);
    const stored = await storedTokens(user._id);
    expect(stored).toHaveLength(10);
    expect(stored).toContain(rotated.refreshToken);
    expect(stored).toContain(eleventh.refreshToken);
    expect(stored).not.toContain(others[0]);
    expect(stored).toEqual([rotated.refreshToken, ...others.slice(1), eleventh.refreshToken]);
    // The first device is still signed in; the device that was cut signs everyone out.
    const stillIn = await rotate(rotated.refreshToken);
    expect(await storedTokens(user._id)).toHaveLength(10);
    expect((await refresh(others[0]!)).statusCode).toEqual(400);
    expect(await storedTokens(user._id)).toEqual([]);
    expect((await refresh(stillIn.refreshToken)).statusCode).toEqual(400);
  });

  test('a refresh drops stored refresh tokens that expired more than a minute ago', async () => {
    const { user, session } = await member();
    const stale = jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string, {
      expiresIn: -120,
      jwtid: 'stale',
    });
    await users().updateOne(
      { _id: new mongoose.Types.ObjectId(user._id) },
      { $set: { refresh_tokens: [stale, session.refreshToken] } },
    );
    const res = await rotate(session.refreshToken);
    expect(await storedTokens(user._id)).toEqual([res.refreshToken]);
  });

  test("login, refresh and logout leave the user's updatedAt unchanged (saved with timestamps off)", async () => {
    const email = uniqueEmail('stamp');
    const user = await registerUser(email);
    const updatedAt = async () => (await User.findById(user._id).lean())!.updatedAt.toISOString();
    const registered = await updatedAt();
    const session = await loginWith(email);
    expect(await updatedAt()).toEqual(registered);
    const rotated = await rotate(session.refreshToken);
    expect(await updatedAt()).toEqual(registered);
    expect((await logout(rotated.refreshToken)).statusCode).toEqual(200);
    expect(await updatedAt()).toEqual(registered);
  });

  test('a database error answers 400 in the sendError shape and rotates nothing', async () => {
    // Row U8: the refresh follows the slide (findById, includes, indexOf, save), so there is no
    // cleanup step after a swap any more; what remains is that a failing read changes nothing.
    const { user, session } = await member();
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const find = jest.spyOn(User, 'findById').mockImplementation(() => {
      throw new Error('database down');
    });
    let res;
    try {
      res = await refresh(session.refreshToken);
    } finally {
      find.mockRestore();
      log.mockRestore();
    }
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'database down' });
    expect(await storedTokens(user._id)).toEqual([session.refreshToken]);
    expect((await refresh(session.refreshToken)).statusCode).toEqual(200);
  });

  test('can be repeated: each new refresh token is good once', async () => {
    const { user, session } = await member();
    let token = session.refreshToken;
    for (let i = 0; i < 3; i += 1) {
      const res = await refresh(token);
      expect(res.statusCode).toEqual(200);
      token = res.body.refreshToken;
    }
    expect(await storedTokens(user._id)).toEqual([token]);
  });

  test('leaves the refresh tokens of the same user on other devices alone', async () => {
    const { user, session, email } = await member();
    const other = await loginWith(email);
    await rotate(session.refreshToken);
    const stored = await storedTokens(user._id);
    expect(stored).toHaveLength(2);
    expect(stored).toContain(other.refreshToken);
    await rotate(other.refreshToken);
  });

  test('puts only the user id into the new access token and the role is read when it is used', async () => {
    // Row U3: the claims are `{ _id }`; `authenticate` reads the role from the database.
    const { user, session } = await member();
    await users().updateOne(
      { _id: new mongoose.Types.ObjectId(user._id) },
      { $set: { role: 'admin' } },
    );
    const res = await rotate(session.refreshToken);
    const claims = jwt.decode(res.accessToken) as jwt.JwtPayload;
    expect(claims._id).toEqual(user._id);
    expect(claims).not.toHaveProperty('role');
    const me = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + res.accessToken);
    expect(me.statusCode).toEqual(200);
    expect(me.body.role).toEqual('admin');
  });

  test('five refreshes with the same token at once: exactly one 200, four 400, and the reuse leaves no token stored', async () => {
    const { user, session } = await member();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => refresh(session.refreshToken)),
    );
    const statuses = results.map((res) => res.statusCode);
    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    expect(statuses.filter((status) => status === 400)).toHaveLength(4);
    // A loser only sees the token gone after the winner's write, and clears after that, so the
    // end state is always the same: the winner's new token was cleared with the rest.
    expect(await storedTokens(user._id)).toEqual([]);
    const winner = results.find((res) => res.statusCode === 200)!;
    expect((await refresh(winner.body.refreshToken)).statusCode).toEqual(400);
  });

  test('a replayed old token racing the legitimate refresh: the stored tokens always end empty', async () => {
    for (let round = 0; round < 3; round += 1) {
      const { user, email, session } = await member(`round${round}`);
      const otherDevice = await loginWith(email);
      const rotated = await rotate(session.refreshToken);
      // The attacker replays the first token while the owner refreshes with the newest one.
      const [replay, legit] = await Promise.all([
        refresh(session.refreshToken),
        refresh(rotated.refreshToken),
      ]);
      expect(replay.statusCode).toEqual(400);
      expect([200, 400]).toContain(legit.statusCode);
      expect(await storedTokens(user._id)).toEqual([]);
      if (legit.statusCode === 200) {
        expect((await refresh(legit.body.refreshToken)).statusCode).toEqual(400);
      }
      expect((await refresh(otherDevice.refreshToken)).statusCode).toEqual(400);
    }
  });
});

describe('reuse of a refresh token that is not stored (E01-REQ-36)', () => {
  test('answers 400 and clears every refresh token of that user, so the newest stops working too', async () => {
    const { user, session, email } = await member();
    const otherDevice = await loginWith(email);
    const rotated = await rotate(session.refreshToken);

    const reuse = await refresh(session.refreshToken);
    expect(reuse.statusCode).toEqual(400);
    expect(reuse.body).toEqual({ status: 'fail', message: 'invalid request' });
    expect(await storedTokens(user._id)).toEqual([]);
    expect((await refresh(rotated.refreshToken)).statusCode).toEqual(400);
    expect((await refresh(otherDevice.refreshToken)).statusCode).toEqual(400);
  });

  test('does not touch another user', async () => {
    const { session } = await member();
    const { user: other, session: otherSession } = await member('other');
    await rotate(session.refreshToken);
    expect((await refresh(session.refreshToken)).statusCode).toEqual(400);
    expect(await storedTokens(other._id)).toEqual([otherSession.refreshToken]);
    await rotate(otherSession.refreshToken);
  });

  test('an old access token still works until it expires (only refresh tokens are cleared)', async () => {
    const { session } = await member();
    await rotate(session.refreshToken);
    expect((await refresh(session.refreshToken)).statusCode).toEqual(400);
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + session.accessToken);
    expect(res.statusCode).toEqual(200);
  });
});

describe('POST /auth/refreshToken refuses what is not a good refresh token', () => {
  test('garbage: 400 with the jwt error text in the sendError shape', async () => {
    const res = await refresh('not-a-token');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'jwt malformed' });
  });

  test('no header, and a header with no token after the scheme word: 400 authentication missing', async () => {
    for (const pending of [
      refresh(),
      request(app).post('/auth/refreshToken').set('Authorization', 'JWT'),
    ]) {
      const res = await pending;
      expect(res.statusCode).toEqual(400);
      expect(res.body).toEqual({ status: 'fail', message: 'authentication missing' });
    }
  });

  test('an access token: 400 invalid signature', async () => {
    const { session } = await member();
    const res = await refresh(session.accessToken);
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'invalid signature' });
  });

  test('a token signed with another secret: 400', async () => {
    const { user } = await member();
    const forged = jwt.sign({ _id: user._id }, 'x'.repeat(64), { jwtid: 'forged' });
    expect((await refresh(forged)).statusCode).toEqual(400);
  });

  test('a token signed correctly but never stored counts as reuse and clears the user', async () => {
    const { user, session } = await member();
    const unstored = jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string, {
      jwtid: 'x',
    });
    expect(await storedTokens(user._id)).toEqual([session.refreshToken]);
    expect((await refresh(unstored)).statusCode).toEqual(400);
    expect(await storedTokens(user._id)).toEqual([]);
    expect((await refresh(session.refreshToken)).statusCode).toEqual(400);
  });

  test('a token of a deleted user: 400', async () => {
    const { user, session } = await member();
    await users().deleteOne({ _id: new mongoose.Types.ObjectId(user._id) });
    expect((await refresh(session.refreshToken)).statusCode).toEqual(400);
  });

  test('an expired refresh token (REFRESH_TOKEN_EXPIRATION 1s): 400 jwt expired', async () => {
    const original = process.env.REFRESH_TOKEN_EXPIRATION;
    process.env.REFRESH_TOKEN_EXPIRATION = '1s';
    let session;
    try {
      session = (await member()).session;
    } finally {
      process.env.REFRESH_TOKEN_EXPIRATION = original;
    }
    await sleep(2100);
    const res = await refresh(session.refreshToken);
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'jwt expired' });
  });

  test('the token is read from the header only (row U8): a refreshToken in the body is ignored', async () => {
    const { session } = await member();
    const res = await request(app)
      .post('/auth/refreshToken')
      .send({ refreshToken: session.refreshToken });
    expect(res.statusCode).toEqual(400);
    expect(res.body.message).toEqual('authentication missing');
  });

  test('a refresh token is not an access token: 403 on a protected route', async () => {
    const { session } = await member();
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + session.refreshToken);
    expect(res.statusCode).toEqual(403);
  });
});

// E01-REQ-37: logout invalidates the given refresh token, sent as `Authorization: JWT <token>`
// (lecture 02 A s43): 200 with an empty body, every failure is a 403.
describe('POST /auth/logout', () => {
  test('answers 200 with no body, and the same refresh token then gets 400 on refresh', async () => {
    const { user, session } = await member();
    const res = await logout(session.refreshToken);
    expect(res.statusCode).toEqual(200);
    expect(res.text).toEqual('');
    expect(await storedTokens(user._id)).toEqual([]);
    const after = await refresh(session.refreshToken);
    expect(after.statusCode).toEqual(400);
    expect(after.body).toEqual({ status: 'fail', message: 'invalid request' });
  });

  test('logs out one device and leaves the user’s other devices signed in', async () => {
    const { user, session, email } = await member();
    const other = await loginWith(email);
    expect((await logout(session.refreshToken)).statusCode).toEqual(200);
    expect(await storedTokens(user._id)).toEqual([other.refreshToken]);
    await rotate(other.refreshToken);
  });

  test('a validly signed token that is not stored counts as reuse: 403 and every refresh token of that user is cleared', async () => {
    const { user, session, email } = await member();
    const other = await loginWith(email);
    expect((await logout(session.refreshToken)).statusCode).toEqual(200);
    const again = await logout(session.refreshToken);
    expect(again.statusCode).toEqual(403);
    expect(again.body).toEqual({ status: 'fail', message: 'invalid request' });
    expect(await storedTokens(user._id)).toEqual([]);
    expect((await refresh(other.refreshToken)).statusCode).toEqual(400);
  });

  test('a signed token that was never stored is reuse too', async () => {
    const { user, session } = await member();
    const unstored = jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string, {
      jwtid: 'never',
    });
    expect((await logout(unstored)).statusCode).toEqual(403);
    expect(await storedTokens(user._id)).toEqual([]);
    expect((await refresh(session.refreshToken)).statusCode).toEqual(400);
  });

  test('needs no access token, only the refresh token in the Authorization header', async () => {
    const { session } = await member();
    const res = await request(app)
      .post('/auth/logout')
      .set('Authorization', 'JWT ' + session.refreshToken);
    expect(res.statusCode).toEqual(200);
  });

  test('garbage, an access token and a token signed with another secret: 403, nothing is cleared', async () => {
    const { user, session } = await member();
    const foreign = jwt.sign({ _id: user._id }, 'y'.repeat(64));
    const messages = ['jwt malformed', 'invalid signature', 'invalid signature'];
    for (const [i, token] of ['not-a-token', session.accessToken, foreign].entries()) {
      const res = await logout(token);
      expect(res.statusCode).toEqual(403);
      expect(res.body).toEqual({ status: 'fail', message: messages[i] });
    }
    expect(await storedTokens(user._id)).toEqual([session.refreshToken]);
  });

  test('a refresh token that expired: 403 jwt expired', async () => {
    const { user } = await member();
    const expired = jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string, {
      expiresIn: -10,
      jwtid: 'old',
    });
    const res = await logout(expired);
    expect(res.statusCode).toEqual(403);
    expect(res.body).toEqual({ status: 'fail', message: 'jwt expired' });
  });

  test('no header, or a header with no token after the scheme word: 403 invalid request', async () => {
    for (const pending of [
      logout(),
      request(app).post('/auth/logout').set('Authorization', 'JWT'),
    ]) {
      const res = await pending;
      expect(res.statusCode).toEqual(403);
      expect(res.body).toEqual({ status: 'fail', message: 'invalid request' });
    }
  });

  test('the token is read from the header only (row U9): a refreshToken in the body is ignored', async () => {
    const { user, session } = await member();
    const res = await request(app)
      .post('/auth/logout')
      .send({ refreshToken: session.refreshToken });
    expect(res.statusCode).toEqual(403);
    expect(await storedTokens(user._id)).toEqual([session.refreshToken]);
  });

  test('the access token of a logged out device keeps working until it expires', async () => {
    const { session } = await member();
    expect((await logout(session.refreshToken)).statusCode).toEqual(200);
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + session.accessToken);
    expect(res.statusCode).toEqual(200);
  });
});
