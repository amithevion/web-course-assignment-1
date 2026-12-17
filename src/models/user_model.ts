import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import type { Role } from '../contracts/dto';

export interface UserAttrs {
  email: string;
  name: string;
  /** bcrypt hash; never selected unless asked for (AD-12) */
  passwordHash: string;
  role: Role;
  /** Valid refresh tokens, one per signed-in device; never selected unless asked for (INV-8) */
  refreshTokens: string[];
  createdAt: Date;
  updatedAt: Date;
}

export const userSchema = new Schema<UserAttrs>(
  {
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user', required: true },
    refreshTokens: { type: [String], default: [], select: false },
  },
  { timestamps: true },
);

export const UserModel: Model<UserAttrs> =
  (mongoose.models.User as Model<UserAttrs> | undefined) ??
  mongoose.model<UserAttrs>('User', userSchema);
