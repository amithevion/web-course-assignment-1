import type { Role } from '../contracts/dto';

declare global {
  namespace Express {
    /** The authenticated caller, set by `authenticate`. Role is read from the database. */
    interface AuthUser {
      id: string;
      role: Role;
    }

    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
