import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { TokenPairSchema } from '../../schemas/auth_schemas';
import { UserModel } from '../../models/user_model';
import { api, createUser, loginAs, refresh, setupTestDb, storedRefreshTokens } from '../helpers';

// Lecture 02 A: short-lived access tokens; a refresh token gets a new pair and is single use
// (rotation); the user stores its valid refresh tokens in an array; reuse of one that is not
// stored clears them all.

setupTestDb();

const ME = '/api/v1/users/me';
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function member() {
  const { user, password } = await createUser({ email: 'dana@example.com' });
  return { user, session: await loginAs(user.email, password), password };
}

describe('POST /api/v1/auth/login hands out a pair (E01-REQ-33, E01-REQ-34)', () => {
  it('returns accessToken, refreshToken and expiresIn with the user, and stores the refresh token', async () => {
    const { user, password } = await createUser();
    const res = await api().post('/api/v1/auth/login').send({ email: user.email, password });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(
      ['accessToken', 'expiresIn', 'refreshToken', 'user'].sort(),
    );
    expect(res.body.expiresIn).toBe('15m');
    expect(res.body).not.toHaveProperty('token');
    const access = jwt.verify(
      res.body.accessToken,
      process.env.ACCESS_TOKEN_SECRET as string,
    ) as jwt.JwtPayload;
    expect(access).toMatchObject({ sub: user.id, role: 'user' });
    expect(access.exp! - access.iat!).toBe(15 * 60);
    const refreshPayload = jwt.verify(
      res.body.refreshToken,
      process.env.REFRESH_TOKEN_SECRET as string,
    ) as jwt.JwtPayload;
    expect(refreshPayload.sub).toBe(user.id);
    expect(refreshPayload.exp! - refreshPayload.iat!).toBe(7 * 24 * 60 * 60);
    expect(await storedRefreshTokens(user.id)).toEqual([res.body.refreshToken]);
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
    expect((await storedRefreshTokens(user.id)).sort()).toEqual(
      [a.refreshToken, b.refreshToken].sort(),
    );
  });
});

describe('the stored refresh tokens stay bounded', () => {
  it('twelve logins keep the newest ten; the two oldest devices must log in again', async () => {
    const { user, password } = await createUser({ email: 'many@example.com' });
    const sessions = [];
    for (let i = 0; i < 12; i += 1) sessions.push(await loginAs(user.email, password));
    const stored = await storedRefreshTokens(user.id);
    expect(stored).toEqual(sessions.slice(2).map((session) => session.refreshToken));
    expect((await refresh(sessions[11]!.refreshToken)).status).toBe(200);
    expect((await refresh(sessions[0]!.refreshToken)).status).toBe(401);
  });

  it('a login drops an expired refresh token that was stored earlier', async () => {
    const { user, password } = await createUser({ email: 'stale@example.com' });
    const stale = jwt.sign({ sub: user.id }, process.env.REFRESH_TOKEN_SECRET as string, {
      expiresIn: -120,
      jwtid: 'stale',
    });
    await mongoose.connection
      .collection('users')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(user.id) },
        { $set: { refreshTokens: [stale] } },
      );
    const session = await loginAs(user.email, password);
    expect(await storedRefreshTokens(user.id)).toEqual([session.refreshToken]);
  });
});

