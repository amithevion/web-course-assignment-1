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

describe('pair contract 4.4', () => {
  it('is version 4.4 with a changelog line for it, for 4.3, for 4.2 and for 4.1', () => {
    expect(contract).toMatch(/^version: 4\.4$/m);
    expect(contract).toMatch(/^Version 4\.4 \(2026-12-17\): /m);
    expect(contract).toMatch(/^Version 4\.3 \(2026-12-17\): /m);
    expect(contract).toMatch(/^Version 4\.2 \(2026-12-17\): /m);
    expect(contract).toMatch(/^Version 4\.1 \(2026-12-17\): /m);
  });

  it('names the env variables of story 1.8, the local test database and .env.test (E01-REQ-63)', () => {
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

  it('describes the token shapes: login result, register result and the token routes', () => {
    expect(contract).toMatch(
      /export interface TokenPair \{[^}]*accessToken[^}]*refreshToken[^}]*expiresIn/,
    );
    expect(contract).toMatch(/export interface AuthResult extends TokenPair \{ user: UserDto \}/);
    expect(contract).toContain('`POST /auth/refresh`');
    expect(contract).toContain('`POST /auth/logout`');
    expect(contract).toMatch(/\*\*14\*\*/);
    expect(contract).toMatch(/\(\*\*8\*\*\)/);
    expect(contract).not.toMatch(/AuthResult \{ user: UserDto; token: string/);
  });

  it('names both Authorization schemes, the env variables and bcrypt', () => {
    expect(contract).toContain('`JWT <token>`');
    expect(contract).toContain('`Bearer <token>`');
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

  it('says that refresh_tokens is a hidden Half A field', () => {
    expect(contract).toMatch(/Never `password` or `refresh_tokens`/);
  });

  it('says that the app promise calls registerHalfAPorts() and that createApp() and initApp() are gone (E01-REQ-92)', () => {
    expect(contract).not.toContain('(and so `api()`)');
    expect(contract).toMatch(/The app promise calls it once MongoDB is connected/);
    expect(contract).toMatch(/There is no `initApp\(\)` or `createApp\(\)`/);
  });
});

describe('register_ports.ts', () => {
  it('says the app promise calls it once MongoDB is connected', () => {
    const source = readFileSync(join(root, 'src/services/register_ports.ts'), 'utf8');
    expect(source).not.toMatch(/createApp|initApp/);
    expect(source).toMatch(/The app promise in `src\/app\.ts` calls it once MongoDB is connected/);
  });
});
