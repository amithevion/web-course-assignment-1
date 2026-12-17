import { UnauthorizedError } from '../../common/errors/index.js';
import type { AuthResult, Role, UserDto } from '../../contracts/dto.js';
import type { CreateUserInput } from '../users/user.service.js';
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

export const BAD_CREDENTIALS_MESSAGE = 'Email or password is incorrect.';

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
      const user = await users.verifyCredentials(email, password);
      if (!user) throw new UnauthorizedError(BAD_CREDENTIALS_MESSAGE);
      return toResult(user);
    },
  };
}
