import { model, Schema } from 'mongoose';
import type { HydratedDocument, Types } from 'mongoose';
import { geoPointSchema } from '../../core/db/geoPoint.js';
import type { GeoPoint } from '../../core/db/geoPoint.js';

export interface IAddress {
  customerId: Types.ObjectId;
  label?: string;
  country: string;
  city: string;
  area: string;
  street: string;
  building?: string;
  floor?: string;
  apartment?: string;
  landmark?: string;
  location?: GeoPoint;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type AddressDoc = HydratedDocument<IAddress>;

const addressSchema = new Schema<IAddress>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    label: { type: String, trim: true, maxlength: 40 },
    country: { type: String, required: true, trim: true, default: 'Egypt' },
    city: { type: String, required: true, trim: true, maxlength: 80 },
    area: { type: String, required: true, trim: true, maxlength: 80 },
    street: { type: String, required: true, trim: true, maxlength: 160 },
    building: { type: String, trim: true, maxlength: 40 },
    floor: { type: String, trim: true, maxlength: 20 },
    apartment: { type: String, trim: true, maxlength: 20 },
    landmark: { type: String, trim: true, maxlength: 160 },
    location: { type: geoPointSchema, required: false },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

addressSchema.index({ location: '2dsphere' });
// At most one default address per customer, enforced by the database.
addressSchema.index(
  { customerId: 1 },
  { unique: true, partialFilterExpression: { isDefault: true }, name: 'one_default_per_customer' },
);

export const AddressModel = model<IAddress>('Address', addressSchema);
