import { describe, expect, it } from 'vitest';
import { idParamsSchema, objectIdSchema } from '../../src/common/http/object-id.js';

describe('objectIdSchema', () => {
  it('accepts a 24-hex id', () => {
    expect(objectIdSchema.parse('665f1c2e8a3b4c5d6e7f8091')).toBe('665f1c2e8a3b4c5d6e7f8091');
    expect(idParamsSchema.parse({ id: '665F1C2E8A3B4C5D6E7F8091' }).id).toBe(
      '665F1C2E8A3B4C5D6E7F8091',
    );
  });

  it.each([
    'abc',
    '665f1c2e8a3b4c5d6e7f809',
    '665f1c2e8a3b4c5d6e7f80911',
    'zzzzzzzzzzzzzzzzzzzzzzzz',
    '',
  ])('rejects %j with the id message', (value) => {
    const result = idParamsSchema.safeParse({ id: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('id must be a valid id.');
  });

  it('rejects a missing id', () => {
    expect(idParamsSchema.safeParse({}).success).toBe(false);
  });
});
