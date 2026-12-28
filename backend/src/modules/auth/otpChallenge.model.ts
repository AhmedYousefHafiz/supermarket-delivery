import { model, Schema } from 'mongoose';
import type { HydratedDocument } from 'mongoose';

/** Pending customer OTP. Only a keyed hash of the code is stored, never the code itself. */
export interface IOtpChallenge {
  mobile: string;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  lastSentAt: Date;
  sendWindowStartedAt: Date;
  sendCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export type OtpChallengeDoc = HydratedDocument<IOtpChallenge>;

const otpChallengeSchema = new Schema<IOtpChallenge>(
  {
    mobile: { type: String, required: true, unique: true },
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, required: true },
    sendWindowStartedAt: { type: Date, required: true },
    sendCount: { type: Number, default: 1 },
  },
  { timestamps: true },
);

// Kept for an hour after expiry so the hourly send limit survives code expiry.
otpChallengeSchema.index({ sendWindowStartedAt: 1 }, { expireAfterSeconds: 3600 });

export const OtpChallengeModel = model<IOtpChallenge>('OtpChallenge', otpChallengeSchema);
