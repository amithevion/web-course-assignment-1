import express, { Router } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { z } from 'zod';
import { assertOwnerOrAdmin } from '../../middleware/auth_middleware';
import { defineRoute } from '../../common/define_route';
import { authenticate } from '../../middleware/auth_middleware';
import { authorize } from '../../middleware/auth_middleware';
import { errorHandler } from '../../middleware/error_handler';
import { config } from '../../config/env';
import { ForbiddenError } from '../../common/errors';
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
  secret: string = config.TOKEN_SECRET,
  options: jwt.SignOptions = {},
) {
  return jwt.sign(payload, secret, { algorithm: 'HS256', ...options });
}

describe('authenticate (E01-REQ-07, E01-REQ-08)', () => {
  it('sets req.user from the database record for a valid token', async () => {
    const { user, token } = await createUser({ role: 'user' });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: user.id, role: 'user' });
  });

  it.each(['JWT', 'Bearer', 'jwt', 'bearer'])(
    'E01-REQ-38: accepts the %s scheme',
    async (scheme) => {
      const { user, token } = await createUser();
      const res = await request(app).get('/whoami').set('Authorization', `${scheme} ${token}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ id: user.id, role: 'user' });
    },
  );

  it.each([
    ['Basic', 'Basic'],
    ['Token', 'Token'],
    ['an empty scheme', ''],
  ])('E01-REQ-38: rejects %s with the same valid token', async (_name, scheme) => {
    const { token } = await createUser();
    const res = await request(app).get('/whoami').set('Authorization', `${scheme} ${token}`.trim());
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHORIZED', message: 'Log in to do this.' } });
  });

  it('E01-REQ-38: rejects JWT with no token, and a token with extra words', async () => {
    const { token } = await createUser();
    for (const header of ['JWT', 'JWT ', `JWT ${token} extra`, `Bearer JWT ${token}`]) {
      const res = await request(app).get('/whoami').set('Authorization', header);
      expect(res.status).toBe(401);
    }
  });

  it('accepts a lowercase bearer scheme', async () => {
    const { token } = await createUser();
    const res = await request(app).get('/whoami').set('Authorization', `bearer ${token}`);
    expect(res.status).toBe(200);
  });

  it('reads the role from the database, not from the token', async () => {
    const { user } = await createUser({ role: 'user' });
    const adminClaim = sign({ sub: user.id, role: 'admin' });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${adminClaim}`);
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('user');
    const denied = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminClaim}`);
    expect(denied.status).toBe(403);
  });

  it('picks up a role change at once', async () => {
    const { user, token } = await createUser({ role: 'user' });
    await mongoose.connection
      .collection('users')
      .updateOne({ _id: new mongoose.Types.ObjectId(user.id) }, { $set: { role: 'admin' } });
    const res = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });

  it('rejects an admin token at once after the admin was demoted in the database', async () => {
    const { user, token } = await createUser({ role: 'admin' });
    const before = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(before.status).toBe(200);
    await mongoose.connection
      .collection('users')
      .updateOne({ _id: new mongoose.Types.ObjectId(user.id) }, { $set: { role: 'user' } });
    const after = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(after.status).toBe(403);
    expect(after.body.error.code).toBe('FORBIDDEN');
  });

  const expected401 = (body: unknown, message: string) =>
    expect(body).toEqual({ error: { code: 'UNAUTHORIZED', message } });

  it('rejects a missing header with 401 UNAUTHORIZED', async () => {
    const res = await request(app).get('/whoami');
    expect(res.status).toBe(401);
    expected401(res.body, 'Log in to do this.');
  });

  it.each([
    ['a non-bearer scheme', 'Basic abc'],
    ['a bearer header with no token', 'Bearer'],
    ['a malformed token', 'Bearer abc'],
  ])('rejects %s with 401', async (_name, header) => {
    const res = await request(app).get('/whoami').set('Authorization', header);
    expect(res.status).toBe(401);
    expected401(res.body, 'Log in to do this.');
  });

  it('rejects an expired token with the session-expired message', async () => {
    const { user } = await createUser();
    const expired = sign({ sub: user.id, role: 'user', exp: Math.floor(Date.now() / 1000) - 60 });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expected401(res.body, 'Your session has expired. Log in again.');
  });

  it('rejects a token signed with the wrong secret', async () => {
    const { user } = await createUser();
    const forged = sign({ sub: user.id, role: 'user' }, 'another-secret-another-secret-0123456789');
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
    expected401(res.body, 'Log in to do this.');
  });

  it('rejects an unsigned (alg none) token', async () => {
    const { user } = await createUser();
    const none = jwt.sign({ sub: user.id, role: 'user' }, '', { algorithm: 'none' });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${none}`);
    expect(res.status).toBe(401);
  });

  it('rejects a token whose user was deleted', async () => {
    const { user, token } = await createUser();
    await mongoose.connection
      .collection('users')
      .deleteOne({ _id: new mongoose.Types.ObjectId(user.id) });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
    expected401(res.body, 'Log in to do this.');
  });

  it('rejects a valid signature whose sub is not an id or has no user', async () => {
    for (const sub of ['not-an-id', objectId()]) {
      const res = await request(app)
        .get('/whoami')
        .set('Authorization', `Bearer ${sign({ sub, role: 'user' })}`);
      expect(res.status).toBe(401);
    }
    const noSub = await request(app)
      .get('/whoami')
      .set('Authorization', `Bearer ${sign({ role: 'user' })}`);
    expect(noSub.status).toBe(401);
  });
});

