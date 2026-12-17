import mongoose from 'mongoose';
import { TEST_PASSWORD } from './factories';
import { api } from './api';

export interface Session {
  accessToken: string;
  refreshToken: string;
}

/** Logs in through the API (as a client would) and returns the token pair. */
export async function loginAs(email: string, password: string = TEST_PASSWORD): Promise<Session> {
  const res = await api().post('/api/v1/auth/login').send({ email, password }).expect(200);
  return { accessToken: res.body.accessToken, refreshToken: res.body.refreshToken };
}

/** The refresh tokens stored for a user, read straight from the users collection. */
export async function storedRefreshTokens(userId: string): Promise<string[]> {
  const doc = await mongoose.connection
    .collection('users')
    .findOne({ _id: new mongoose.Types.ObjectId(userId) });
  return (doc?.refresh_tokens as string[] | undefined) ?? [];
}

/** Posts a refresh token to `POST /auth/refresh`. */
export const refresh = (refreshToken: unknown) =>
  api().post('/api/v1/auth/refresh').send({ refreshToken });

/** Posts a refresh token to `POST /auth/logout`. */
export const logout = (refreshToken: unknown) =>
  api().post('/api/v1/auth/logout').send({ refreshToken });
