import { describe, expect, it } from 'vitest';
import * as dto from '../../src/contracts/dto.js';
import * as movieSchema from '../../src/contracts/movie-schema.js';
import * as registry from '../../src/contracts/registry.js';
import * as schemas from '../../src/contracts/schemas.js';
import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import * as common from '../../src/common/index.js';

describe('src/contracts exports (pair contract 3.2 to 3.6)', () => {
  it('dto exports GENRES with the 18 contract genres', () => {
    expect(dto.GENRES).toHaveLength(18);
    expect(dto.GENRES).toContain('Sci-Fi');
  });

  it('schemas export a zod schema for every contract DTO', () => {
    for (const name of [
      'ErrorResponseSchema',
      'PublicUserSchema',
      'UserDtoSchema',
      'RatingSummarySchema',
      'MovieDtoSchema',
      'ReviewDtoSchema',
    ] as const) {
      expect(schemas[name], name).toBeInstanceOf(z.ZodType);
    }
    expect(typeof schemas.PageSchema).toBe('function');
  });

  it('PageSchema wraps an item schema in the list envelope', () => {
    const page = schemas.PageSchema(schemas.PublicUserSchema, 'PublicUserPage');
    const parsed = page.parse({
      data: [{ id: 'a', name: 'n' }],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    expect(parsed.data).toHaveLength(1);
  });

  it('the schema examples satisfy their own schemas', () => {
    const pairs = {
      ErrorResponse: schemas.ErrorResponseSchema,
      PublicUser: schemas.PublicUserSchema,
      UserDto: schemas.UserDtoSchema,
      RatingSummary: schemas.RatingSummarySchema,
      MovieDto: schemas.MovieDtoSchema,
      ReviewDto: schemas.ReviewDtoSchema,
    } as const;
    const local = new OpenAPIRegistry();
    for (const [name, schema] of Object.entries(pairs)) local.register(name, schema);
    const doc = new OpenApiGeneratorV31(local.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    for (const [name, schema] of Object.entries(pairs)) {
      const example = (doc.components?.schemas?.[name] as { example?: unknown }).example;
      expect(example, name).toBeDefined();
      expect(() => schema.parse(example), name).not.toThrow();
    }
  });

  it('src/common exports the platform API of pair contract 3.4', () => {
    for (const name of [
      'authenticate',
      'authorize',
      'assertOwnerOrAdmin',
      'defineRoute',
      'openApiRegistry',
      'AppError',
      'ValidationError',
      'UnauthorizedError',
      'ForbiddenError',
      'NotFoundError',
      'ConflictError',
      'parsePaging',
      'toPage',
      'config',
    ] as const) {
      expect(common[name], name).toBeDefined();
    }
  });

  it('registry exports the port accessors', () => {
    for (const name of [
      'setMovieRatings',
      'getMovieRatings',
      'setReviewCascade',
      'getReviewCascade',
    ] as const) {
      expect(typeof registry[name], name).toBe('function');
    }
  });

  it('movie-schema exports MovieModel and the schema', () => {
    expect(movieSchema.MovieModel.modelName).toBe('Movie');
    expect(movieSchema.movieSchema).toBeDefined();
  });
});
