import express, { Router } from 'express';
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { z } from 'zod';
import authenticate, { authorize, isOwnerOrAdmin } from '../../common/auth_middleware';
import { errorHandler } from '../../common/error_handler';
import { validate } from '../../common/validate';
import User from '../../models/user_model';
import { createUser, setupTestDb } from '../helpers';

setupTestDb();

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
  it('sets req.user from the database record for a valid token', async () => {
    const { user, token } = await createUser({ role: 'user' });
    const res = await request(app).get('/whoami').set('Authorization', `JWT ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ _id: user._id, role: 'user' });
  });

  it.each(['JWT', 'Bearer', 'jwt', 'bearer', 'Basic', 'Token'])(
    'E01-REQ-38: takes the second word of the header whatever the scheme word is (%s, as the slide does)',
    async (scheme) => {
      const { user, token } = await createUser();
      const res = await request(app).get('/whoami').set('Authorization', `${scheme} ${token}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ _id: user._id, role: 'user' });
    },
  );

  it('E01-REQ-38: answers 401 for a header with no second word, and rejects a token alone', async () => {
    const { token } = await createUser();
    for (const header of ['JWT', 'JWT ', token]) {
      const res = await request(app).get('/whoami').set('Authorization', header);
      expect(res.status).toBe(401);
      expect(res.text).toBe('Unauthorized');
    }
  });

  it('reads the role from the database, not from the token', async () => {
    const { user } = await createUser({ role: 'user' });
    const adminClaim = sign({ _id: user._id, role: 'admin' });
    const res = await request(app).get('/whoami').set('Authorization', `JWT ${adminClaim}`);
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('user');
    const denied = await request(app).get('/admin-only').set('Authorization', `JWT ${adminClaim}`);
    expect(denied.status).toBe(403);
  });

  it('picks up a role change at once', async () => {
    const { user, token } = await createUser({ role: 'user' });
    await mongoose.connection
      .collection('users')
      .updateOne({ _id: new mongoose.Types.ObjectId(user._id) }, { $set: { role: 'admin' } });
    const res = await request(app).get('/admin-only').set('Authorization', `JWT ${token}`);
    expect(res.status).toBe(200);
  });

  it('rejects an admin token at once after the admin was demoted in the database', async () => {
    const { user, token } = await createUser({ role: 'admin' });
    const before = await request(app).get('/admin-only').set('Authorization', `JWT ${token}`);
    expect(before.status).toBe(200);
    await mongoose.connection
      .collection('users')
      .updateOne({ _id: new mongoose.Types.ObjectId(user._id) }, { $set: { role: 'user' } });
    const after = await request(app).get('/admin-only').set('Authorization', `JWT ${token}`);
    expect(after.status).toBe(403);
    expect(after.body).toEqual({ status: 'fail', message: 'Only an admin can do this.' });
  });

  it('rejects a missing header with 401 and the plain text Unauthorized (02 A s29)', async () => {
    const res = await request(app).get('/whoami');
    expect(res.status).toBe(401);
    expect(res.text).toBe('Unauthorized');
  });

  it('answers a database error while loading the user with 400 and its text', async () => {
    const { token } = await createUser();
    const find = jest.spyOn(User, 'findById').mockImplementationOnce(() => {
      throw new Error('database down');
    });
    const res = await request(app).get('/whoami').set('Authorization', `JWT ${token}`);
    find.mockRestore();
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'fail', message: 'database down' });
  });

  it('answers in the content types the Swagger document names: 401 text/plain, 403 text/html', async () => {
    const none = await request(app).get('/whoami');
    expect(none.headers['content-type']).toMatch(/^text\/plain/);
    const bad = await request(app).get('/whoami').set('Authorization', 'JWT abc');
    expect(bad.headers['content-type']).toMatch(/^text\/html/);
  });

  it.each([
    ['a malformed token', 'JWT abc', 'jwt malformed'],
    ['a header whose second word is not a token', 'Basic abc', 'jwt malformed'],
  ])('rejects %s with 403 and the jwt error text', async (_name, header, message) => {
    const res = await request(app).get('/whoami').set('Authorization', header);
    expect(res.status).toBe(403);
    expect(res.text).toBe(message);
  });

  it('rejects an expired token with 403 jwt expired', async () => {
    const { user } = await createUser();
    const expired = sign({ _id: user._id, exp: Math.floor(Date.now() / 1000) - 60 });
    const res = await request(app).get('/whoami').set('Authorization', `JWT ${expired}`);
    expect(res.status).toBe(403);
    expect(res.text).toBe('jwt expired');
  });

  it('rejects a token signed with the wrong secret with 403 invalid signature', async () => {
    const { user } = await createUser();
    const forged = sign({ _id: user._id }, 'another-secret-another-secret-0123456789');
    const res = await request(app).get('/whoami').set('Authorization', `JWT ${forged}`);
    expect(res.status).toBe(403);
    expect(res.text).toBe('invalid signature');
  });

  it('rejects a token signed with the refresh secret (the two kinds stay apart)', async () => {
    const { user } = await createUser();
    const refresh = sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string);
    const res = await request(app).get('/whoami').set('Authorization', `JWT ${refresh}`);
    expect(res.status).toBe(403);
  });

  it('rejects an unsigned (alg none) token', async () => {
    const { user } = await createUser();
    const none = jwt.sign({ _id: user._id }, '', { algorithm: 'none' });
    const res = await request(app).get('/whoami').set('Authorization', `JWT ${none}`);
    expect(res.status).toBe(403);
  });

  it('rejects a token that is one character off (02 A s50)', async () => {
    const { token } = await createUser();
    const i = token.lastIndexOf('.') + 5;
    const tampered = `${token.slice(0, i)}${token[i] === 'A' ? 'B' : 'A'}${token.slice(i + 1)}`;
    const res = await request(app).get('/whoami').set('Authorization', `JWT ${tampered}`);
    expect(res.status).not.toBe(200);
  });

  it('rejects a token whose user was deleted with 403', async () => {
    const { user, token } = await createUser();
    await mongoose.connection
      .collection('users')
      .deleteOne({ _id: new mongoose.Types.ObjectId(user._id) });
    const res = await request(app).get('/whoami').set('Authorization', `JWT ${token}`);
    expect(res.status).toBe(403);
    expect(res.text).toBe('user not found');
  });

  it('rejects a valid signature whose _id is not an id or has no user', async () => {
    for (const _id of ['not-an-id', objectId()]) {
      const res = await request(app)
        .get('/whoami')
        .set('Authorization', `JWT ${sign({ _id })}`);
      expect(res.status).toBe(403);
    }
    const none = await request(app)
      .get('/whoami')
      .set('Authorization', `JWT ${sign({ role: 'user' })}`);
    expect(none.status).toBe(403);
    expect(none.text).toBe('invalid token');
  });
});

