import { model, Schema } from 'mongoose';
import type { HydratedDocument, Types } from 'mongoose';
import { geoPointSchema } from '../../core/db/geoPoint.js';
import type { GeoPoint } from '../../core/db/geoPoint.js';

export interface IBranch {
  code: string;
  name: string;
  phone?: string;
  address: { city: string; area: string; street: string };
  location?: GeoPoint;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type BranchDoc = HydratedDocument<IBranch>;
export type BranchId = Types.ObjectId;

const branchSchema = new Schema<IBranch>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 20,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, trim: true },
    address: {
      city: { type: String, required: true, trim: true },
      area: { type: String, required: true, trim: true },
      street: { type: String, required: true, trim: true },
    },
    location: { type: geoPointSchema, required: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

branchSchema.index({ location: '2dsphere' });
branchSchema.index({ isActive: 1, name: 1 });

export const BranchModel = model<IBranch>('Branch', branchSchema);
