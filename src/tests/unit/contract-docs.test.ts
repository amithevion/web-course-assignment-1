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

describe('pair contract 4.2', () => {
  it('is version 4.2 with a changelog line for it and for 4.1', () => {
    expect(contract).toMatch(/^version: 4\.2$/m);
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
    // Only the changelog may name what was replaced.
    // Only the changelog lines may name what was replaced.
    const current = contract.replace(/^Version \d.*$/gm, '');
    expect(current).not.toMatch(/JWT_SECRET|JWT_EXPIRES_IN/);
    expect(contract).toContain('`bcrypt`');
    expect(contract).not.toMatch(/bcryptjs/);
  });

  it('says that refreshTokens is a hidden Half A field', () => {
    expect(contract).toMatch(/Never `passwordHash` or `refreshTokens`/);
  });

  it('no longer says that createApp() replaces ports "(and so `api()`)"', () => {
    expect(contract).not.toContain('(and so `api()`)');
    expect(contract).toMatch(/`createApp\(\)` \(and so `initApp\(\)`/);
  });
});

describe('register_ports.ts', () => {
  it('says createApp() calls it first, and initApp() through it', () => {
    const source = readFileSync(join(root, 'src/services/register_ports.ts'), 'utf8');
    expect(source).not.toMatch(/`initApp\(\)` calls it first/);
    expect(source).toMatch(/`createApp\(\)` calls it first/);
  });
});
