import type { QueryFilter, Types } from 'mongoose';
import type { Actor } from '../../core/auth/actor.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../core/errors/AppError.js';
import { escapeRegex, paginationMeta } from '../../core/http/pagination.js';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import { AddressModel } from '../addresses/address.model.js';
import type { AddressDoc } from '../addresses/address.model.js';
import { ProductModel } from '../catalog/catalog.model.js';
import { CustomerModel } from '../customers/customer.model.js';
import type { IOrder, IOrderItem, OrderDoc } from './order.model.js';
import type { OrderRepository } from './order.repository.js';
import type { ListOrdersQuery, PlaceOrderInput, UpdateOrderStatusInput } from './order.schema.js';

interface PopulatedCustomer {
  _id: Types.ObjectId;
  fullName: string;
  mobile: string;
  code: string;
}

export const toPublicOrder = (order: OrderDoc) => {
  const populated = order.populated('customerId') !== undefined;
  const customer = populated ? (order.customerId as unknown as PopulatedCustomer) : undefined;
  return {
    id: order.id,
    code: order.code,
    status: order.status,
    source: order.source,
    itemsText: order.itemsText,
    items: order.items.map((i) => ({
      productId: i.productId.toString(),
      nameAr: i.nameAr,
      unit: i.unit,
      price: i.price,
      quantity: i.quantity,
    })),
    address: {
      addressId: order.address.addressId?.toString(),
      text: order.address.text,
      location: order.address.location,
    },
    customer: customer
      ? { id: customer._id.toString(), fullName: customer.fullName, mobile: customer.mobile }
      : { id: order.customerId.toString() },
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
};

export const addressText = (a: AddressDoc): string =>
  [
    [a.building, a.street].filter(Boolean).join(' '),
    a.area,
    a.city,
    a.floor ? `Floor ${a.floor}` : '',
    a.apartment ? `Apt ${a.apartment}` : '',
    a.landmark ?? '',
  ]
    .filter(Boolean)
    .join(', ');

const TERMINAL = new Set(['delivered', 'cancelled']);

export class OrderService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly audit: AuditService,
  ) {}

  async list(query: ListOrdersQuery) {
    const filter: QueryFilter<IOrder> = {};
    if (query.status) filter.status = query.status;
    if (query.q) {
      const regex = new RegExp(escapeRegex(query.q), 'i');
      const customers = await CustomerModel.find({ $or: [{ fullName: regex }, { mobile: regex }] })
        .select('_id')
        .limit(200)
        .lean();
      filter.$or = [
        { code: regex },
        { itemsText: regex },
        { customerId: { $in: customers.map((c) => c._id) } },
      ];
    }
    const page = await this.orders.list(filter, query);
    return { items: page.items.map(toPublicOrder), meta: paginationMeta(query, page.total) };
  }

  /** A customer's own orders, newest first; never exposes anyone else's. */
  async listForCustomer(actor: Actor, limit: number) {
    const page = await this.orders.list({ customerId: actor.sub }, { page: 1, limit });
    return page.items.map(toPublicOrder);
  }

  /** Customer checkout: prices are read server-side so the client cannot set them. */
  async place(actor: Actor, input: PlaceOrderInput, ctx: RequestContext) {
    const customer = await CustomerModel.findById(actor.sub).exec();
    if (!customer || customer.status !== 'active') {
      throw new ForbiddenError('This customer cannot place orders');
    }
    const quantities = new Map<string, number>();
    for (const item of input.items) {
      quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
    }
    const products = await ProductModel.find({
      _id: { $in: [...quantities.keys()] },
      isActive: true,
    }).exec();
    if (products.length !== quantities.size) {
      throw new BadRequestError('One or more products are unavailable');
    }

    let address: IOrder['address'];
    if (input.addressId) {
      const saved = await AddressModel.findById(input.addressId).exec();
      if (!saved || !saved.customerId.equals(customer._id)) {
        throw new NotFoundError('Address not found');
      }
      address = { addressId: saved._id, text: addressText(saved), location: saved.location };
    } else {
      address = { text: input.addressText! };
    }

    const items = products.map((p) => ({
      productId: p._id,
      nameAr: p.nameAr,
      unit: p.unit,
      price: p.price,
      quantity: quantities.get(p.id)!,
    }));
    const total = items.reduce((sum, i) => sum + i.quantity * i.price, 0);
    const lines = items.map(
      (i) =>
        `${i.quantity} x ${i.nameAr}${i.unit ? ` (${i.unit})` : ''} - ${i.quantity * i.price} EGP`,
    );

    await this.reserveStock(items);
    let order;
    try {
      order = await this.orders.create({
        customerId: customer._id,
        itemsText: `${lines.join('\n')}\nTotal: ${total} EGP`,
        items,
        address,
        source: 'app',
      });
    } catch (error) {
      await this.releaseStock(items);
      throw error;
    }
    await this.audit.record({
      action: 'order.created',
      actorKind: 'customer',
      actorId: customer._id,
      targetType: 'order',
      targetId: order._id,
      metadata: { source: 'app', items: input.items.length },
      ...ctx,
    });
    return toPublicOrder(order);
  }

  /** Atomic per-product deduction; rolls back earlier lines if any product runs short. */
  private async reserveStock(items: Pick<IOrderItem, 'productId' | 'quantity' | 'nameAr'>[]) {
    const done: typeof items = [];
    for (const item of items) {
      const res = await ProductModel.updateOne(
        { _id: item.productId, isActive: true, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
      ).exec();
      if (res.modifiedCount !== 1) {
        await this.releaseStock(done);
        throw new ConflictError(`Not enough stock for ${item.nameAr}`);
      }
      done.push(item);
    }
  }

  private async releaseStock(items: Pick<IOrderItem, 'productId' | 'quantity'>[]) {
    for (const item of items) {
      await ProductModel.updateOne(
        { _id: item.productId },
        { $inc: { stock: item.quantity } },
      ).exec();
    }
  }

  async getById(id: string) {
    const order = await this.orders.findById(id);
    if (!order) throw new NotFoundError('Order not found');
    return toPublicOrder(order);
  }

  async updateStatus(actor: Actor, id: string, input: UpdateOrderStatusInput, ctx: RequestContext) {
    const order = await this.orders.findById(id);
    if (!order) throw new NotFoundError('Order not found');
    if (order.status === input.status) return toPublicOrder(order);
    if (TERMINAL.has(order.status)) {
      throw new BadRequestError(`A ${order.status} order cannot be changed`);
    }
    const from = order.status;
    order.status = input.status;
    await order.save();
    if (input.status === 'cancelled') await this.releaseStock(order.items);
    await this.audit.record({
      action: 'order.status_changed',
      actorKind: 'employee',
      actorId: actor.sub,
      targetType: 'order',
      targetId: order._id,
      metadata: { from, to: input.status },
      ...ctx,
    });
    return toPublicOrder(order);
  }
}
