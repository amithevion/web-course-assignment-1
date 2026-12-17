import {
  AuthResultSchema,
  loginBodySchema,
  refreshBodySchema,
  registerBodySchema,
  TokenPairSchema,
} from '../../schemas/auth_schemas';

const valid = { name: 'Dana Levi', email: 'dana@example.com', password: 'Secret123' };

function failures(input: unknown) {
  const result = registerBodySchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
}

describe('registerBodySchema', () => {
  it('accepts a valid body, trims the name and lowercases the email', () => {
    const parsed = registerBodySchema.parse({
      name: '  Dana Levi ',
      email: ' Dana@Example.COM ',
      password: 'Secret123',
    });
    expect(parsed).toEqual({ name: 'Dana Levi', email: 'dana@example.com', password: 'Secret123' });
  });

  it('strips unknown keys such as role (INV-10)', () => {
    const parsed = registerBodySchema.parse({ ...valid, role: 'admin' });
    expect(parsed).not.toHaveProperty('role');
  });

  it.each([
    ['short1', 'shorter than 8'],
    ['lettersonly', 'no digit'],
    ['12345678', 'no letter'],
    ['a'.repeat(72) + '1', '73 characters'],
    ['é'.repeat(37) + '1', 'more than 72 bytes'],
  ])('rejects password %j (%s) on path password', (password) => {
    expect(failures({ ...valid, password })).toContain('password');
  });

  it('states the whole password rule in one accurate message for length problems', () => {
    const message =
      'Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit.';
    for (const password of ['short1', 'a'.repeat(72) + '1', 'é'.repeat(37) + '1']) {
      const result = registerBodySchema.safeParse({ ...valid, password });
      const messages = result.success ? [] : result.error.issues.map((i) => i.message);
      expect(messages).toEqual([message]);
    }
  });

  it('counts bytes, not characters: 72 bytes of multibyte text pass, 73 fail', () => {
    const at72 = 'é'.repeat(34) + 'abc1';
    const at73 = 'é'.repeat(34) + 'abcd1';
    expect(Buffer.byteLength(at72, 'utf8')).toBe(72);
    expect(Buffer.byteLength(at73, 'utf8')).toBe(73);
    expect(at73.length).toBeLessThan(72); // short in characters, too long in bytes
    expect(registerBodySchema.safeParse({ ...valid, password: at72 }).success).toBe(true);
    expect(registerBodySchema.safeParse({ ...valid, password: at73 }).success).toBe(false);
  });

  it.each(['Abcdefg1', 'a'.repeat(71) + '1', 'Pass word 1'])('accepts password %j', (password) => {
    expect(registerBodySchema.safeParse({ ...valid, password }).success).toBe(true);
  });

  it('does not trim the password', () => {
    expect(registerBodySchema.parse({ ...valid, password: ' Secret123 ' }).password).toBe(
      ' Secret123 ',
    );
  });

  it.each([
    [{ ...valid, name: '' }, 'name'],
    [{ ...valid, name: '   ' }, 'name'],
    [{ ...valid, name: 'x'.repeat(61) }, 'name'],
    [{ ...valid, email: 'not-an-email' }, 'email'],
    [{ ...valid, email: '' }, 'email'],
    [{ name: 'D', password: 'Secret123' }, 'email'],
    [{ name: 'D', email: 'd@example.com' }, 'password'],
    [{ ...valid, name: 42 }, 'name'],
  ])('rejects %j on path %s', (input, path) => {
    expect(failures(input)).toContain(path);
  });
});

describe('loginBodySchema', () => {
  it('accepts an email and a password and lowercases the email', () => {
    expect(loginBodySchema.parse({ email: 'Dana@Example.com', password: 'x' })).toEqual({
      email: 'dana@example.com',
      password: 'x',
    });
  });

  it('does not apply the registration password rules', () => {
    expect(loginBodySchema.safeParse({ email: 'd@example.com', password: 'short' }).success).toBe(
      true,
    );
  });

  it.each([
    {},
    { email: 'd@example.com' },
    { password: 'x' },
    { email: 'bad', password: 'x' },
    { email: 'd@example.com', password: '' },
  ])('rejects %j', (input) => {
    expect(loginBodySchema.safeParse(input).success).toBe(false);
  });
});

describe('refreshBodySchema (refresh and logout)', () => {
  it('accepts a non-empty string and strips other keys', () => {
    expect(refreshBodySchema.parse({ refreshToken: 'abc.def.ghi', extra: 1 })).toEqual({
      refreshToken: 'abc.def.ghi',
    });
  });

  it.each([{}, { refreshToken: '' }, { refreshToken: 5 }, { refreshToken: { $ne: null } }])(
    'rejects %j on path refreshToken',
    (input) => {
      const result = refreshBodySchema.safeParse(input);
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['refreshToken']);
    },
  );
});

describe('token response schemas', () => {
  const pair = { accessToken: 'a.b.c', refreshToken: 'd.e.f', expiresIn: '15m' };
  const user = {
    id: '665f1c2e8a3b4c5d6e7f8091',
    name: 'Dana',
    email: 'dana@example.com',
    role: 'user',
    createdAt: '2026-12-17T09:30:00.000Z',
  };

  it('TokenPair is accessToken, refreshToken and expiresIn', () => {
    expect(TokenPairSchema.parse(pair)).toEqual(pair);
    expect(TokenPairSchema.safeParse({ ...pair, refreshToken: undefined }).success).toBe(false);
  });

  it('AuthResult is a TokenPair with the user', () => {
    expect(AuthResultSchema.parse({ user, ...pair })).toEqual({ user, ...pair });
    expect(AuthResultSchema.safeParse({ user, token: 'x', expiresIn: '1d' }).success).toBe(false);
  });
});