describe('POST /api/v1/auth/refresh rotates the pair (E01-REQ-35)', () => {
  it('returns 200 with a new pair that works, and the old refresh token stops working', async () => {
    const { user, session } = await member();
    const res = await refresh(session.refreshToken);
    expect(res.status).toBe(200);
    expect(() => TokenPairSchema.parse(res.body)).not.toThrow();
    expect(Object.keys(res.body).sort()).toEqual(['accessToken', 'expiresIn', 'refreshToken']);
    expect(res.body.expiresIn).toBe('15m');
    expect(res.body.refreshToken).not.toBe(session.refreshToken);
    const me = await api().get(ME).set(bearer(res.body.accessToken));
    expect(me.status).toBe(200);
    expect(me.body.id).toBe(user.id);
    expect(await storedRefreshTokens(user.id)).toEqual([res.body.refreshToken]);
    const again = await refresh(session.refreshToken);
    expect(again.status).toBe(401);
    expect(again.body.error.code).toBe('UNAUTHORIZED');
  });

  it('puts the new refresh token last, so the device that refreshed is the newest in the array', async () => {
    const { user, session, password } = await member();
    const other = await loginAs(user.email, password);
    const res = await refresh(session.refreshToken).expect(200);
    expect(await storedRefreshTokens(user.id)).toEqual([other.refreshToken, res.body.refreshToken]);
  });

  it('a device that logged in first but refreshed recently survives the eleventh login; the least recently issued device is signed out and its refresh counts as reuse', async () => {
    const { user, session, password } = await member();
    const others = [];
    for (let i = 0; i < 9; i += 1) others.push(await loginAs(user.email, password));
    const rotated = (await refresh(session.refreshToken).expect(200)).body;
    const eleventh = await loginAs(user.email, password);
    const stored = await storedRefreshTokens(user.id);
    expect(stored).toHaveLength(10);
    expect(stored).toContain(rotated.refreshToken);
    expect(stored).not.toContain(others[0]!.refreshToken);
    expect(stored[stored.length - 1]).toBe(eleventh.refreshToken);
    // The first device is still signed in; the device that was cut gets 401 and, as reuse,
    // every device is signed out.
    const stillIn = await refresh(rotated.refreshToken).expect(200);
    expect(await storedRefreshTokens(user.id)).toHaveLength(10);
    expect((await refresh(others[0]!.refreshToken)).status).toBe(401);
    expect(await storedRefreshTokens(user.id)).toEqual([]);
    expect((await refresh(stillIn.body.refreshToken)).status).toBe(401);
  });

  it('a failing cleanup after the swap does not fail the refresh', async () => {
    const { user, session } = await member();
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const find = jest.spyOn(UserModel, 'findById').mockImplementation(() => {
      throw new Error('cleanup down');
    });
    let res;
    try {
      res = await refresh(session.refreshToken);
    } finally {
      find.mockRestore();
      log.mockRestore();
    }
    expect(res.status).toBe(200);
    expect(await storedRefreshTokens(user.id)).toEqual([res.body.refreshToken]);
    expect((await refresh(res.body.refreshToken)).status).toBe(200);
  });

  it('can be repeated: each new refresh token is good once', async () => {
    const { user, session } = await member();
    let token = session.refreshToken;
    for (let i = 0; i < 3; i += 1) {
      const res = await refresh(token);
      expect(res.status).toBe(200);
      token = res.body.refreshToken;
    }
    expect(await storedRefreshTokens(user.id)).toEqual([token]);
  });

  it('leaves the refresh tokens of the same user on other devices alone', async () => {
    const { user, session, password } = await member();
    const other = await loginAs(user.email, password);
    await refresh(session.refreshToken).expect(200);
    const stored = await storedRefreshTokens(user.id);
    expect(stored).toHaveLength(2);
    expect(stored).toContain(other.refreshToken);
    await refresh(other.refreshToken).expect(200);
  });

  it('puts the role the user has now into the new access token', async () => {
    const { user, session } = await member();
    await mongoose.connection
      .collection('users')
      .updateOne({ _id: new mongoose.Types.ObjectId(user.id) }, { $set: { role: 'admin' } });
    const res = await refresh(session.refreshToken).expect(200);
    expect(jwt.decode(res.body.accessToken)).toMatchObject({ sub: user.id, role: 'admin' });
  });

  it('five refreshes with the same token at once: exactly one 200, four 401, and the reuse leaves no token stored', async () => {
    const { user, session } = await member();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => refresh(session.refreshToken)),
    );
    const statuses = results.map((res) => res.status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    expect(statuses.filter((status) => status === 401)).toHaveLength(4);
    // A loser only sees the token gone after the winner's write, and clears after that, so the
    // end state is always the same: the winner's new token was cleared with the rest.
    expect(await storedRefreshTokens(user.id)).toEqual([]);
    const winner = results.find((res) => res.status === 200)!;
    expect((await refresh(winner.body.refreshToken)).status).toBe(401);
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
      expect(replay.status).toBe(401);
      expect([200, 401]).toContain(legit.status);
      expect(await storedRefreshTokens(user.id)).toEqual([]);
      if (legit.status === 200) {
        expect((await refresh(legit.body.refreshToken)).status).toBe(401);
      }
      expect((await refresh(otherDevice.refreshToken)).status).toBe(401);
    }
  });
});

