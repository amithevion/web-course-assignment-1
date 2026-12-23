import { Request, Response } from 'express';
import httpStatus from 'http-status';
import mongoose from 'mongoose';

export class HealthController {
  check(_req: Request, res: Response): void {
    const connected = mongoose.connection.readyState === 1;
    res.status(connected ? httpStatus.OK : httpStatus.SERVICE_UNAVAILABLE).json({
      status: connected ? 'ok' : 'degraded',
      database: connected ? 'connected' : 'disconnected',
    });
  }
}

export const healthController = new HealthController();
