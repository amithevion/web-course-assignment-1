import { Request, Response } from 'express';
import { UserController } from '../../controllers/user_controller';
import User from '../../models/user_model';
import { userAdmin } from '../../services/user_service';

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

  test('me answers 500 without the error text when the database fails', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(User, 'findById').mockRejectedValue(new Error('database down'));
    const { res, sent } = fakeResponse();
    await new UserController().me({ user: { _id: 'x', role: 'user' } } as Request, res);
    expect(sent.status).toBe(500);
    expect(sent.body).toEqual({ status: 'fail', message: 'Something went wrong. Try again.' });
  });

  test('removeMe answers 404 "User not found." when the user vanished after authenticate', async () => {
    jest.spyOn(userAdmin, 'remove').mockResolvedValue(false);
    const { res, sent } = fakeResponse();
    await new UserController().removeMe({ user: { _id: 'x', role: 'user' } } as Request, res);
    expect(sent.status).toBe(404);
    expect(sent.body).toEqual({ status: 'fail', message: 'User not found.' });
  });

  test('removeMe answers 500 without the error text when the database fails', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(userAdmin, 'remove').mockRejectedValue(new Error('database down'));
    const { res, sent } = fakeResponse();
    await new UserController().removeMe({ user: { _id: 'x', role: 'user' } } as Request, res);
    expect(sent.status).toBe(500);
    expect(sent.body).toEqual({ status: 'fail', message: 'Something went wrong. Try again.' });
  });

  test.each([
    ['listUsers', 'list'],
    ['setRole', 'setRole'],
    ['removeUser', 'remove'],
  ] as const)(
    '%s answers 500 without the error text when the database fails',
    async (name, call) => {
      jest.spyOn(userAdmin, call).mockRejectedValue(new Error('database down'));
      const { res, sent } = fakeResponse();
      const req = {
        params: { id: 'x' },
        query: {},
        body: { role: 'admin' },
        user: { _id: 'y', role: 'admin' },
      } as unknown as Request;
      await new UserController()[name](req, res);
      expect(sent.status).toBe(500);
      expect(sent.body).toEqual({ status: 'fail', message: 'Something went wrong. Try again.' });
    },
  );
});
