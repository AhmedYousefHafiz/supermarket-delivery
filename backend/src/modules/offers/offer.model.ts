import { model, Schema } from 'mongoose';
import type { HydratedDocument } from 'mongoose';

/** A promotional "best offer" banner shown at the top of the customer screen. */
export interface IOffer {
  titleAr: string;
  titleEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  imageUrl?: string;
  /** Hidden from customers after this time. */
  endsAt?: Date;
  sortOrder: number;
  isActive: boolean;
}

export type OfferDoc = HydratedDocument<IOffer>;

const offerSchema = new Schema<IOffer>(
  {
    titleAr: { type: String, required: true, trim: true, maxlength: 120 },
    titleEn: { type: String, required: true, trim: true, maxlength: 120 },
    descriptionAr: { type: String, trim: true, maxlength: 300 },
    descriptionEn: { type: String, trim: true, maxlength: 300 },
    imageUrl: { type: String, trim: true, maxlength: 500 },
    endsAt: { type: Date },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
offerSchema.index({ isActive: 1, sortOrder: 1 });

export const OfferModel = model<IOffer>('Offer', offerSchema);
