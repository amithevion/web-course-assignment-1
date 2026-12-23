import express from 'express';
const router = express.Router();
import httpStatus from 'http-status';
import { z } from 'zod';
import { healthController } from '../controllers/health_controller';
import '../common/openapi_extend';
import { registerDoc } from '../common/register_doc';

const HealthSchema = z
  .object({
    status: z.enum(['ok', 'degraded']),
    database: z.enum(['connected', 'disconnected']),
  })
  .openapi('Health', { example: { status: 'ok', database: 'connected' } });

router.get('/health', healthController.check.bind(healthController));
registerDoc({
  method: 'get',
  path: '/health',
  summary: 'Check that the service and its database are up (anyone)',
  tags: ['System'],
  auth: 'public',
  responses: {
    [httpStatus.OK]: {
      description: 'The service and the database are up.',
      schema: HealthSchema,
      example: { status: 'ok', database: 'connected' },
    },
    [httpStatus.SERVICE_UNAVAILABLE]: {
      description: 'The service is up but the database is not connected.',
      schema: HealthSchema,
      example: { status: 'degraded', database: 'disconnected' },
    },
  },
});

export = router;
