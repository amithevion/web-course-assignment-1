import bcrypt from 'bcryptjs';
import { describe, expect, it, vi } from 'vitest';
import { ConflictError, ValidationError } from '../../src/common/errors/index.js';
import type {
  PublicUserRecord,
  UserRecord,
  UserRepository,
} from '../../src/modules/users/user.repository.js';
import { createUserService } from '../../src/modules/users/user.service.js';

function withoutHash(user: UserRecord): PublicUserRecord {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function fakeRepository(): UserRepository & { stored: UserRecord[] } {
  const stored: UserRecord[] = [];
  return {
    stored,
    async create(input) {
      if (stored.some((user) => user.email === input.email)) {
        throw new ConflictError('This email is already registered.');
      }
      const record: UserRecord = {
        id: `id${stored.length + 1}`.padEnd(24, '0'),
        name: input.name,
        email: input.email,
        passwordHash: input.passwordHash,
        role: input.role,
        createdAt: new Date('2026-12-17T09:30:00.000Z'),
      };
      stored.push(record);
      return record;
    },
    async findByEmailWithHash(email) {
      return stored.find((user) => user.email === email) ?? null;
    },
    async findRoleById(id) {
      const user = stored.find((candidate) => candidate.id === id);
      return user ? { id: user.id, role: user.role } : null;
    },
    async namesByIds(ids) {
      return new Map(stored.filter((user) => ids.includes(user.id)).map((u) => [u.id, u.name]));
    },
    async findById(id) {
      const user = stored.find((candidate) => candidate.id === id);
      if (!user) return null;
      return withoutHash(user);
    },
    async list(skip, limit) {
      const items = stored
        .slice(skip, skip + limit)
        .map(({ passwordHash: _hash, ...rest }) => rest);
      return { items, total: stored.length };
    },
    async updateRole(id, role) {
      const user = stored.find((candidate) => candidate.id === id);
      if (!user) return null;
      user.role = role;
      return withoutHash(user);
    },
    async remove(id) {
      const index = stored.findIndex((candidate) => candidate.id === id);
      if (index < 0) return false;
      stored.splice(index, 1);
      return true;
    },
    async exists(id) {
      return stored.some((candidate) => candidate.id === id);
    },
  };
}

describe('user service', () => {
  it('createUser stores a bcrypt hash, never the plain password (INV-7)', async () => {
    const repository = fakeRepository();
    const service = createUserService({ repository, bcryptRounds: 4 });
    await service.createUser({
      name: 'Dana',
      email: 'dana@example.com',
      password: 'Secret123',
      role: 'user',
    });
    const stored = repository.stored[0]!;
    expect(stored.passwordHash).not.toContain('Secret123');
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$04\$/);
    expect(await bcrypt.compare('Secret123', stored.passwordHash)).toBe(true);
  });

  it('createUser returns a UserDto without the hash (INV-8)', async () => {
    const service = createUserService({ repository: fakeRepository(), bcryptRounds: 4 });
    const dto = await service.createUser({
      name: 'Dana',
      email: 'dana@example.com',
      password: 'Secret123',
      role: 'admin',
    });
    expect(dto).toEqual({
      id: expect.any(String),
      name: 'Dana',
      email: 'dana@example.com',
      role: 'admin',
      createdAt: '2026-12-17T09:30:00.000Z',
    });
    expect(JSON.stringify(dto)).not.toContain('passwordHash');
  });

  it('createUser passes a duplicate email conflict through', async () => {
    const service = createUserService({ repository: fakeRepository(), bcryptRounds: 4 });
    const input = {
      name: 'D',
      email: 'a@example.com',
      password: 'Secret123',
      role: 'user' as const,
    };
    await service.createUser(input);
    await expect(service.createUser(input)).rejects.toBeInstanceOf(ConflictError);
  });

  it('createUser refuses a password over 72 bytes, for callers that skip the HTTP schema', async () => {
    const repository = fakeRepository();
    const service = createUserService({ repository, bcryptRounds: 4 });
    const tooLong = 'é'.repeat(34) + 'abcd1'; // 73 bytes, 39 characters
    const error = await service
      .createUser({ name: 'Dana', email: 'dana@example.com', password: tooLong, role: 'user' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect((error as ValidationError).details).toEqual([
      {
        path: 'password',
        message:
          'Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit.',
      },
    ]);
    expect(repository.stored).toHaveLength(0);
  });

  it('createUser accepts a password of exactly 72 bytes', async () => {
    const service = createUserService({ repository: fakeRepository(), bcryptRounds: 4 });
    const password = 'é'.repeat(34) + 'abc1';
    await expect(
      service.createUser({ name: 'Dana', email: 'dana@example.com', password, role: 'user' }),
    ).resolves.toMatchObject({ email: 'dana@example.com' });
  });

  it('verifyCredentials returns the user DTO for the right password', async () => {
    const service = createUserService({ repository: fakeRepository(), bcryptRounds: 4 });
    await service.createUser({
      name: 'Dana',
      email: 'dana@example.com',
      password: 'Secret123',
      role: 'user',
    });
    const dto = await service.verifyCredentials('dana@example.com', 'Secret123');
    expect(dto?.email).toBe('dana@example.com');
    expect(JSON.stringify(dto)).not.toContain('passwordHash');
  });

  it('verifyCredentials returns null for a wrong password and for an unknown email', async () => {
    const service = createUserService({ repository: fakeRepository(), bcryptRounds: 4 });
    await service.createUser({
      name: 'Dana',
      email: 'dana@example.com',
      password: 'Secret123',
      role: 'user',
    });
    expect(await service.verifyCredentials('dana@example.com', 'Wrong1234')).toBeNull();
    expect(await service.verifyCredentials('nobody@example.com', 'Secret123')).toBeNull();
  });

  it('still runs a bcrypt comparison when the email is unknown (no timing shortcut)', async () => {
    const compare = vi.spyOn(bcrypt, 'compare');
    const service = createUserService({ repository: fakeRepository(), bcryptRounds: 4 });
    await service.verifyCredentials('nobody@example.com', 'Secret123');
    expect(compare).toHaveBeenCalledTimes(1);
    compare.mockRestore();
  });

  it('getById returns the UserDto without the hash, or null for an unknown id', async () => {
    const service = createUserService({ repository: fakeRepository(), bcryptRounds: 4 });
    const created = await service.createUser({
      name: 'Dana',
      email: 'dana@example.com',
      password: 'Secret123',
      role: 'user',
    });
    const dto = await service.getById(created.id);
    expect(dto).toEqual(created);
    expect(JSON.stringify(dto)).not.toContain('passwordHash');
    expect(await service.getById('0'.repeat(24))).toBeNull();
  });
});
