import { describe, expect, it } from 'vitest';
import type { UserRecord } from '../../src/modules/users/user.repository.js';
import { toUserDto } from '../../src/modules/users/user.mapper.js';

describe('toUserDto', () => {
  it('maps the fields in contract order and never copies passwordHash (INV-8)', () => {
    const record: UserRecord = {
      id: '665f1c2e8a3b4c5d6e7f8091',
      name: 'Dana',
      email: 'dana@example.com',
      passwordHash: '$2b$04$hash',
      role: 'user',
      createdAt: new Date('2026-12-17T09:30:00.000Z'),
    };
    const dto = toUserDto(record);
    expect(Object.keys(dto)).toEqual(['id', 'name', 'email', 'role', 'createdAt']);
    expect(dto.createdAt).toBe('2026-12-17T09:30:00.000Z');
    expect(JSON.stringify(dto)).not.toContain('hash');
  });
});
