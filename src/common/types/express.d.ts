import type { Role } from '../../contracts/dto.js';

declare global {
  namespace Express {
    /** The authenticated caller, set by `authenticate`. Role is read from the database. */
    interface AuthUser {
      id: string;
      role: Role;
    }

    interface Request {
      user?: AuthUser;
      /** Parsed input from `validate`; typed per route by `defineRoute`. */
      validated?: {
        params?: unknown;
        query?: unknown;
        body?: unknown;
      };
    }
  }
}

export {};
