import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const initiative = '_bmad-output/initiative-movie-reviews-api';
const contract = readFileSync(
  join(root, initiative, 'pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md'),
  'utf8',
);

describe('pair contract 5.8', () => {
  test('is version 5.8 with a changelog line for it, for 5.7, for 5.6, for 5.5, for 5.4, for 5.3, for 5.2, for 5.1, for 5.0, for 4.4, for 4.3, for 4.2 and for 4.1', () => {
    expect(contract).toMatch(/^version: 5\.8$/m);
    expect(contract).toMatch(/^Version 5\.8 \(2026-12-23\): /m);
    expect(contract).toMatch(/^Version 5\.7 \(2026-12-23\): /m);
    expect(contract).toMatch(/^Version 5\.6 \(2026-12-23\): /m);
    expect(contract).toMatch(/^Version 5\.5 \(2026-12-23\): /m);
    expect(contract).toMatch(/^Version 5\.4 \(2026-12-23\): /m);
    expect(contract).toMatch(/^Version 5\.3 \(2026-12-23\): /m);
    expect(contract).toMatch(/^Version 5\.2 \(2026-12-23\): /m);
    expect(contract).toMatch(/^Version 5\.1 \(2026-12-19\): /m);
    expect(contract).toMatch(/^Version 5\.0 \(2026-12-19\): /m);
    expect(contract).toMatch(/^Version 4\.4 \(2026-12-17\): /m);
    expect(contract).toMatch(/^Version 4\.3 \(2026-12-17\): /m);
    expect(contract).toMatch(/^Version 4\.2 \(2026-12-17\): /m);
    expect(contract).toMatch(/^Version 4\.1 \(2026-12-17\): /m);
  });

  test('names the env variables of story 1.8, the local test database and .env.test (E01-REQ-63)', () => {
    for (const name of ['MONGO_URI', 'ACCESS_TOKEN_SECRET', '.env.test', 'jest.setup.ts']) {
      expect(contract).toContain(`\`${name}\``);
    }
    const current = contract.replace(/^Version \d.*$/gm, '');
    expect(current).not.toMatch(
      /MONGODB_URI|BCRYPT_ROUNDS|`TOKEN_SECRET`|mongodb-memory-server|\.testenv/,
    );
    expect(current).not.toContain('src/config');
  });

  test('describes the token routes: the refresh token in the body, the new statuses (E01-REQ-154)', () => {
    expect(contract).toContain('`POST /auth/refresh-token`');
    expect(contract).toContain('`POST /auth/logout`');
    expect(contract).toContain('| `POST /auth/refresh-token` | `{ refreshToken }` |');
    expect(contract).toContain('| `POST /auth/logout` | `{ refreshToken }` |');
    expect(contract).toContain('200 `{ accessToken, refreshToken }`');
    expect(contract).toMatch(/\*\*15\*\*/);
    expect(contract).toMatch(/\(\*\*8\*\*\)/);
    expect(contract).not.toMatch(
      /export interface (UserDto|AuthResult|TokenPair|MovieDto|ReviewDto)/,
    );
    const current = contract.replace(/^Version \d.*$/gm, '');
    expect(current).not.toMatch(/\{ user, accessToken, refreshToken, expiresIn \}/);
  });

  test('has no /api/v1 route, no half port functions and no error codes outside the changelog (E01-REQ-154)', () => {
    const current = contract.replace(/^Version \d.*$/gm, '').replace(/^- .*$/gm, '');
    expect(current).not.toMatch(/\/api\/v1\//);
    expect(current).not.toMatch(/VALIDATION_ERROR|\bCONFLICT\b|registerHalf/);
    expect(current).not.toMatch(/GET \/health` and `GET \/api\/v1\/health/);
  });

  test('lists the catalog spec rows HB1 to HB6 in the 5.0 changelog (E01-REQ-154)', () => {
    const start = contract.indexOf('Version 5.0 (');
    const note = contract.slice(start, contract.indexOf('Version 4.4 (', start));
    for (const part of [
      '`/movies`',
      'plain array',
      '`ratingCount`',
      'duplicate movie is a 400',
      '`user_route.ts`',
      '`sendError`',
    ]) {
      expect(note).toContain(part);
    }
  });

  test('keeps registerDoc out of the contract PR line and points the 4.4 note at the right list', () => {
    expect(contract).toContain(
      '`registerDoc` came with story 1.10 itself, not with the contract PR',
    );
    expect(contract).not.toContain('(section 3.4 lists exactly what it checks)');
    expect(contract).not.toMatch(/Contract PR: skeleton, contracts, `registerDoc`/);
    expect(contract).not.toMatch(/until the HTTP batch/);
  });

  test('names the Bearer Authorization scheme, the env variables and bcrypt', () => {
    expect(contract).toContain('`Bearer <token>`');
    expect(contract).toContain('`{ refreshToken }`');
    for (const name of [
      'ACCESS_TOKEN_SECRET',
      'TOKEN_EXPIRATION',
      'REFRESH_TOKEN_SECRET',
      'REFRESH_TOKEN_EXPIRATION',
    ]) {
      expect(contract).toContain(`\`${name}\``);
    }
    const current = contract.replace(/^Version \d.*$/gm, '');
    expect(current).not.toMatch(/JWT_SECRET|JWT_EXPIRES_IN/);
    expect(contract).toContain('`bcrypt`');
    expect(contract).not.toMatch(/bcryptjs/);
  });

  test('says that refresh_tokens is a hidden field', () => {
    expect(contract).toMatch(/Never `password` or `refresh_tokens`/);
  });

  test('says that the app promise calls registerPorts() and that createApp() and initApp() are gone (E01-REQ-92)', () => {
    expect(contract).not.toContain('(and so `api()`)');
    expect(contract).toContain('**`registerPorts()`** in `src/services/register_ports.ts`');
    expect(contract).toMatch(/The app promise calls it once MongoDB is connected/);
    expect(contract).toMatch(/There is no `initApp\(\)` or `createApp\(\)`/);
  });
});

describe('pair contract 5.1 test layout (E01-REQ-168)', () => {
  test('names the flat API test files, movie.test.ts too, and the removal of the helpers', () => {
    expect(contract).toContain('`src/tests/movie.test.ts`');
    expect(contract).toContain('`src/tests/auth.test.ts`');
    expect(contract).toMatch(/`src\/tests\/helpers\/` is gone/);
    expect(contract).toMatch(/There are \*\*no shared test helpers\*\*/);
  });
});
