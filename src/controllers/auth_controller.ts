import type { Response } from 'express';
import { UnauthorizedError } from '../common/errors';
import { exceedsPasswordBytes } from '../common/password_rules';
import { config } from '../config/env';
import type { AuthResult, UserDto } from '../contracts/dto';
import { BAD_CREDENTIALS_MESSAGE } from '../schemas/auth_schemas';
import type { LoginBody, RegisterBody } from '../schemas/auth_schemas';
import { signAccessToken } from '../services/token_service';
import { createUser, verifyCredentials } from '../services/user_service';

type WithBody<T> = { validated: { body: T } };

/**
 * Register and log in. It is not a resource, so unlike the other controllers it does not extend
 * `BaseController`; it uses the user service for the users collection.
 */
export class AuthController {
  /** Creates a `user` and returns it with a token. The role is fixed here, so no body can choose it (INV-10). */
  async registerUser({ name, email, password }: RegisterBody): Promise<AuthResult> {
    return this.toResult(await createUser({ name, email, password, role: 'user' }));
  }

  /** The user and a token for a matching email and password; 401 for any other case. */
  async loginUser({ email, password }: LoginBody): Promise<AuthResult> {
    // bcrypt reads only the first 72 bytes, so P plus any suffix would match P. No stored
    // password can be longer (register refuses it), so answer as for any wrong password.
    if (exceedsPasswordBytes(password)) throw new UnauthorizedError(BAD_CREDENTIALS_MESSAGE);
    const user = await verifyCredentials(email, password);
    if (!user) throw new UnauthorizedError(BAD_CREDENTIALS_MESSAGE);
    return this.toResult(user);
  }

  async register(req: WithBody<RegisterBody>, res: Response): Promise<void> {
    res.status(201).json(await this.registerUser(req.validated.body));
  }

  async login(req: WithBody<LoginBody>, res: Response): Promise<void> {
    res.status(200).json(await this.loginUser(req.validated.body));
  }

  private toResult(user: UserDto): AuthResult {
    return {
      user,
      token: signAccessToken({ id: user.id, role: user.role }),
      // Echoed so clients know how long the token lasts.
      expiresIn: config.JWT_EXPIRES_IN,
    };
  }
}

export const authController = new AuthController();