describe('authorize (E01-REQ-09)', () => {
  it('returns 403 FORBIDDEN for a user token on an admin-only route', async () => {
    const { token } = await createUser({ role: 'user' });
    const res = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(res.body.error.message).toBe('Only an admin can do this.');
  });

  it('lets an admin through, and any listed role', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser({ role: 'user' });
    expect(
      (await request(app).get('/admin-only').set('Authorization', `Bearer ${admin.token}`)).status,
    ).toBe(200);
    expect(
      (await request(app).get('/either').set('Authorization', `Bearer ${user.token}`)).status,
    ).toBe(200);
  });

  it('returns 401 when authenticate did not run first', async () => {
    const res = await request(app).get('/no-authenticate');
    expect(res.status).toBe(401);
  });
});

describe('defineRoute auth modes', () => {
  function routed() {
    const router = Router();
    const ok = { description: 'ok', schema: z.object({ ok: z.boolean() }), example: { ok: true } };
    for (const auth of ['public', 'user', 'admin'] as const) {
      defineRoute(router, {
        method: 'get',
        path: `/mode-${auth}`,
        summary: `Mode ${auth}`,
        tags: ['Test'],
        auth,
        responses: { 200: ok },
        handler: (_req, res) => {
          res.json({ ok: true });
        },
      });
    }
    const a = express();
    a.use(express.json());
    a.use('/api/v1', router);
    a.use(errorHandler);
    return a;
  }
  const modes = routed();

  it('public routes need no token', async () => {
    expect((await request(modes).get('/api/v1/mode-public')).status).toBe(200);
  });

  it('user routes return 401 without a token and 200 with one (INV-2)', async () => {
    expect((await request(modes).get('/api/v1/mode-user')).status).toBe(401);
    const { token } = await createUser();
    const res = await request(modes)
      .get('/api/v1/mode-user')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });

  it('admin routes return 401, then 403 for a user, then 200 for an admin', async () => {
    expect((await request(modes).get('/api/v1/mode-admin')).status).toBe(401);
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    expect(
      (await request(modes).get('/api/v1/mode-admin').set('Authorization', `Bearer ${user.token}`))
        .status,
    ).toBe(403);
    expect(
      (await request(modes).get('/api/v1/mode-admin').set('Authorization', `Bearer ${admin.token}`))
        .status,
    ).toBe(200);
  });

  it('checks the token before validating input', async () => {
    const router = Router();
    defineRoute(router, {
      method: 'post',
      path: '/order',
      summary: 'Order',
      tags: ['Test'],
      auth: 'user',
      request: { body: z.object({ name: z.string() }) },
      responses: { 200: { description: 'ok', schema: z.object({}), example: {} } },
      handler: (_req, res) => {
        res.json({});
      },
    });
    const a = express();
    a.use(express.json());
    a.use(router);
    a.use(errorHandler);
    expect((await request(a).post('/order').send({})).status).toBe(401);
  });
});

describe('assertOwnerOrAdmin', () => {
  const ownerId = objectId();

  it('allows the owner', () => {
    expect(() => assertOwnerOrAdmin({ id: ownerId, role: 'user' }, ownerId, 'No.')).not.toThrow();
  });

  it('allows an admin who is not the owner', () => {
    expect(() =>
      assertOwnerOrAdmin({ id: objectId(), role: 'admin' }, ownerId, 'No.'),
    ).not.toThrow();
  });

  it('throws ForbiddenError with the given message for anyone else', () => {
    expect(() =>
      assertOwnerOrAdmin({ id: objectId(), role: 'user' }, ownerId, 'Not yours.'),
    ).toThrow(ForbiddenError);
    expect(() =>
      assertOwnerOrAdmin({ id: objectId(), role: 'user' }, ownerId, 'Not yours.'),
    ).toThrow('Not yours.');
  });
});
