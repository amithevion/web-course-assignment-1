import mongoose from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, setupTestDb } from '../helpers/index.js';

setupTestDb();

afterEach(() => {
  vi.restoreAllMocks();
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
    vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(0);
    const res = await api().get('/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'degraded', database: 'disconnected' });
  });
});
