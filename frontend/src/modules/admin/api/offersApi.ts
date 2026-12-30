import { env } from '../../../core/config/env';
import { httpClient, unwrap } from '../../../core/api/httpClient';

export interface Offer {
  id: string;
  titleAr: string;
  titleEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  imageUrl?: string;
  endsAt?: string;
  sortOrder: number;
  isActive: boolean;
}

/** `null` clears an optional field when editing. */
export interface OfferInput {
  titleAr: string;
  titleEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  imageUrl: string | null;
  endsAt: string | null;
  sortOrder: number;
  isActive: boolean;
}

/** Customers get active, unexpired offers; staff get all of them. */
export async function listOffers(): Promise<Offer[]> {
  if (env.useMocks) return [];
  return unwrap<Offer[]>(httpClient.get('/offers'));
}

export function saveOffer(input: OfferInput, existing?: Offer): Promise<Offer> {
  if (existing) return unwrap<Offer>(httpClient.patch(`/offers/${existing.id}`, input));
  const create = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== null));
  return unwrap<Offer>(httpClient.post('/offers', create));
}

export async function deleteOffer(id: string): Promise<void> {
  await httpClient.delete(`/offers/${id}`);
}
