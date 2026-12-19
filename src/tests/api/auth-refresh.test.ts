import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { TokenPairSchema } from '../../schemas/auth_schemas';
import User from '../../models/user_model';
import {
  api,
  createUser,
  jwtHeader,
  loginAs,
  logout,
  refresh,
  setupTestDb,
  storedRefreshTokens,
} from '../helpers';

// Lecture 02 A: short-lived access tokens; a refresh token gets a new pair and is single use
// (rotation); the user stores its valid refresh tokens in an array; reuse of one that is not
// stored clears them all.

setupTestDb();

const ME = '/users/me';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function member() {
  const { user, password } = await createUser({ email: 'dana@example.com' });
  return { user, session: await loginAs(user.email, password), password };
}

describe('POST /auth/login hands out a pair (E01-REQ-33, E01-REQ-34)', () => {
  it('returns accessToken and refreshToken, and stores the refresh token', async () => {
    const { user, password } = await createUser();
    const res = await api().post('/auth/login').send({ email: user.email, password });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['accessToken', 'refreshToken']);
    const access = jwt.verify(
      res.body.accessToken,
      process.env.ACCESS_TOKEN_SECRET as string,
    ) as jwt.JwtPayload;
    expect(access).toMatchObject({ _id: user._id });
    expect(access).not.toHaveProperty('sub');
    expect(access).not.toHaveProperty('role');
    expect(access.exp! - access.iat!).toBe(15 * 60);
    const refreshPayload = jwt.verify(
      res.body.refreshToken,
      process.env.REFRESH_TOKEN_SECRET as string,
    ) as jwt.JwtPayload;
    expect(refreshPayload._id).toBe(user._id);
    expect(refreshPayload.exp! - refreshPayload.iat!).toBe(7 * 24 * 60 * 60);
    expect(await storedRefreshTokens(user._id)).toEqual([res.body.refreshToken]);
  });

  it('keeps the two kinds of token apart: each verifies only with its own secret', async () => {
    const { session } = await member();
    expect(() =>
      jwt.verify(session.accessToken, process.env.REFRESH_TOKEN_SECRET as string),
    ).toThrow();
    expect(() =>
      jwt.verify(session.refreshToken, process.env.ACCESS_TOKEN_SECRET as string),
    ).toThrow();
  });

  it('gives every refresh token a unique id, so two logins in one second differ and both are stored', async () => {
    const { user, password } = await createUser();
    const [a, b] = await Promise.all([
      loginAs(user.email, password),
      loginAs(user.email, password),
    ]);
    expect(a.refreshToken).not.toBe(b.refreshToken);
    expect(jwt.decode(a.refreshToken)).toMatchObject({ jti: expect.any(String) });
    expect((jwt.decode(a.refreshToken) as jwt.JwtPayload).jti).not.toBe(
      (jwt.decode(b.refreshToken) as jwt.JwtPayload).jti,
    );
    expect((await storedRefreshTokens(user._id)).sort()).toEqual(
      [a.refreshToken, b.refreshToken].sort(),
    );
  });
});

describe('the stored refresh tokens stay bounded', () => {
  it('twelve logins keep the newest ten; the two oldest devices must log in again', async () => {
    const { user, password } = await createUser({ email: 'many@example.com' });
    const sessions = [];
    for (let i = 0; i < 12; i += 1) sessions.push(await loginAs(user.email, password));
    const stored = await storedRefreshTokens(user._id);
    expect(stored).toEqual(sessions.slice(2).map((session) => session.refreshToken));
    expect((await refresh(sessions[11]!.refreshToken)).status).toBe(200);
    expect((await refresh(sessions[0]!.refreshToken)).status).toBe(400);
  });

  it('a login drops an expired refresh token that was stored earlier', async () => {
    const { user, password } = await createUser({ email: 'stale@example.com' });
    const stale = jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string, {
      expiresIn: -120,
      jwtid: 'stale',
    });
    await mongoose.connection
      .collection('users')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(user._id) },
        { $set: { refresh_tokens: [stale] } },
      );
    const session = await loginAs(user.email, password);
    expect(await storedRefreshTokens(user._id)).toEqual([session.refreshToken]);
  });
});

