import type { Request, Response } from 'express';
import mongoose from 'mongoose';

/** Service status for smoke checks: 200 when the database is connected, 503 otherwise. */
export class HealthController {
  check(_req: Request, res: Response): void {
    const connected = mongoose.connection.readyState === 1;
    res.status(connected ? 200 : 503).json({
      status: connected ? 'ok' : 'degraded',
      database: connected ? 'connected' : 'disconnected',
    });
  }
}

export const healthController = new HealthController();
