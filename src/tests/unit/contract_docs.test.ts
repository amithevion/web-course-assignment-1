import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Story 1.6 and story 1.5 review follow-up 5: the pair contract and the port comments say what
// the code does.

const root = process.cwd();
const initiative = '_bmad-output/initiative-movie-reviews-api';
const contract = readFileSync(
  join(root, initiative, 'pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md'),
  'utf8',
);

describe('pair contract 5.1', () => {
  test('is version 5.1 with a changelog line for it, for 5.0, for 4.4, for 4.3, for 4.2 and for 4.1', () => {
    expect(contract).toMatch(/^version: 5\.1$/m);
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
    // Only the changelog lines may name what was replaced.
    const current = contract.replace(/^Version \d.*$/gm, '');
    expect(current).not.toMatch(
      /MONGODB_URI|BCRYPT_ROUNDS|`TOKEN_SECRET`|mongodb-memory-server|\.testenv/,
    );
    expect(current).not.toContain('src/config');
  });

  test('describes the token routes of the slides: header tokens, no body, the new statuses (E01-REQ-154)', () => {
    expect(contract).toContain('`POST /auth/refreshToken`');
    expect(contract).toContain('`POST /auth/logout`');
    expect(contract).toContain('header `Authorization: JWT <refreshToken>`, no body');
    expect(contract).toContain('200 `{ accessToken, refreshToken }`');
    expect(contract).toMatch(/\*\*14\*\*/);
    expect(contract).toMatch(/\(\*\*8\*\*\)/);
    // The DTOs and the old token shapes are gone from the contract (only the changelog may name them).
    expect(contract).not.toMatch(
      /export interface (UserDto|AuthResult|TokenPair|MovieDto|ReviewDto)/,
    );
    const current = contract.replace(/^Version \d.*$/gm, '');
    expect(current).not.toMatch(/\{ user, accessToken, refreshToken, expiresIn \}/);
  });

  test('has no /api/v1 route, no 409 and no error codes outside the changelog (E01-REQ-154)', () => {
    const current = contract.replace(/^Version \d.*$/gm, '').replace(/^- .*$/gm, '');
    expect(current).not.toMatch(/\/api\/v1\//);
    expect(current).not.toMatch(/VALIDATION_ERROR|\bCONFLICT\b|\b409\b/);
    expect(current).not.toMatch(/GET \/health` and `GET \/api\/v1\/health/);
  });

  test('lists the Half B spec rows HB1 to HB6 in the 5.0 changelog (E01-REQ-154)', () => {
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

  test('names the JWT Authorization scheme, the env variables and bcrypt', () => {
    expect(contract).toContain('`JWT <token>`');
    expect(contract).toContain('`RefreshJWT`');
    for (const name of [
      'ACCESS_TOKEN_SECRET',
      'TOKEN_EXPIRATION',
      'REFRESH_TOKEN_SECRET',
      'REFRESH_TOKEN_EXPIRATION',
    ]) {
      expect(contract).toContain(`\`${name}\``);
    }
    // Only the changelog lines may name what was replaced.
    const current = contract.replace(/^Version \d.*$/gm, '');
    expect(current).not.toMatch(/JWT_SECRET|JWT_EXPIRES_IN/);
    expect(contract).toContain('`bcrypt`');
    expect(contract).not.toMatch(/bcryptjs/);
  });

  test('says that refresh_tokens is a hidden Half A field', () => {
    expect(contract).toMatch(/Never `password` or `refresh_tokens`/);
  });

  test('says that the app promise calls registerHalfAPorts() and that createApp() and initApp() are gone (E01-REQ-92)', () => {
    expect(contract).not.toContain('(and so `api()`)');
    expect(contract).toMatch(/The app promise calls it once MongoDB is connected/);
    expect(contract).toMatch(/There is no `initApp\(\)` or `createApp\(\)`/);
  });
});

describe('pair contract 5.1 test layout (E01-REQ-168)', () => {
  test('names the flat API test files, Half B’s movie.test.ts and the removal of the helpers', () => {
    expect(contract).toContain('`src/tests/movie.test.ts`');
    expect(contract).toContain('`src/tests/auth.test.ts`');
    expect(contract).toMatch(/`src\/tests\/helpers\/` is gone/);
    expect(contract).toMatch(/There are \*\*no shared test helpers\*\*/);
  });
});

describe('register_ports.ts', () => {
  test('says the app promise calls it once MongoDB is connected', () => {
    const source = readFileSync(join(root, 'src/services/register_ports.ts'), 'utf8');
    expect(source).not.toMatch(/createApp|initApp/);
    expect(source).toMatch(/The app promise in `src\/app\.ts` calls it once MongoDB is connected/);
  });
});