describe('POST /auth/refreshToken rotates the pair (E01-REQ-35)', () => {
  it('returns 200 with a new pair that works, and the old refresh token stops working', async () => {
    const { user, session } = await member();
    const res = await refresh(session.refreshToken);
    expect(res.status).toBe(200);
    expect(() => TokenPairSchema.parse(res.body)).not.toThrow();
    expect(Object.keys(res.body).sort()).toEqual(['accessToken', 'refreshToken']);
    expect(res.body.refreshToken).not.toBe(session.refreshToken);
    const me = await api().get(ME).set(jwtHeader(res.body.accessToken));
    expect(me.status).toBe(200);
    expect(me.body._id).toBe(user._id);
    expect(await storedRefreshTokens(user._id)).toEqual([res.body.refreshToken]);
    const again = await refresh(session.refreshToken);
    expect(again.status).toBe(400);
    expect(again.body).toEqual({ status: 'fail', message: 'invalid request' });
  });

  it('replaces the old refresh token in place (s41): the new one takes its index, the others stay', async () => {
    const { user, session, password } = await member();
    const second = await loginAs(user.email, password);
    const third = await loginAs(user.email, password);
    const res = await refresh(second.refreshToken).expect(200);
    expect(await storedRefreshTokens(user._id)).toEqual([
      session.refreshToken,
      res.body.refreshToken,
      third.refreshToken,
    ]);
  });

  it('a device that logged in first but refreshed recently survives the eleventh login; the token with the oldest iat is dropped and its refresh counts as reuse', async () => {
    const { user, password } = await member();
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
    await mongoose.connection
      .collection('users')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(user._id) },
        { $set: { refresh_tokens: [first, ...others] } },
      );
    // The first device refreshes: its new token takes index 0.
    const rotated = (await refresh(first).expect(200)).body;
    expect((await storedRefreshTokens(user._id))[0]).toBe(rotated.refreshToken);
    const eleventh = await loginAs(user.email, password);
    const stored = await storedRefreshTokens(user._id);
    expect(stored).toHaveLength(10);
    expect(stored).toContain(rotated.refreshToken);
    expect(stored).toContain(eleventh.refreshToken);
    expect(stored).not.toContain(others[0]);
    expect(stored).toEqual([rotated.refreshToken, ...others.slice(1), eleventh.refreshToken]);
    // The first device is still signed in; the device that was cut signs everyone out.
    const stillIn = await refresh(rotated.refreshToken).expect(200);
    expect(await storedRefreshTokens(user._id)).toHaveLength(10);
    expect((await refresh(others[0]!)).status).toBe(400);
    expect(await storedRefreshTokens(user._id)).toEqual([]);
    expect((await refresh(stillIn.body.refreshToken)).status).toBe(400);
  });

  it('a refresh drops stored refresh tokens that expired more than a minute ago', async () => {
    const { user, session } = await member();
    const stale = jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string, {
      expiresIn: -120,
      jwtid: 'stale',
    });
    await mongoose.connection
      .collection('users')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(user._id) },
        { $set: { refresh_tokens: [stale, session.refreshToken] } },
      );
    const res = await refresh(session.refreshToken).expect(200);
    expect(await storedRefreshTokens(user._id)).toEqual([res.body.refreshToken]);
  });

  it("login, refresh and logout leave the user's updatedAt unchanged (saved with timestamps off)", async () => {
    const { user, password } = await createUser({
      email: 'stamp@example.com',
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    const updatedAt = async () => (await User.findById(user._id).lean())!.updatedAt.toISOString();
    expect(await updatedAt()).toBe('2026-01-01T00:00:00.000Z');
    const session = await loginAs(user.email, password);
    expect(await updatedAt()).toBe('2026-01-01T00:00:00.000Z');
    const rotated = (await refresh(session.refreshToken).expect(200)).body;
    expect(await updatedAt()).toBe('2026-01-01T00:00:00.000Z');
    await logout(rotated.refreshToken).expect(200);
    expect(await updatedAt()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('a database error answers 400 in the sendError shape and rotates nothing', async () => {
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
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'fail', message: 'database down' });
    expect(await storedRefreshTokens(user._id)).toEqual([session.refreshToken]);
    expect((await refresh(session.refreshToken)).status).toBe(200);
  });

  it('can be repeated: each new refresh token is good once', async () => {
    const { user, session } = await member();
    let token = session.refreshToken;
    for (let i = 0; i < 3; i += 1) {
      const res = await refresh(token);
      expect(res.status).toBe(200);
      token = res.body.refreshToken;
    }
    expect(await storedRefreshTokens(user._id)).toEqual([token]);
  });

  it('leaves the refresh tokens of the same user on other devices alone', async () => {
    const { user, session, password } = await member();
    const other = await loginAs(user.email, password);
    await refresh(session.refreshToken).expect(200);
    const stored = await storedRefreshTokens(user._id);
    expect(stored).toHaveLength(2);
    expect(stored).toContain(other.refreshToken);
    await refresh(other.refreshToken).expect(200);
  });

  it('puts only the user id into the new access token and the role is read when it is used', async () => {
    // Row U3: the claims are `{ _id }`; `authenticate` reads the role from the database.
    const { user, session } = await member();
    await mongoose.connection
      .collection('users')
      .updateOne({ _id: new mongoose.Types.ObjectId(user._id) }, { $set: { role: 'admin' } });
    const res = await refresh(session.refreshToken).expect(200);
    const claims = jwt.decode(res.body.accessToken) as jwt.JwtPayload;
    expect(claims._id).toBe(user._id);
    expect(claims).not.toHaveProperty('role');
    const me = await api().get(ME).set(jwtHeader(res.body.accessToken)).expect(200);
    expect(me.body.role).toBe('admin');
  });

  it('five refreshes with the same token at once: exactly one 200, four 400, and the reuse leaves no token stored', async () => {
    const { user, session } = await member();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => refresh(session.refreshToken)),
    );
    const statuses = results.map((res) => res.status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    expect(statuses.filter((status) => status === 400)).toHaveLength(4);
    // A loser only sees the token gone after the winner's write, and clears after that, so the
    // end state is always the same: the winner's new token was cleared with the rest.
    expect(await storedRefreshTokens(user._id)).toEqual([]);
    const winner = results.find((res) => res.status === 200)!;
    expect((await refresh(winner.body.refreshToken)).status).toBe(400);
  });

  it('a replayed old token racing the legitimate refresh: the stored tokens always end empty', async () => {
    for (let round = 0; round < 3; round += 1) {
      const { user, password } = await createUser({ email: `round${round}@example.com` });
      const session = await loginAs(user.email, password);
      const otherDevice = await loginAs(user.email, password);
      const rotated = (await refresh(session.refreshToken).expect(200)).body;
      // The attacker replays the first token while the owner refreshes with the newest one.
      const [replay, legit] = await Promise.all([
        refresh(session.refreshToken),
        refresh(rotated.refreshToken),
      ]);
      expect(replay.status).toBe(400);
      expect([200, 400]).toContain(legit.status);
      expect(await storedRefreshTokens(user._id)).toEqual([]);
      if (legit.status === 200) {
        expect((await refresh(legit.body.refreshToken)).status).toBe(400);
      }
      expect((await refresh(otherDevice.refreshToken)).status).toBe(400);
    }
  });
});

