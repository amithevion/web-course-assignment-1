import express, { Router } from 'express';
import { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { z } from 'zod';
import authenticate, { authorize, isOwnerOrAdmin } from '../../common/auth_middleware';
import { errorHandler } from '../../common/error_handler';
import { validate } from '../../common/validate';
import User from '../../models/user_model';
import appPromise from '../../app';
import { signAccessToken } from '../../services/token_service';

beforeAll(async () => {
  await appPromise;
  await Promise.all([User.init()]);
  await Promise.all([User.deleteMany()]);
});

beforeEach(async () => {
  await Promise.all([User.deleteMany()]);
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

let counter = 0;

async function addUser(
  options: { role?: 'user' | 'admin'; name?: string; email?: string; createdAt?: Date } = {},
) {
  counter += 1;
  const role = options.role ?? 'user';
  const now = options.createdAt ?? new Date();
  const doc = {
    _id: new mongoose.Types.ObjectId(),
    name: options.name ?? `Test User ${counter}`,
    email: (options.email ?? `user-${counter}@example.com`).toLowerCase(),
    password: 'not-a-real-hash',
    role,
    createdAt: now,
    updatedAt: now,
    __v: 0,
  };
  await mongoose.connection.collection('users').insertOne(doc);
  const user = {
    _id: doc._id.toHexString(),
    name: doc.name,
    email: doc.email,
    role,
    createdAt: now.toISOString(),
  };
  return { user, token: signAccessToken(user._id) };
}

function protectedApp() {
  const app = express();
  app.get('/whoami', authenticate, (req, res) => {
    res.json(req.user);
  });
  app.get('/admin-only', authenticate, authorize('admin'), (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/either', authenticate, authorize('user', 'admin'), (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/no-authenticate', authorize('admin'), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

const app = protectedApp();
const objectId = () => new mongoose.Types.ObjectId().toHexString();

function sign(
  payload: object,
  secret: string = process.env.ACCESS_TOKEN_SECRET as string,
  options: jwt.SignOptions = {},
) {
  return jwt.sign(payload, secret, { algorithm: 'HS256', ...options });
}

describe('authenticate (E01-REQ-07, E01-REQ-08)', () => {
  test('sets req.user from the database record for a valid token', async () => {
    const { user, token } = await addUser({ role: 'user' });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toEqual(200);
    expect(res.body).toEqual({ _id: user._id, role: 'user' });
  });

  test.each(['Bearer', 'bearer', 'BEARER'])(
    'E01-REQ-38: accepts the token after %s',
    async (scheme) => {
      const { user, token } = await addUser();
      const res = await request(app).get('/whoami').set('Authorization', `${scheme} ${token}`);
      expect(res.statusCode).toEqual(200);
      expect(res.body).toEqual({ _id: user._id, role: 'user' });
    },
  );

  test('E01-REQ-38: answers 401 for another prefix, no prefix or no token, even when the token is valid', async () => {
    const { token } = await addUser();
    for (const header of [
      `JWT ${token}`,
      `Basic ${token}`,
      `Token ${token}`,
      `x ${token}`,
      token,
      'Bearer',
    ]) {
      const res = await request(app).get('/whoami').set('Authorization', header);
      expect(res.statusCode).toEqual(401);
      expect(res.body).toEqual({ status: 'fail', message: 'Unauthorized' });
    }
  });

  test('reads the role from the database, not from the token', async () => {
    const { user } = await addUser({ role: 'user' });
    const adminClaim = sign({ _id: user._id, role: 'admin' });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${adminClaim}`);
    expect(res.statusCode).toEqual(200);
    expect(res.body.role).toBe('user');
    const denied = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminClaim}`);
    expect(denied.statusCode).toEqual(403);
  });

  test('picks up a role change at once', async () => {
    const { user, token } = await addUser({ role: 'user' });
    await mongoose.connection
      .collection('users')
      .updateOne({ _id: new mongoose.Types.ObjectId(user._id) }, { $set: { role: 'admin' } });
    const res = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toEqual(200);
  });

  test('rejects an admin token at once after the admin was demoted in the database', async () => {
    const { user, token } = await addUser({ role: 'admin' });
    const before = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(before.statusCode).toEqual(200);
    await mongoose.connection
      .collection('users')
      .updateOne({ _id: new mongoose.Types.ObjectId(user._id) }, { $set: { role: 'user' } });
    const after = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(after.statusCode).toEqual(403);
    expect(after.body).toEqual({ status: 'fail', message: 'Only an admin can do this.' });
  });

  test('rejects a missing header with 401 and the message Unauthorized', async () => {
    const res = await request(app).get('/whoami');
    expect(res.statusCode).toEqual(401);
    expect(res.body).toEqual({ status: 'fail', message: 'Unauthorized' });
  });

  test('answers a database error while loading the user with 500 and no details', async () => {
    const { token } = await addUser();
    const find = jest.spyOn(User, 'findById').mockImplementationOnce(() => {
      throw new Error('database down');
    });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    find.mockRestore();
    expect(res.statusCode).toEqual(500);
    expect(res.body).toEqual({ status: 'fail', message: 'Something went wrong. Try again.' });
  });

  test('answers 401 as JSON with WWW-Authenticate, which names invalid_token for a bad token', async () => {
    const none = await request(app).get('/whoami');
    expect(none.headers['content-type']).toMatch(/^application\/json/);
    expect(none.headers['www-authenticate']).toBe('Bearer');
    const bad = await request(app).get('/whoami').set('Authorization', 'Bearer abc');
    expect(bad.headers['content-type']).toMatch(/^application\/json/);
    expect(bad.headers['www-authenticate']).toBe('Bearer error="invalid_token"');
  });

  test.each([['a malformed token', 'Bearer abc', 'jwt malformed']])(
    'rejects %s with 401 and the jwt error text',
    async (_name, header, message) => {
      const res = await request(app).get('/whoami').set('Authorization', header);
      expect(res.statusCode).toEqual(401);
      expect(res.body).toEqual({ status: 'fail', message });
    },
  );

  test('rejects an expired token with 401 jwt expired', async () => {
    const { user } = await addUser();
    const expired = sign({ _id: user._id, exp: Math.floor(Date.now() / 1000) - 60 });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${expired}`);
    expect(res.statusCode).toEqual(401);
    expect(res.body).toEqual({ status: 'fail', message: 'jwt expired' });
  });

  test('rejects a token signed with the wrong secret with 401 invalid signature', async () => {
    const { user } = await addUser();
    const forged = sign({ _id: user._id }, 'another-secret-another-secret-0123456789');
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${forged}`);
    expect(res.statusCode).toEqual(401);
    expect(res.body).toEqual({ status: 'fail', message: 'invalid signature' });
  });

  test('rejects a token signed with the refresh secret (the two kinds stay apart)', async () => {
    const { user } = await addUser();
    const refresh = sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string);
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${refresh}`);
    expect(res.statusCode).toEqual(401);
  });

  test('rejects an unsigned (alg none) token', async () => {
    const { user } = await addUser();
    const none = jwt.sign({ _id: user._id }, '', { algorithm: 'none' });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${none}`);
    expect(res.statusCode).toEqual(401);
  });

  test('rejects a token that is one character off (02 A s50)', async () => {
    const { token } = await addUser();
    const i = token.lastIndexOf('.') + 5;
    const tampered = `${token.slice(0, i)}${token[i] === 'A' ? 'B' : 'A'}${token.slice(i + 1)}`;
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${tampered}`);
    expect(res.status).not.toBe(200);
  });

  test('rejects a token whose user was deleted with 401', async () => {
    const { user, token } = await addUser();
    await mongoose.connection
      .collection('users')
      .deleteOne({ _id: new mongoose.Types.ObjectId(user._id) });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toEqual(401);
    expect(res.body).toEqual({ status: 'fail', message: 'user not found' });
  });

  test('rejects a valid signature whose _id is not an id or has no user', async () => {
    for (const _id of ['not-an-id', objectId()]) {
      const res = await request(app)
        .get('/whoami')
        .set('Authorization', `Bearer ${sign({ _id })}`);
      expect(res.statusCode).toEqual(401);
    }
    const none = await request(app)
      .get('/whoami')
      .set('Authorization', `Bearer ${sign({ role: 'user' })}`);
    expect(none.statusCode).toEqual(401);
    expect(none.body).toEqual({ status: 'fail', message: 'invalid token' });
  });
});

describe('authorize (E01-REQ-09)', () => {
  test('returns 403 FORBIDDEN for a user token on an admin-only route', async () => {
    const { token } = await addUser({ role: 'user' });
    const res = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toEqual(403);
    expect(res.body).toEqual({ status: 'fail', message: 'Only an admin can do this.' });
  });

  test('lets an admin through, and any listed role', async () => {
    const admin = await addUser({ role: 'admin' });
    const user = await addUser({ role: 'user' });
    expect(
      (await request(app).get('/admin-only').set('Authorization', `Bearer ${admin.token}`)).status,
    ).toBe(200);
    expect(
      (await request(app).get('/either').set('Authorization', `Bearer ${user.token}`)).status,
    ).toBe(200);
  });

  test('returns 401 when authenticate did not run first', async () => {
    const res = await request(app).get('/no-authenticate');
    expect(res.statusCode).toEqual(401);
    expect(res.body).toEqual({ status: 'fail', message: 'Unauthorized' });
  });
});

describe('route lines with and without authenticate', () => {
  function routed() {
    const router = Router();
    const handler: RequestHandler = (_req, res) => {
      res.json({ ok: true });
    };
    router.get('/mode-public', handler);
    router.get('/mode-user', authenticate, handler);
    router.get('/mode-admin', authenticate, authorize('admin'), handler);
    const a = express();
    a.use(express.json());
    a.use('/', router);
    a.use(errorHandler);
    return a;
  }
  const modes = routed();

  test('public routes need no token', async () => {
    expect((await request(modes).get('/mode-public')).statusCode).toEqual(200);
  });

  test('user routes return 401 without a token and 200 with one (INV-2)', async () => {
    expect((await request(modes).get('/mode-user')).statusCode).toEqual(401);
    const { token } = await addUser();
    const res = await request(modes).get('/mode-user').set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toEqual(200);
  });

  test('admin routes return 401, then 403 for a user, then 200 for an admin', async () => {
    expect((await request(modes).get('/mode-admin')).statusCode).toEqual(401);
    const user = await addUser();
    const admin = await addUser({ role: 'admin' });
    expect(
      (await request(modes).get('/mode-admin').set('Authorization', `Bearer ${user.token}`)).status,
    ).toBe(403);
    expect(
      (await request(modes).get('/mode-admin').set('Authorization', `Bearer ${admin.token}`))
        .status,
    ).toBe(200);
  });

  test('checks the token before validating input', async () => {
    const router = Router();
    router.post(
      '/order',
      authenticate,
      validate({ body: z.object({ name: z.string() }) }),
      (_req, res) => {
        res.json({});
      },
    );
    const a = express();
    a.use(express.json());
    a.use(router);
    a.use(errorHandler);
    expect((await request(a).post('/order').send({})).statusCode).toEqual(401);
  });
});

describe('isOwnerOrAdmin', () => {
  const ownerId = objectId();

  test('allows the owner', () => {
    expect(isOwnerOrAdmin({ _id: ownerId, role: 'user' }, ownerId)).toBe(true);
  });

  test('allows an admin who is not the owner', () => {
    expect(isOwnerOrAdmin({ _id: objectId(), role: 'admin' }, ownerId)).toBe(true);
  });

  test('refuses anyone else; the handler answers 403 with its own message (row E2: no throwing assert)', () => {
    expect(isOwnerOrAdmin({ _id: objectId(), role: 'user' }, ownerId)).toBe(false);
  });
});
