import bcrypt from 'bcryptjs';
import { ConflictError, ValidationError } from '../../common/errors';
import { UserModel } from '../../models/user_model';
import { createUser, getUserById, verifyCredentials } from '../../services/user_service';
import { setupTestDb } from '../helpers';

setupTestDb();

const dana = {
  name: 'Dana',
  email: 'dana@example.com',
  password: 'Secret123',
  role: 'user' as const,
};

/** The stored document of the only user, with its hash. */
const stored = () => UserModel.findOne().select('+passwordHash').lean();

describe('user service', () => {
  it('createUser stores a bcrypt hash, never the plain password (INV-7)', async () => {
    await createUser(dana);
    const { passwordHash } = (await stored())!;
    expect(passwordHash).not.toContain('Secret123');
    expect(passwordHash).toMatch(/^\$2[aby]\$04\$/);
    expect(await bcrypt.compare('Secret123', passwordHash)).toBe(true);
  });

  it('createUser returns a UserDto without the hash (INV-8)', async () => {
    const dto = await createUser({ ...dana, role: 'admin' });
    expect(dto).toEqual({
      id: expect.any(String),
      name: 'Dana',
      email: 'dana@example.com',
      role: 'admin',
      createdAt: (await stored())!.createdAt.toISOString(),
    });
    expect(JSON.stringify(dto)).not.toContain('passwordHash');
  });

  it('createUser passes a duplicate email conflict through', async () => {
    await createUser({ ...dana, name: 'D', email: 'a@example.com' });
    await expect(createUser({ ...dana, name: 'D', email: 'a@example.com' })).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it('createUser refuses a password over 72 bytes, for callers that skip the HTTP schema', async () => {
    const tooLong = 'é'.repeat(34) + 'abcd1'; // 73 bytes, 39 characters
    const error = await createUser({ ...dana, password: tooLong }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect((error as ValidationError).details).toEqual([
      {
        path: 'password',
        message:
          'Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit.',
      },
    ]);
    expect(await UserModel.countDocuments()).toBe(0);
  });

  it('createUser accepts a password of exactly 72 bytes', async () => {
    const password = 'é'.repeat(34) + 'abc1';
    await expect(createUser({ ...dana, password })).resolves.toMatchObject({
      email: 'dana@example.com',
    });
  });

  it('verifyCredentials returns the user DTO for the right password', async () => {
    await createUser(dana);
    const dto = await verifyCredentials('dana@example.com', 'Secret123');
    expect(dto?.email).toBe('dana@example.com');
    expect(JSON.stringify(dto)).not.toContain('passwordHash');
  });

  it('verifyCredentials returns null for a wrong password and for an unknown email', async () => {
    await createUser(dana);
    expect(await verifyCredentials('dana@example.com', 'Wrong1234')).toBeNull();
    expect(await verifyCredentials('nobody@example.com', 'Secret123')).toBeNull();
  });

  it('still runs a bcrypt comparison when the email is unknown (no timing shortcut)', async () => {
    const compare = jest.spyOn(bcrypt, 'compare');
    await verifyCredentials('nobody@example.com', 'Secret123');
    expect(compare).toHaveBeenCalledTimes(1);
    compare.mockRestore();
  });

  it('getUserById returns the UserDto without the hash, or null for an unknown id', async () => {
    const created = await createUser(dana);
    const dto = await getUserById(created.id);
    expect(dto).toEqual(created);
    expect(JSON.stringify(dto)).not.toContain('passwordHash');
    expect(await getUserById('0'.repeat(24))).toBeNull();
    expect(await getUserById('nope')).toBeNull();
  });
});
