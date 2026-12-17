import { Router } from 'express';
import { z } from 'zod';
import { isDbConnected } from '../../db/connect.js';
import '../openapi/extend.js';
import { defineRoute } from './define-route.js';

const HealthSchema = z
  .object({
    status: z.enum(['ok', 'degraded']),
    database: z.enum(['connected', 'disconnected']),
  })
  .openapi('Health', { example: { status: 'ok', database: 'connected' } });

export const healthRouter: Router = Router();

defineRoute(healthRouter, {
  method: 'get',
  path: '/health',
  summary: 'Check that the service and its database are up (anyone)',
  tags: ['System'],
  auth: 'public',
  responses: {
    200: {
      description: 'The service and the database are up.',
      schema: HealthSchema,
      example: { status: 'ok', database: 'connected' },
    },
    503: {
      description: 'The service is up but the database is not connected.',
      schema: HealthSchema,
      example: { status: 'degraded', database: 'disconnected' },
    },
  },
  handler: (_req, res) => {
    const connected = isDbConnected();
    res.status(connected ? 200 : 503).json({
      status: connected ? 'ok' : 'degraded',
      database: connected ? 'connected' : 'disconnected',
    });
  },
});
