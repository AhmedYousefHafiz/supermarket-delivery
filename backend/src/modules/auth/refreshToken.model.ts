import { model, Schema } from 'mongoose';
import type { HydratedDocument, Types } from 'mongoose';
import type { PrincipalKind } from '../../core/auth/roles.js';

export interface IRefreshToken {
  tokenHash: string;
  subjectKind: PrincipalKind;
  subjectId: Types.ObjectId;
  /** All tokens descending from one login share a family; reuse of a rotated token revokes it. */
  familyId: string;
  expiresAt: Date;
  revokedAt?: Date;
  replacedByHash?: string;
  userAgent?: string;
  ip?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type RefreshTokenDoc = HydratedDocument<IRefreshToken>;

const refreshTokenSchema = new Schema<IRefreshToken>(
  {
    tokenHash: { type: String, required: true, unique: true },
    subjectKind: { type: String, enum: ['employee', 'customer'], required: true },
    subjectId: { type: Schema.Types.ObjectId, required: true },
    familyId: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    replacedByHash: { type: String },
    userAgent: { type: String, maxlength: 300 },
    ip: { type: String, maxlength: 64 },
  },
  { timestamps: true },
);

refreshTokenSchema.index({ subjectKind: 1, subjectId: 1 });
// MongoDB removes expired tokens automatically.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshTokenModel = model<IRefreshToken>('RefreshToken', refreshTokenSchema);
