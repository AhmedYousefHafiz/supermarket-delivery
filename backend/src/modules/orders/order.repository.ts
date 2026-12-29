import { randomInt } from 'node:crypto';
import type { QueryFilter } from 'mongoose';
import type { Page, Pagination } from '../../core/http/pagination.js';
import { skipOf } from '../../core/http/pagination.js';
import { OrderModel } from './order.model.js';
import type { IOrder, OrderDoc } from './order.model.js';

const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const generateOrderCode = (): string =>
  `ORD-${Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')}`;

const isDuplicateOn = (error: unknown, field: string): boolean =>
  typeof error === 'object' &&
  error !== null &&
  (error as { code?: number }).code === 11000 &&
  field in ((error as { keyPattern?: Record<string, unknown> }).keyPattern ?? {});

export type NewOrder = Pick<IOrder, 'customerId' | 'itemsText' | 'address' | 'source'> &
  Partial<Pick<IOrder, 'items'>> &
  Partial<Pick<IOrder, 'externalId'>>;

export class OrderRepository {
  findById(id: string): Promise<OrderDoc | null> {
    return OrderModel.findById(id)
      .populate('customerId', 'fullName mobile code')
      .populate('assignedTo', 'fullName')
      .exec();
  }

  findByExternalId(externalId: string): Promise<OrderDoc | null> {
    return OrderModel.findOne({ externalId }).exec();
  }

  /** Retries on the rare order-code collision; a duplicate externalId propagates as 11000. */
  async create(data: NewOrder): Promise<OrderDoc> {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await OrderModel.create({
          ...data,
          code: generateOrderCode(),
          statusHistory: [{ status: 'pending', at: new Date() }],
        });
      } catch (error) {
        if (!isDuplicateOn(error, 'code')) throw error;
      }
    }
    throw new Error('Could not allocate a unique order code');
  }

  async list(filter: QueryFilter<IOrder>, pagination: Pagination): Promise<Page<OrderDoc>> {
    const [items, total] = await Promise.all([
      OrderModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skipOf(pagination))
        .limit(pagination.limit)
        .populate('customerId', 'fullName mobile code')
        .populate('assignedTo', 'fullName')
        .exec(),
      OrderModel.countDocuments(filter).exec(),
    ]);
    return { items, total };
  }
}
