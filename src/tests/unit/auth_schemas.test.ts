import {
  BAD_CREDENTIALS_MESSAGE,
  loginBodySchema,
  refreshTokenBodySchema,
  registerBodySchema,
  TokenPairSchema,
} from '../../schemas/auth_schemas';

const valid = { name: 'Dana Levi', email: 'dana@example.com', password: 'Secret123' };

function failures(input: unknown) {
  const result = registerBodySchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
}

describe('registerBodySchema', () => {
  test('accepts a valid body, trims the name and lowercases the email', () => {
    const parsed = registerBodySchema.parse({
      name: '  Dana Levi ',
      email: ' Dana@Example.COM ',
      password: 'Secret123',
    });
    expect(parsed).toEqual({ name: 'Dana Levi', email: 'dana@example.com', password: 'Secret123' });
  });

  test('strips unknown keys such as role (INV-10)', () => {
    const parsed = registerBodySchema.parse({ ...valid, role: 'admin' });
    expect(parsed).not.toHaveProperty('role');
  });

  test.each([
    ['short1', 'shorter than 8'],
    ['lettersonly', 'no digit'],
    ['12345678', 'no letter'],
    ['a'.repeat(72) + '1', '73 characters'],
    ['é'.repeat(37) + '1', 'more than 72 bytes'],
  ])('rejects password %j (%s) on path password', (password) => {
    expect(failures({ ...valid, password })).toContain('password');
  });

  test('states the whole password rule in one accurate message for length problems', () => {
    const message =
      'Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit.';
    for (const password of ['short1', 'a'.repeat(72) + '1', 'é'.repeat(37) + '1']) {
      const result = registerBodySchema.safeParse({ ...valid, password });
      const messages = result.success ? [] : result.error.issues.map((i) => i.message);
      expect(messages).toEqual([message]);
    }
  });

  test('counts bytes, not characters: 72 bytes of multibyte text pass, 73 fail', () => {
    const at72 = 'é'.repeat(34) + 'abc1';
    const at73 = 'é'.repeat(34) + 'abcd1';
    expect(Buffer.byteLength(at72, 'utf8')).toBe(72);
    expect(Buffer.byteLength(at73, 'utf8')).toBe(73);
    expect(at73.length).toBeLessThan(72); // short in characters, too long in bytes
    expect(registerBodySchema.safeParse({ ...valid, password: at72 }).success).toBe(true);
    expect(registerBodySchema.safeParse({ ...valid, password: at73 }).success).toBe(false);
  });

  test.each(['Abcdefg1', 'a'.repeat(71) + '1', 'Pass word 1'])(
    'accepts password %j',
    (password) => {
      expect(registerBodySchema.safeParse({ ...valid, password }).success).toBe(true);
    },
  );

  test('does not trim the password', () => {
    expect(registerBodySchema.parse({ ...valid, password: ' Secret123 ' }).password).toBe(
      ' Secret123 ',
    );
  });

  test.each([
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
  test('accepts an email and a password and lowercases the email', () => {
    expect(loginBodySchema.parse({ email: 'Dana@Example.com', password: 'x' })).toEqual({
      email: 'dana@example.com',
      password: 'x',
    });
  });

  test('does not apply the registration password rules', () => {
    expect(loginBodySchema.safeParse({ email: 'd@example.com', password: 'short' }).success).toBe(
      true,
    );
  });

  test.each([
    {},
    { email: 'd@example.com' },
    { password: 'x' },
    { email: 'bad', password: 'x' },
    { email: 'd@example.com', password: '' },
  ])('rejects %j', (input) => {
    expect(loginBodySchema.safeParse(input).success).toBe(false);
  });
});

describe('refreshTokenBodySchema', () => {
  test('accepts a text and drops other fields', () => {
    expect(refreshTokenBodySchema.parse({ refreshToken: 'a.b.c', extra: 1 })).toEqual({
      refreshToken: 'a.b.c',
    });
  });

  test.each([{}, { refreshToken: '' }, { refreshToken: null }, { refreshToken: 42 }])(
    'rejects %j with one message',
    (input) => {
      const result = refreshTokenBodySchema.safeParse(input);
      expect(result.error?.issues.map((issue) => issue.message)).toEqual([
        'Refresh token is required.',
      ]);
    },
  );
});

describe('token response schema', () => {
  const pair = { accessToken: 'a.b.c', refreshToken: 'd.e.f' };

  test('TokenPair is accessToken and refreshToken, as the slides send them (02 A s39)', () => {
    expect(TokenPairSchema.parse(pair)).toEqual(pair);
    expect(TokenPairSchema.safeParse({ ...pair, refreshToken: undefined }).success).toBe(false);
    expect(TokenPairSchema.parse({ ...pair, expiresIn: '15m' })).toEqual(pair);
  });

  test('the bad-credentials text is the slide text', () => {
    expect(BAD_CREDENTIALS_MESSAGE).toBe('bad email or password');
  });
});
