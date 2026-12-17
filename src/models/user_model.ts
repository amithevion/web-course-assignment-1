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
  { timestamps: true },
);

const User = mongoose.model<IUser>('User', userSchema);

export default User;
