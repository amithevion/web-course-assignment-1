import * as dto from '../../contracts/dto';
import movieModel from '../../models/movie_model';
import * as registry from '../../contracts/registry';
import * as schemas from '../../contracts/schemas';
import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import * as common from '../../common/index';

describe('src/contracts exports (pair contract 3.2 to 3.6)', () => {
  test('dto exports GENRES with the 18 contract genres', () => {
    expect(dto.GENRES).toHaveLength(18);
    expect(dto.GENRES).toContain('Sci-Fi');
  });

  test('schemas export a zod schema for every stored document the API sends', () => {
    for (const name of [
      'ErrorResponseSchema',
      'UserSchema',
      'MovieSchema',
      'ReviewSchema',
    ] as const) {
      expect(schemas[name]).toBeInstanceOf(z.ZodType);
    }
  });

  test('ErrorResponseSchema is the body sendError writes: status fail and a message', () => {
    expect(schemas.ErrorResponseSchema.parse({ status: 'fail', message: 'x' })).toEqual({
      status: 'fail',
      message: 'x',
    });
    expect(schemas.ErrorResponseSchema.safeParse({ error: { message: 'x' } }).success).toBe(false);
  });

  test('the schema examples satisfy their own schemas', () => {
    const pairs = {
      ErrorResponse: schemas.ErrorResponseSchema,
      User: schemas.UserSchema,
      Movie: schemas.MovieSchema,
      Review: schemas.ReviewSchema,
    } as const;
    const local = new OpenAPIRegistry();
    for (const [name, schema] of Object.entries(pairs)) local.register(name, schema);
    const doc = new OpenApiGeneratorV31(local.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    for (const [name, schema] of Object.entries(pairs)) {
      const example = (doc.components?.schemas?.[name] as { example?: unknown }).example;
      expect(example).toBeDefined();
      expect(() => schema.parse(example)).not.toThrow();
    }
  });

  test('a user document has no password and no refresh_tokens, and keeps _id and __v', () => {
    const keys = Object.keys(schemas.UserSchema.shape);
    expect(keys).toEqual(['_id', 'name', 'email', 'role', 'createdAt', 'updatedAt', '__v']);
  });

  test('src/common exports the platform API of pair contract 3.4', () => {
    for (const name of [
      'authenticate',
      'authorize',
      'isOwnerOrAdmin',
      'registerDoc',
      'validate',
      'openApiRegistry',
      'sendError',
      'sendCaughtError',
      'errorMessage',
    ] as const) {
      expect(common[name]).toBeDefined();
    }
  });

  test('registry exports the port accessors', () => {
    for (const name of [
      'setMovieRatings',
      'getMovieRatings',
      'setReviewCascade',
      'getReviewCascade',
    ] as const) {
      expect(typeof registry[name]).toBe('function');
    }
  });

  test('movie_model default-exports the Movie model, which holds the schema', () => {
    expect(movieModel.modelName).toBe('Movie');
    expect(movieModel.schema.path('title')).toBeDefined();
  });
});
