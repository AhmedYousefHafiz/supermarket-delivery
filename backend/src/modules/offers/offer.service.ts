import type { Actor } from '../../core/auth/actor.js';
import { NotFoundError } from '../../core/errors/AppError.js';
import { OfferModel } from './offer.model.js';
import type { OfferDoc } from './offer.model.js';
import type { CreateOfferInput, UpdateOfferInput } from './offer.schema.js';

const canManage = (actor: Actor): boolean =>
  actor.kind === 'employee' && ['admin', 'manager', 'sales'].includes(actor.role);

export const toPublicOffer = (o: OfferDoc) => ({
  id: o.id,
  titleAr: o.titleAr,
  titleEn: o.titleEn,
  descriptionAr: o.descriptionAr,
  descriptionEn: o.descriptionEn,
  imageUrl: o.imageUrl,
  endsAt: o.endsAt,
  sortOrder: o.sortOrder,
  isActive: o.isActive,
});

export class OfferService {
  /** Staff see every offer; customers only active, unexpired ones. */
  async list(actor: Actor) {
    const filter = canManage(actor)
      ? {}
      : {
          isActive: true,
          $or: [{ endsAt: { $exists: false } }, { endsAt: null }, { endsAt: { $gt: new Date() } }],
        };
    const offers = await OfferModel.find(filter).sort({ sortOrder: 1, createdAt: -1 }).exec();
    return offers.map(toPublicOffer);
  }

  async create(input: CreateOfferInput) {
    return toPublicOffer(await OfferModel.create(input));
  }

  async update(id: string, input: UpdateOfferInput) {
    const set: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value === null) unset[key] = 1;
      else set[key] = value;
    }
    const offer = await OfferModel.findByIdAndUpdate(
      id,
      {
        ...(Object.keys(set).length > 0 ? { $set: set } : {}),
        ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
      },
      { returnDocument: 'after', runValidators: true },
    ).exec();
    if (!offer) throw new NotFoundError('Offer not found');
    return toPublicOffer(offer);
  }

  async remove(id: string) {
    const deleted = await OfferModel.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundError('Offer not found');
  }
}
