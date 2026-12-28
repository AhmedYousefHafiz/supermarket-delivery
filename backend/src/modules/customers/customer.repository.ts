import { randomInt } from 'node:crypto';
import type { QueryFilter } from 'mongoose';
import type { Page, Pagination } from '../../core/http/pagination.js';
import { skipOf } from '../../core/http/pagination.js';
import { CustomerModel } from './customer.model.js';
import type { CustomerDoc, ICustomer } from './customer.model.js';

// Crockford base32 without ambiguous characters.
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export const generateCustomerCode = (): string =>
  `CUS-${Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')}`;

const isDuplicateOn = (error: unknown, field: string): boolean =>
  typeof error === 'object' &&
  error !== null &&
  (error as { code?: number }).code === 11000 &&
  field in ((error as { keyPattern?: Record<string, unknown> }).keyPattern ?? {});

export type NewCustomer = Pick<ICustomer, 'mobile' | 'fullName' | 'registeredVia'> &
  Partial<Pick<ICustomer, 'email' | 'alternativeMobile' | 'isMobileVerified' | 'status'>>;

export class CustomerRepository {
  findById(id: string): Promise<CustomerDoc | null> {
    return CustomerModel.findById(id).exec();
  }

  findByMobile(mobile: string): Promise<CustomerDoc | null> {
    return CustomerModel.findOne({ mobile }).exec();
  }

  /** Retries on the (rare) customer-code collision; mobile/email duplicates propagate as 11000. */
  async create(data: NewCustomer): Promise<CustomerDoc> {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await CustomerModel.create({ ...data, code: generateCustomerCode() });
      } catch (error) {
        if (!isDuplicateOn(error, 'code')) throw error;
      }
    }
    throw new Error('Could not allocate a unique customer code');
  }

  async search(filter: QueryFilter<ICustomer>, pagination: Pagination): Promise<Page<CustomerDoc>> {
    const [items, total] = await Promise.all([
      CustomerModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skipOf(pagination))
        .limit(pagination.limit)
        .exec(),
      CustomerModel.countDocuments(filter).exec(),
    ]);
    return { items, total };
  }
}