describe('reuse of a refresh token that is not stored (E01-REQ-36)', () => {
  it('answers 401 and clears every refresh token of that user, so the newest stops working too', async () => {
    const { user, session, password } = await member();
    const otherDevice = await loginAs(user.email, password);
    const rotated = (await refresh(session.refreshToken).expect(200)).body;

    const reuse = await refresh(session.refreshToken);
    expect(reuse.status).toBe(401);
    expect(reuse.body).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Your session has expired. Log in again.' },
    });
    expect(await storedRefreshTokens(user.id)).toEqual([]);
    expect((await refresh(rotated.refreshToken)).status).toBe(401);
    expect((await refresh(otherDevice.refreshToken)).status).toBe(401);
  });

  it('does not touch another user', async () => {
    const { session } = await member();
    const { user: other, password } = await createUser({ email: 'other@example.com' });
    const otherSession = await loginAs(other.email, password);
    await refresh(session.refreshToken).expect(200);
    await refresh(session.refreshToken).expect(401);
    expect(await storedRefreshTokens(other.id)).toEqual([otherSession.refreshToken]);
    await refresh(otherSession.refreshToken).expect(200);
  });

  it('an old access token still works until it expires (only refresh tokens are cleared)', async () => {
    const { session } = await member();
    await refresh(session.refreshToken).expect(200);
    await refresh(session.refreshToken).expect(401);
    expect((await api().get(ME).set(bearer(session.accessToken))).status).toBe(200);
  });
});

describe('POST /api/v1/auth/refresh refuses what is not a good refresh token', () => {
  it('garbage: 401 UNAUTHORIZED in the error shape', async () => {
    const res = await refresh('not-a-token');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('an empty string: 400 VALIDATION_ERROR naming refreshToken', async () => {
    const res = await refresh('');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].path).toBe('refreshToken');
  });

  it('an access token: 401', async () => {
    const { session } = await member();
    const res = await refresh(session.accessToken);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('a token signed with another secret: 401', async () => {
    const { user } = await member();
    const forged = jwt.sign({ sub: user.id }, 'x'.repeat(64), { jwtid: 'forged' });
    expect((await refresh(forged)).status).toBe(401);
  });

  it('a token signed correctly but never stored counts as reuse and clears the user', async () => {
    const { user, session } = await member();
    const unstored = jwt.sign({ sub: user.id }, process.env.REFRESH_TOKEN_SECRET as string, {
      jwtid: 'x',
    });
    expect(await storedRefreshTokens(user.id)).toEqual([session.refreshToken]);
    expect((await refresh(unstored)).status).toBe(401);
    expect(await storedRefreshTokens(user.id)).toEqual([]);
    expect((await refresh(session.refreshToken)).status).toBe(401);
  });

  it('a token of a deleted user: 401', async () => {
    const { user, session } = await member();
    await mongoose.connection
      .collection('users')
      .deleteOne({ _id: new mongoose.Types.ObjectId(user.id) });
    expect((await refresh(session.refreshToken)).status).toBe(401);
  });

  it('an expired refresh token (REFRESH_TOKEN_EXPIRATION 1s): 401 with the session-expired message', async () => {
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
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Your session has expired. Log in again.');
  });

  it.each([
    ['no body', undefined],
    ['a number', 42],
    ['an object', { $ne: null }],
  ])('%s: 400 VALIDATION_ERROR naming refreshToken', async (_name, value) => {
    const res = await api()
      .post('/api/v1/auth/refresh')
      .send(value === undefined ? {} : { refreshToken: value });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].path).toBe('refreshToken');
  });

  it('a refresh token is not an access token: 401 on a protected route', async () => {
    const { session } = await member();
    const res = await api().get(ME).set(bearer(session.refreshToken));
    expect(res.status).toBe(401);
  });
});

describe('the access token is short-lived (TOKEN_EXPIRATION)', () => {
  it('GET /users/me answers 401 once a 1 second token has expired', async () => {
    const original = process.env.TOKEN_EXPIRATION;
    process.env.TOKEN_EXPIRATION = '1s';
    let accessToken;
    try {
      accessToken = (await member()).session.accessToken;
    } finally {
      process.env.TOKEN_EXPIRATION = original;
    }
    expect((await api().get(ME).set(bearer(accessToken))).status).toBe(200);
    await sleep(2100);
    const res = await api().get(ME).set(bearer(accessToken));
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Your session has expired. Log in again.');
  });
});
