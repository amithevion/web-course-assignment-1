import * as common from '../../common';
import { idParamsSchema, objectIdSchema } from '../../common/object_id';

describe('objectIdSchema', () => {
  test('accepts a 24-hex id', () => {
    expect(objectIdSchema.parse('665f1c2e8a3b4c5d6e7f8091')).toBe('665f1c2e8a3b4c5d6e7f8091');
    expect(idParamsSchema.parse({ id: '665F1C2E8A3B4C5D6E7F8091' }).id).toBe(
      '665F1C2E8A3B4C5D6E7F8091',
    );
  });

  test.each([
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

  test('src/common hands out the same two schemas', () => {
    expect(common.objectIdSchema).toBe(objectIdSchema);
    expect(common.idParamsSchema).toBe(idParamsSchema);
  });

  test('rejects a missing id', () => {
    expect(idParamsSchema.safeParse({}).success).toBe(false);
  });
});
