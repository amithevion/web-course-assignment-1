import type { Response } from 'express';
import { UnauthorizedError } from '../common/errors';
import { exceedsPasswordBytes } from '../common/password_rules';
import { config } from '../config/env';
import type { AuthResult, Role, TokenPair, UserDto } from '../contracts/dto';
import { BAD_CREDENTIALS_MESSAGE } from '../schemas/auth_schemas';
import type { LoginBody, RefreshBody, RegisterBody } from '../schemas/auth_schemas';
import {
  SESSION_EXPIRED_MESSAGE,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../services/token_service';
import {
  clearRefreshTokens,
  consumeRefreshToken,
  createUser,
  rotateRefreshToken,
  storeRefreshToken,
  verifyCredentials,
} from '../services/user_service';

type WithBody<T> = { validated: { body: T } };

/**
 * Register, log in, refresh and log out (lecture 02 A). It is not a resource, so unlike the
 * other controllers it does not extend `BaseController`; it uses the user service for the
 * users collection.
 */
export class AuthController {
  /** Creates a `user` and returns it, with no tokens. The role is fixed here, so no body can choose it (INV-10). */
  async registerUser({ name, email, password }: RegisterBody): Promise<UserDto> {
    return createUser({ name, email, password, role: 'user' });
  }

  /** The user and a new token pair for a matching email and password; 401 for any other case. */
  async loginUser({ email, password }: LoginBody): Promise<AuthResult> {
    // bcrypt reads only the first 72 bytes, so P plus any suffix would match P. No stored
    // password can be longer (register refuses it), so answer as for any wrong password.
    if (exceedsPasswordBytes(password)) throw new UnauthorizedError(BAD_CREDENTIALS_MESSAGE);
    const user = await verifyCredentials(email, password);
    if (!user) throw new UnauthorizedError(BAD_CREDENTIALS_MESSAGE);
    return { user, ...(await this.issueTokens(user)) };
  }

  /**
   * Rotates a refresh token into a new pair. The next refresh token is signed first, then one
   * atomic write replaces the posted one with it (removed, new one appended). If that write finds the posted token gone, it was
   * never stored or was used before, which means it may have been stolen, so every refresh
   * token of that user is cleared.
   */
  async refreshTokens({ refreshToken }: RefreshBody): Promise<TokenPair> {
    const { sub } = verifyRefreshToken(refreshToken);
    const next = signRefreshToken(sub);
    const user = await rotateRefreshToken(sub, refreshToken, next);
    if (!user) return this.rejectReuse(sub);
    // The role comes from the same write, so a promotion or demotion shows in the new access token.
    return {
      accessToken: signAccessToken({ id: sub, role: user.role }),
      refreshToken: next,
      // Echoed so clients know how long the access token lasts.
      expiresIn: config.TOKEN_EXPIRATION,
    };
  }

  /**
   * Invalidates one refresh token. A validly signed token that is not stored was used before or
   * never issued, so it counts as reuse, exactly as in refresh: every refresh token of that
   * user is cleared and the answer is 401.
   */
  async logoutToken({ refreshToken }: RefreshBody): Promise<void> {
    const { sub } = verifyRefreshToken(refreshToken);
    if (!(await consumeRefreshToken(sub, refreshToken))) await this.rejectReuse(sub);
  }

  async register(req: WithBody<RegisterBody>, res: Response): Promise<void> {
    res.status(201).json(await this.registerUser(req.validated.body));
  }

  async login(req: WithBody<LoginBody>, res: Response): Promise<void> {
    res.status(200).json(await this.loginUser(req.validated.body));
  }

  async refresh(req: WithBody<RefreshBody>, res: Response): Promise<void> {
    res.status(200).json(await this.refreshTokens(req.validated.body));
  }

  async logout(req: WithBody<RefreshBody>, res: Response): Promise<void> {
    await this.logoutToken(req.validated.body);
    res.status(204).end();
  }

  /** A refresh token that is not stored may have been stolen: forget all of the user's, answer 401. */
  private async rejectReuse(userId: string): Promise<never> {
    await clearRefreshTokens(userId);
    throw new UnauthorizedError(SESSION_EXPIRED_MESSAGE);
  }

  /** Signs a pair and stores the refresh token on the user, one entry per device. */
  private async issueTokens(user: { id: string; role: Role }): Promise<TokenPair> {
    const refreshToken = signRefreshToken(user.id);
    await storeRefreshToken(user.id, refreshToken);
    return {
      accessToken: signAccessToken(user),
      refreshToken,
      // Echoed so clients know how long the access token lasts.
      expiresIn: config.TOKEN_EXPIRATION,
    };
  }
}

export const authController = new AuthController();
