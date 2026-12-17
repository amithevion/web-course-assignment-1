import { UnauthorizedError } from '../../common/errors/index.js';
import type { AuthResult, Role, UserDto } from '../../contracts/dto.js';
import { exceedsPasswordBytes } from '../users/password-rules.js';
import type { CreateUserInput } from '../users/user.service.js';
import { BAD_CREDENTIALS_MESSAGE } from './auth.schemas.js';
import type { LoginBody, RegisterBody } from './auth.schemas.js';

export interface AuthService {
  register(input: RegisterBody): Promise<AuthResult>;
  login(input: LoginBody): Promise<AuthResult>;
}

export interface AuthServiceDeps {
  users: {
    createUser(input: CreateUserInput): Promise<UserDto>;
    verifyCredentials(email: string, password: string): Promise<UserDto | null>;
  };
  signToken(user: { id: string; role: Role }): string;
  /** Echoed in AuthResult so clients know how long the token lasts. */
  expiresIn: string;
}

export function createAuthService({ users, signToken, expiresIn }: AuthServiceDeps): AuthService {
  const toResult = (user: UserDto): AuthResult => ({
    user,
    token: signToken({ id: user.id, role: user.role }),
    expiresIn,
  });

  return {
    async register({ name, email, password }) {
      // The role is fixed here, so no request body can choose it (INV-10).
      const user = await users.createUser({ name, email, password, role: 'user' });
      return toResult(user);
    },

    async login({ email, password }) {
      // bcrypt reads only the first 72 bytes, so P plus any suffix would match P. No stored
      // password can be longer (register refuses it), so answer as for any wrong password.
      if (exceedsPasswordBytes(password)) throw new UnauthorizedError(BAD_CREDENTIALS_MESSAGE);
      const user = await users.verifyCredentials(email, password);
      if (!user) throw new UnauthorizedError(BAD_CREDENTIALS_MESSAGE);
      return toResult(user);
    },
  };
}
