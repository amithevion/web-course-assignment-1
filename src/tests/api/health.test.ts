import mongoose from 'mongoose';
import { api, setupTestDb } from '../helpers';

setupTestDb();

afterEach(() => {
  // Removes the shadow property, so the class getter answers again.
  Reflect.deleteProperty(mongoose.connection, 'readyState');
});

describe('GET /health', () => {
  it('returns 200 with status ok and the database connected', async () => {
    const res = await api().get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'connected' });
  });

  it('is also served under /api/v1', async () => {
    const res = await api().get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'connected' });
  });

  it('returns 503 with the database disconnected when the connection is down', async () => {
    // Mongoose's own `readyState` getter is not configurable, so shadow it on the instance.
    Object.defineProperty(mongoose.connection, 'readyState', { get: () => 0, configurable: true });
    const res = await api().get('/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'degraded', database: 'disconnected' });
  });
});
