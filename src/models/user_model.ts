import mongoose from 'mongoose';
import { Role } from '../contracts/dto';

export interface IUser {
  email: string;
  name: string;
  password: string;
  role: Role;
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
    // A stale save() fails, which keeps a refresh token single use.
    optimisticConcurrency: true,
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
