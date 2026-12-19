import type { Express } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import appPromise from '../app';
import User from '../models/user_model';

// Lecture 02 A s46 to s54: the member registers in `beforeAll`, logs in in `beforeEach` and sends
// `Authorization: JWT <token>`. The first `describe` reads the profile of that member; the second
// checks the edge paths of the token on a real route. A test that needs a member of its own
// registers one with a new email.

const userEmail = 'test@test.com';
const userPassword = 'Secret123';
const ME = '/users/me';
let app: Express;
let accessToken = '';
let userId = '';
let counter = 0;

beforeAll(async () => {
  app = await appPromise;
  await User.init();
  await User.deleteMany();
  const res = await request(app)
    .post('/auth/register')
    .send({ name: 'Dana Levi', email: userEmail, password: userPassword });
  userId = res.body._id;
});

async function loginUser() {
  const response = await request(app)
    .post('/auth/login')
    .send({ email: userEmail, password: userPassword });
  accessToken = response.body.accessToken;
}

beforeEach(async () => {
  await loginUser();
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

const users = () => mongoose.connection.collection('users');

/** Registers a member with a new email and logs in; returns the user document and the tokens. */
async function newMember() {
  counter += 1;
  const email = `member${counter}@example.com`;
  const registered = await request(app)
    .post('/auth/register')
    .send({ name: 'Member', email, password: userPassword });
  expect(registered.statusCode).toEqual(200);
  const login = await request(app).post('/auth/login').send({ email, password: userPassword });
  expect(login.statusCode).toEqual(200);
  return {
    user: registered.body as { _id: string },
    email,
    accessToken: login.body.accessToken as string,
    refreshToken: login.body.refreshToken as string,
  };
}

describe('GET /users/me (E01-REQ-06)', () => {
  test('returns 200 with the caller user document and no password', async () => {
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + accessToken);
    expect(res.statusCode).toEqual(200);
    expect(res.body).toMatchObject({
      _id: userId,
      name: 'Dana Levi',
      email: userEmail,
      role: 'user',
    });
    expect(JSON.stringify(res.body)).not.toContain('password');
    expect(JSON.stringify(res.body)).not.toContain('$2');
  });

  test('works for the access token returned by login after register', async () => {
    counter += 1;
    const body = {
      name: 'Dana Levi',
      email: `fresh${counter}@example.com`,
      password: userPassword,
    };
    const register = await request(app).post('/auth/register').send(body);
    expect(register.statusCode).toEqual(200);
    const login = await request(app)
      .post('/auth/login')
      .send({ email: body.email, password: body.password });
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + login.body.accessToken);
    expect(res.statusCode).toEqual(200);
    // Logging in saves the refresh token, and every save of a user moves `__v` (optimisticConcurrency).
    expect(res.body).toEqual({ ...register.body, __v: 1 });
  });

  test('returns the admin role for an admin', async () => {
    const member = await newMember();
    await users().updateOne(
      { _id: new mongoose.Types.ObjectId(member.user._id) },
      { $set: { role: 'admin' } },
    );
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + member.accessToken);
    expect(res.statusCode).toEqual(200);
    expect(res.body.role).toEqual('admin');
  });

  test('shows the role stored in the database, not the one in the token', async () => {
    const member = await newMember();
    const _id = new mongoose.Types.ObjectId(member.user._id);
    await users().updateOne({ _id }, { $set: { role: 'admin' } });
    const asAdmin = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + member.accessToken);
    expect(asAdmin.body.role).toEqual('admin');
    await users().updateOne({ _id }, { $set: { role: 'user' } });
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + member.accessToken);
    expect(res.statusCode).toEqual(200);
    expect(res.body.role).toEqual('user');
  });
});

describe('GET /users/me edge paths (E01-REQ-19, INV-2, INV-6)', () => {
  test('returns 401 Unauthorized without a token', async () => {
    const res = await request(app).get(ME);
    expect(res.statusCode).toEqual(401);
    expect(res.text).toEqual('Unauthorized');
  });

  test.each([
    ['a malformed token', 'JWT abc', 'jwt malformed'],
    ['a header whose second word is not a token', 'Basic abc', 'jwt malformed'],
  ])('returns 403 for %s', async (_name, header, message) => {
    const res = await request(app).get(ME).set('Authorization', header);
    expect(res.statusCode).toEqual(403);
    expect(res.text).toEqual(message);
  });

  test('returns 403 for a token signed with the wrong secret', async () => {
    const forged = jwt.sign({ _id: userId }, 'x'.repeat(40), { algorithm: 'HS256' });
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + forged);
    expect(res.statusCode).toEqual(403);
    expect(res.text).toEqual('invalid signature');
  });

  test('returns 403 jwt expired for an expired token', async () => {
    const expired = jwt.sign(
      { _id: userId, exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.ACCESS_TOKEN_SECRET as string,
      { algorithm: 'HS256' },
    );
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + expired);
    expect(res.statusCode).toEqual(403);
    expect(res.text).toEqual('jwt expired');
  });

  test('returns 403 when the user was deleted after the token was issued', async () => {
    const member = await newMember();
    await users().deleteOne({ _id: new mongoose.Types.ObjectId(member.user._id) });
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + member.accessToken);
    expect(res.statusCode).toEqual(403);
  });

  test.each(['JWT', 'Bearer'])(
    'E01-REQ-38: `%s <accessToken>` returns 200 with the profile',
    async (scheme) => {
      const res = await request(app).get(ME).set('Authorization', `${scheme} ${accessToken}`);
      expect(res.statusCode).toEqual(200);
      expect(res.body._id).toEqual(userId);
    },
  );

  test('INV-8: never shows a stored refresh token or the password hash', async () => {
    const member = await newMember();
    const second = await request(app)
      .post('/auth/login')
      .send({ email: member.email, password: userPassword });
    expect(second.statusCode).toEqual(200);
    const res = await request(app)
      .get(ME)
      .set('Authorization', 'JWT ' + second.body.accessToken);
    expect(Object.keys(res.body).sort()).toEqual(
      ['__v', '_id', 'createdAt', 'email', 'name', 'role', 'updatedAt'].sort(),
    );
    expect(JSON.stringify(res.body)).not.toContain(member.refreshToken);
  });
});
