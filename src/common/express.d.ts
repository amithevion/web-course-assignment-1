import { Role } from '../contracts/dto';

declare global {
  namespace Express {
    interface AuthUser {
      _id: string;
      role: Role;
    }

    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
