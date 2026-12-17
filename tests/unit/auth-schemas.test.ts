import { describe, expect, it } from 'vitest';
import { loginBodySchema, registerBodySchema } from '../../src/modules/auth/auth.schemas.js';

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
