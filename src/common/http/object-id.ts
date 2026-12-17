import { z } from 'zod';
import '../openapi/extend.js';

/** A 24-hex ObjectId string. An invalid id is a 400, never a CastError. */
export const objectIdSchema = z
  .string({ error: 'id must be a valid id.' })
  .regex(/^[0-9a-fA-F]{24}$/, { error: 'id must be a valid id.' })
  .openapi({ example: '665f1c2e8a3b4c5d6e7f8091' });

/** Path parameter schema for `/things/{id}`. */
export const idParamsSchema = z.object({ id: objectIdSchema });