describe('reuse of a refresh token that is not stored (E01-REQ-36)', () => {
  it('answers 400 and clears every refresh token of that user, so the newest stops working too', async () => {
    const { user, session, password } = await member();
    const otherDevice = await loginAs(user.email, password);
    const rotated = (await refresh(session.refreshToken).expect(200)).body;

    const reuse = await refresh(session.refreshToken);
    expect(reuse.status).toBe(400);
    expect(reuse.body).toEqual({ status: 'fail', message: 'invalid request' });
    expect(await storedRefreshTokens(user._id)).toEqual([]);
    expect((await refresh(rotated.refreshToken)).status).toBe(400);
    expect((await refresh(otherDevice.refreshToken)).status).toBe(400);
  });

  it('does not touch another user', async () => {
    const { session } = await member();
    const { user: other, password } = await createUser({ email: 'other@example.com' });
    const otherSession = await loginAs(other.email, password);
    await refresh(session.refreshToken).expect(200);
    await refresh(session.refreshToken).expect(400);
    expect(await storedRefreshTokens(other._id)).toEqual([otherSession.refreshToken]);
    await refresh(otherSession.refreshToken).expect(200);
  });

  it('an old access token still works until it expires (only refresh tokens are cleared)', async () => {
    const { session } = await member();
    await refresh(session.refreshToken).expect(200);
    await refresh(session.refreshToken).expect(400);
    expect((await api().get(ME).set(jwtHeader(session.accessToken))).status).toBe(200);
  });
});

