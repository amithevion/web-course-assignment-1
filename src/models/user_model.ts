import mongoose from 'mongoose';
import type { Role } from '../contracts/dto';

export interface IUser {
  email: string;
  name: string;
  /** bcrypt hash; never selected unless asked for (AD-12) */
  password: string;
  role: Role;
  /** Valid refresh tokens, one per signed-in device; never selected unless asked for (INV-8) */
  refresh_tokens: string[];
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new mongoose.Schema<IUser>(
  {
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user', required: true },
    refresh_tokens: { type: [String], default: [], select: false },
  },
  {
    timestamps: true,
    // Every `save()` checks `__v` and fails with a VersionError when another request saved the
    // user first. Refresh and logout rely on it to keep a refresh token single use (row U8);
    // see `retryOnVersionError` in user_service.ts.
    optimisticConcurrency: true,
    // Safety net: whatever route sends a user document never sends the hash or the tokens (INV-8).
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.password;
        delete ret.refresh_tokens;
        return ret;
      },
    },
  },
);

const User = mongoose.model<IUser>('User', userSchema);

export default User;
