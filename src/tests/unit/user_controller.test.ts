import type { Request, Response } from 'express';
import { UserController } from '../../controllers/user_controller';
import User from '../../models/user_model';

afterEach(() => {
  jest.restoreAllMocks();
});

function fakeResponse() {
  const sent: { status?: number; body?: unknown } = {};
  const res = {
    status(code: number) {
      sent.status = code;
      return res;
    },
    send(body: unknown) {
      sent.body = body;
      return res;
    },
    json(body: unknown) {
      sent.body = body;
      return res;
    },
  };
  return { res: res as unknown as Response, sent };
}

describe('users controller', () => {
  test('me answers 404 "User not found." when the user vanished after authenticate', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(null);
    const { res, sent } = fakeResponse();
    await new UserController().me({ user: { _id: 'x', role: 'user' } } as Request, res);
    expect(sent.status).toBe(404);
    expect(sent.body).toEqual({ status: 'fail', message: 'User not found.' });
  });

  test('me answers 400 with the error text when the database fails', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(User, 'findById').mockRejectedValue(new Error('database down'));
    const { res, sent } = fakeResponse();
    await new UserController().me({ user: { _id: 'x', role: 'user' } } as Request, res);
    expect(sent.status).toBe(400);
    expect(sent.body).toEqual({ status: 'fail', message: 'database down' });
  });
});