describe('authorize (E01-REQ-09)', () => {
  it('returns 403 FORBIDDEN for a user token on an admin-only route', async () => {
    const { token } = await createUser({ role: 'user' });
    const res = await request(app).get('/admin-only').set('Authorization', `JWT ${token}`);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ status: 'fail', message: 'Only an admin can do this.' });
  });

  it('lets an admin through, and any listed role', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser({ role: 'user' });
    expect(
      (await request(app).get('/admin-only').set('Authorization', `JWT ${admin.token}`)).status,
    ).toBe(200);
    expect(
      (await request(app).get('/either').set('Authorization', `JWT ${user.token}`)).status,
    ).toBe(200);
  });

  it('returns 401 when authenticate did not run first', async () => {
    const res = await request(app).get('/no-authenticate');
    expect(res.status).toBe(401);
    expect(res.text).toBe('Unauthorized');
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

  it('public routes need no token', async () => {
    expect((await request(modes).get('/mode-public')).status).toBe(200);
  });

  it('user routes return 401 without a token and 200 with one (INV-2)', async () => {
    expect((await request(modes).get('/mode-user')).status).toBe(401);
    const { token } = await createUser();
    const res = await request(modes).get('/mode-user').set('Authorization', `JWT ${token}`);
    expect(res.status).toBe(200);
  });

  it('admin routes return 401, then 403 for a user, then 200 for an admin', async () => {
    expect((await request(modes).get('/mode-admin')).status).toBe(401);
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    expect(
      (await request(modes).get('/mode-admin').set('Authorization', `JWT ${user.token}`)).status,
    ).toBe(403);
    expect(
      (await request(modes).get('/mode-admin').set('Authorization', `JWT ${admin.token}`)).status,
    ).toBe(200);
  });

  it('checks the token before validating input', async () => {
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
    expect((await request(a).post('/order').send({})).status).toBe(401);
  });
});

describe('isOwnerOrAdmin', () => {
  const ownerId = objectId();

  it('allows the owner', () => {
    expect(isOwnerOrAdmin({ _id: ownerId, role: 'user' }, ownerId)).toBe(true);
  });

  it('allows an admin who is not the owner', () => {
    expect(isOwnerOrAdmin({ _id: objectId(), role: 'admin' }, ownerId)).toBe(true);
  });

  it('refuses anyone else; the handler answers 403 with its own message (row E2: no throwing assert)', () => {
    expect(isOwnerOrAdmin({ _id: objectId(), role: 'user' }, ownerId)).toBe(false);
  });
});