describe('POST /auth/refreshToken refuses what is not a good refresh token', () => {
  it('garbage: 400 with the jwt error text in the sendError shape', async () => {
    const res = await refresh('not-a-token');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'fail', message: 'jwt malformed' });
  });

  it('no header, and a header with no token after the scheme word: 400 authentication missing', async () => {
    for (const request of [
      refresh(),
      api().post('/auth/refreshToken').set('Authorization', 'JWT'),
    ]) {
      const res = await request;
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ status: 'fail', message: 'authentication missing' });
    }
  });

  it('an access token: 400 invalid signature', async () => {
    const { session } = await member();
    const res = await refresh(session.accessToken);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'fail', message: 'invalid signature' });
  });

  it('a token signed with another secret: 400', async () => {
    const { user } = await member();
    const forged = jwt.sign({ _id: user._id }, 'x'.repeat(64), { jwtid: 'forged' });
    expect((await refresh(forged)).status).toBe(400);
  });

  it('a token signed correctly but never stored counts as reuse and clears the user', async () => {
    const { user, session } = await member();
    const unstored = jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string, {
      jwtid: 'x',
    });
    expect(await storedRefreshTokens(user._id)).toEqual([session.refreshToken]);
    expect((await refresh(unstored)).status).toBe(400);
    expect(await storedRefreshTokens(user._id)).toEqual([]);
    expect((await refresh(session.refreshToken)).status).toBe(400);
  });

  it('a token of a deleted user: 400', async () => {
    const { user, session } = await member();
    await mongoose.connection
      .collection('users')
      .deleteOne({ _id: new mongoose.Types.ObjectId(user._id) });
    expect((await refresh(session.refreshToken)).status).toBe(400);
  });

  it('an expired refresh token (REFRESH_TOKEN_EXPIRATION 1s): 400 jwt expired', async () => {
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
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'fail', message: 'jwt expired' });
  });

  it('the token is read from the header only (row U8): a refreshToken in the body is ignored', async () => {
    const { session } = await member();
    const res = await api().post('/auth/refreshToken').send({ refreshToken: session.refreshToken });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('authentication missing');
  });

  it('a refresh token is not an access token: 403 on a protected route', async () => {
    const { session } = await member();
    const res = await api().get(ME).set(jwtHeader(session.refreshToken));
    expect(res.status).toBe(403);
  });
});

describe('the access token is short-lived (TOKEN_EXPIRATION)', () => {
  it('GET /users/me answers 403 jwt expired once a 1 second token has expired', async () => {
    const original = process.env.TOKEN_EXPIRATION;
    process.env.TOKEN_EXPIRATION = '1s';
    let accessToken;
    try {
      accessToken = (await member()).session.accessToken;
    } finally {
      process.env.TOKEN_EXPIRATION = original;
    }
    expect((await api().get(ME).set(jwtHeader(accessToken))).status).toBe(200);
    await sleep(2100);
    const res = await api().get(ME).set(jwtHeader(accessToken));
    expect(res.status).toBe(403);
    expect(res.text).toBe('jwt expired');
  });
});
