import { model, Schema } from 'mongoose';
import type { HydratedDocument } from 'mongoose';

export const CUSTOMER_STATUSES = ['active', 'inactive', 'blocked'] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

export interface ICustomer {
  code: string;
  mobile: string;
  alternativeMobile?: string;
  fullName: string;
  email?: string;
  isMobileVerified: boolean;
  status: CustomerStatus;
  registeredVia: 'otp' | 'mobile' | 'employee' | 'whatsapp';
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type CustomerDoc = HydratedDocument<ICustomer>;

const E164 = /^\+201[0125]\d{8}$/;

const customerSchema = new Schema<ICustomer>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, immutable: true },
    mobile: { type: String, required: true, unique: true, match: [E164, 'Invalid E.164 mobile'] },
    alternativeMobile: { type: String, match: [E164, 'Invalid E.164 mobile'] },
    fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    email: { type: String, lowercase: true, trim: true },
    isMobileVerified: { type: Boolean, default: false },
    status: { type: String, enum: CUSTOMER_STATUSES, default: 'active', required: true },
    registeredVia: {
      type: String,
      enum: ['otp', 'mobile', 'employee', 'whatsapp'],
      required: true,
    },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

customerSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } },
);
customerSchema.index({ fullName: 1 });
customerSchema.index({ status: 1, createdAt: -1 });

export const CustomerModel = model<ICustomer>('Customer', customerSchema);
