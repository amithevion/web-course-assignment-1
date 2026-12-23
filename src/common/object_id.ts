import { z } from 'zod';
import './openapi_extend';

export const idField = (name: string) =>
  z
    .string({ error: `${name} must be a valid id.` })
    .regex(/^[0-9a-fA-F]{24}$/, { error: `${name} must be a valid id.` })
    .openapi({ example: '665f1c2e8a3b4c5d6e7f8091' });

export const objectIdSchema = idField('id');

export const idParamsSchema = z.object({ id: objectIdSchema });
