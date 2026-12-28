import { model, Schema } from 'mongoose';
import type { HydratedDocument, Types } from 'mongoose';
import { EMPLOYEE_ROLES } from '../../core/auth/roles.js';
import type { EmployeeRole } from '../../core/auth/roles.js';

export interface IUser {
  email: string;
  mobile?: string;
  fullName: string;
  passwordHash: string;
  role: EmployeeRole;
  branchIds: Types.ObjectId[];
  isActive: boolean;
  failedLoginAttempts: number;
  lockedUntil?: Date;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDoc = HydratedDocument<IUser>;

const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    mobile: { type: String, trim: true, match: [/^\+201[0125]\d{8}$/, 'Invalid E.164 mobile'] },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: EMPLOYEE_ROLES, required: true },
    branchIds: { type: [{ type: Schema.Types.ObjectId, ref: 'Branch' }], default: [] },
    isActive: { type: Boolean, default: true },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

userSchema.pre('validate', function () {
  if (this.role !== 'admin' && this.branchIds.length === 0) {
    this.invalidate('branchIds', 'Non-admin employees must be assigned to at least one branch');
  }
});

// Unique only when present, so employees without a mobile do not collide on null.
userSchema.index(
  { mobile: 1 },
  { unique: true, partialFilterExpression: { mobile: { $type: 'string' } } },
);
userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ branchIds: 1 });
userSchema.index({ fullName: 1 });

export const UserModel = model<IUser>('User', userSchema);
