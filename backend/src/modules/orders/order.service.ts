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
import { effectivePrice, ProductModel } from '../catalog/catalog.model.js';
import { UserModel } from '../users/user.model.js';
import { CustomerModel } from '../customers/customer.model.js';
import { OrderModel } from './order.model.js';
import type { IOrder, IOrderItem, OrderDoc, OrderStatus } from './order.model.js';
import type { OrderRepository } from './order.repository.js';
import type {
  AssignOrderInput,
  EditOrderInput,
  ListOrdersQuery,
  PlaceOrderInput,
  StaffPlaceOrderInput,
  UpdateOrderStatusInput,
} from './order.schema.js';

interface PopulatedCustomer {
  _id: Types.ObjectId;
  fullName: string;
  mobile: string;
  code: string;
}

const assignedIdOf = (order: OrderDoc): string | undefined => {
  if (!order.assignedTo) return undefined;
  return order.populated('assignedTo') !== undefined
    ? (order.assignedTo as unknown as { _id: Types.ObjectId })._id.toString()
    : order.assignedTo.toString();
};

/** Orders created before history tracking get a best-effort history from their timestamps. */
const historyOf = (order: OrderDoc) => {
  const recorded = order.statusHistory ?? [];
  if (recorded.length > 0) return recorded.map((h) => ({ status: h.status, at: h.at }));
  const legacy = [{ status: 'pending' as OrderStatus, at: order.createdAt }];
  if (order.status !== 'pending') legacy.push({ status: order.status, at: order.updatedAt });
  return legacy;
};

export const toPublicOrder = (order: OrderDoc) => {
  const populated = order.populated('customerId') !== undefined;
  const customer = populated ? (order.customerId as unknown as PopulatedCustomer) : undefined;
  return {
    id: order.id,
    code: order.code,
    status: order.status,
    statusHistory: historyOf(order),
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
    assignedTo: order.assignedTo
      ? {
          id: assignedIdOf(order)!,
          fullName:
            order.populated('assignedTo') !== undefined
              ? (order.assignedTo as unknown as { fullName: string }).fullName
              : undefined,
        }
      : null,
    customer: customer
      ? { id: customer._id.toString(), fullName: customer.fullName, mobile: customer.mobile }
      : { id: order.customerId.toString() },
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
};

const itemsTextOf = (items: IOrderItem[]): string => {
  const total = items.reduce((sum, i) => sum + i.quantity * i.price, 0);
  const lines = items.map(
    (i) =>
      `${i.quantity} x ${i.nameAr}${i.unit ? ` (${i.unit})` : ''} - ${i.quantity * i.price} EGP`,
  );
  return `${lines.join('\n')}\nTotal: ${total} EGP`;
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

const OVERVIEW_TZ = 'Africa/Cairo';
const LOW_STOCK_THRESHOLD = 20;
const orderTotal = {
  $sum: { $map: { input: '$items', as: 'i', in: { $multiply: ['$$i.price', '$$i.quantity'] } } },
};

const TERMINAL = new Set(['delivered', 'cancelled']);

export class OrderService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly audit: AuditService,
  ) {}

  async list(query: ListOrdersQuery, actor: Actor) {
    const filter: QueryFilter<IOrder> = {};
    if (actor.role === 'delivery') filter.assignedTo = actor.sub;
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

  /** Dashboard figures for admins; the "day" boundary follows the store's timezone. */
  async overview() {
    const dayStart = (daysAgo: number) => ({
      $dateSubtract: {
        startDate: { $dateTrunc: { date: '$$NOW', unit: 'day', timezone: OVERVIEW_TZ } },
        unit: 'day',
        amount: daysAgo,
        timezone: OVERVIEW_TZ,
      },
    });
    const [facets] = await OrderModel.aggregate<{
      today: { orders: number; revenue: number }[];
      weekly: { _id: string; orders: number }[];
      delivery: { avgMs: number }[];
      drivers: { _id: unknown; orders: number; delivered: number }[];
    }>([
      {
        $facet: {
          today: [
            {
              $match: {
                $expr: { $gte: ['$createdAt', dayStart(0)] },
                status: { $ne: 'cancelled' },
              },
            },
            { $group: { _id: null, orders: { $sum: 1 }, revenue: { $sum: orderTotal } } },
          ],
          weekly: [
            {
              $match: {
                $expr: { $gte: ['$createdAt', dayStart(6)] },
                status: { $ne: 'cancelled' },
              },
            },
            {
              $group: {
                _id: {
                  $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: OVERVIEW_TZ },
                },
                orders: { $sum: 1 },
              },
            },
          ],
          drivers: [
            {
              $match: {
                $expr: { $gte: ['$createdAt', dayStart(0)] },
                status: { $ne: 'cancelled' },
                assignedTo: { $exists: true, $ne: null },
              },
            },
            {
              $group: {
                _id: '$assignedTo',
                orders: { $sum: 1 },
                delivered: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] } },
              },
            },
          ],
          delivery: [
            { $match: { status: 'delivered' } },
            { $group: { _id: null, avgMs: { $avg: { $subtract: ['$updatedAt', '$createdAt'] } } } },
          ],
        },
      },
    ]);

    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: OVERVIEW_TZ });
    const counts = new Map((facets?.weekly ?? []).map((d) => [d._id, d.orders]));
    const weekly = Array.from({ length: 7 }, (_, i) => {
      const date = fmt.format(new Date(Date.now() - (6 - i) * 86_400_000));
      return { date, orders: counts.get(date) ?? 0 };
    });

    const [driverUsers, lowStock, recent] = await Promise.all([
      UserModel.find({ role: 'delivery', isActive: true }).select('fullName').lean(),
      ProductModel.find({ isActive: true, stock: { $lte: LOW_STOCK_THRESHOLD } })
        .sort({ stock: 1 })
        .limit(8)
        .lean(),
      this.orders.list({}, { page: 1, limit: 5 }),
    ]);

    const perDriver = new Map((facets?.drivers ?? []).map((d) => [String(d._id), d]));
    const driversToday = driverUsers
      .map((u) => {
        const stats = perDriver.get(u._id.toString());
        const orders = stats?.orders ?? 0;
        const delivered = stats?.delivered ?? 0;
        return {
          id: u._id.toString(),
          fullName: u.fullName,
          orders,
          delivered,
          active: orders - delivered,
        };
      })
      .sort((a, b) => b.orders - a.orders || a.fullName.localeCompare(b.fullName));
    const activeDrivers = driverUsers.length;

    return {
      kpis: {
        ordersToday: facets?.today[0]?.orders ?? 0,
        revenueToday: facets?.today[0]?.revenue ?? 0,
        activeDrivers,
        avgDeliveryMinutes: Math.round((facets?.delivery[0]?.avgMs ?? 0) / 60_000),
      },
      weeklyOrders: weekly,
      driversToday,
      lowStock: lowStock.map((p) => ({
        id: p._id.toString(),
        nameAr: p.nameAr,
        nameEn: p.nameEn,
        remaining: p.stock,
      })),
      recentOrders: recent.items.map(toPublicOrder),
    };
  }

  /** A customer's own orders, newest first; never exposes anyone else's. */
  async listForCustomer(actor: Actor, limit: number) {
    const page = await this.orders.list({ customerId: actor.sub }, { page: 1, limit });
    return page.items.map(toPublicOrder);
  }

  /** Customer checkout: prices are read server-side so the client cannot set them. */
  async place(actor: Actor, input: PlaceOrderInput, ctx: RequestContext) {
    return this.createFor(actor.sub, 'customer', actor.sub, input, 'app', ctx);
  }

  /** Staff checkout on behalf of a customer; same server-side pricing and stock rules. */
  async placeForCustomer(actor: Actor, input: StaffPlaceOrderInput, ctx: RequestContext) {
    return this.createFor(input.customerId, 'employee', actor.sub, input, 'staff', ctx);
  }

  private async createFor(
    customerId: string,
    actorKind: 'customer' | 'employee',
    actorId: string,
    input: PlaceOrderInput,
    source: IOrder['source'],
    ctx: RequestContext,
  ) {
    const customer = await CustomerModel.findById(customerId).exec();
    if (!customer) throw new NotFoundError('Customer not found');
    if (customer.status !== 'active') {
      throw new ForbiddenError('This customer cannot place orders');
    }
    const address = await this.resolveAddress(customer._id, input);
    if (!address) throw new BadRequestError('Provide an address');
    const items = await this.priceLines(input.items, []);

    await this.reserveStock(items);
    let order;
    try {
      order = await this.orders.create({
        customerId: customer._id,
        itemsText: itemsTextOf(items),
        items,
        address,
        source,
      });
    } catch (error) {
      await this.releaseStock(items);
      throw error;
    }
    await this.audit.record({
      action: 'order.created',
      actorKind,
      actorId,
      targetType: 'order',
      targetId: order._id,
      metadata: { source, items: input.items.length },
      ...ctx,
    });
    return toPublicOrder(order);
  }

  /** Staff edit of an open order: swaps its lines (restocking the old ones) and/or its address. */
  async edit(actor: Actor, id: string, input: EditOrderInput, ctx: RequestContext) {
    const order = await this.orders.findById(id);
    if (!order) throw new NotFoundError('Order not found');
    if (TERMINAL.has(order.status)) {
      throw new BadRequestError(`A ${order.status} order cannot be edited`);
    }
    const customerId = (
      order.populated('customerId') !== undefined
        ? (order.customerId as unknown as { _id: Types.ObjectId })._id
        : order.customerId
    ) as Types.ObjectId;

    const address = await this.resolveAddress(customerId, input);
    if (address) order.address = address;

    if (input.items) {
      const oldItems = order.items.map((i) => ({
        productId: i.productId,
        nameAr: i.nameAr,
        unit: i.unit,
        price: i.price,
        quantity: i.quantity,
      }));
      const items = await this.priceLines(input.items, oldItems);
      await this.releaseStock(oldItems);
      try {
        await this.reserveStock(items);
      } catch (error) {
        await this.reserveStock(oldItems).catch(() => undefined);
        throw error;
      }
      order.items = items as typeof order.items;
      order.itemsText = itemsTextOf(items);
    }
    await order.save();
    await this.audit.record({
      action: 'order.edited',
      actorKind: 'employee',
      actorId: actor.sub,
      targetType: 'order',
      targetId: order._id,
      metadata: { items: input.items?.length, address: Boolean(address) },
      ...ctx,
    });
    return toPublicOrder(order);
  }

  /** Resolves the delivery address from a saved address, free text and/or a shared location. */
  private async resolveAddress(
    customerId: Types.ObjectId | string,
    input: Pick<PlaceOrderInput, 'addressId' | 'addressText' | 'location'>,
  ): Promise<IOrder['address'] | undefined> {
    if (!input.addressId && !input.addressText && !input.location) return undefined;
    let address: IOrder['address'];
    if (input.addressId) {
      const saved = await AddressModel.findById(input.addressId).exec();
      if (!saved || !saved.customerId.equals(customerId)) {
        throw new NotFoundError('Address not found');
      }
      address = { addressId: saved._id, text: addressText(saved), location: saved.location };
    } else {
      address = {
        text:
          input.addressText ??
          `Shared location (${input.location!.lat.toFixed(5)}, ${input.location!.lng.toFixed(5)})`,
      };
    }
    if (input.location) {
      address.location = { type: 'Point', coordinates: [input.location.lng, input.location.lat] };
    }
    return address;
  }

  /** Prices lines at the current offer-aware price; lines already on the order keep their price. */
  private async priceLines(
    requested: { productId: string; quantity: number }[],
    existing: IOrderItem[],
  ): Promise<IOrderItem[]> {
    const quantities = new Map<string, number>();
    for (const item of requested) {
      quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
    }
    const products = await ProductModel.find({
      _id: { $in: [...quantities.keys()] },
      isActive: true,
    }).exec();
    if (products.length !== quantities.size) {
      throw new BadRequestError('One or more products are unavailable');
    }
    return products.map((p) => ({
      productId: p._id,
      nameAr: p.nameAr,
      unit: p.unit,
      price: existing.find((e) => e.productId.equals(p._id))?.price ?? effectivePrice(p),
      quantity: quantities.get(p.id)!,
    }));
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

  async getById(id: string, actor: Actor) {
    const order = await this.orders.findById(id);
    if (!order || (actor.role === 'delivery' && assignedIdOf(order) !== actor.sub)) {
      throw new NotFoundError('Order not found');
    }
    return toPublicOrder(order);
  }

  /** Assigns (or unassigns with null) a delivery person; only active delivery users qualify. */
  async assign(actor: Actor, id: string, input: AssignOrderInput, ctx: RequestContext) {
    const order = await this.orders.findById(id);
    if (!order) throw new NotFoundError('Order not found');
    if (TERMINAL.has(order.status)) {
      throw new BadRequestError(`A ${order.status} order cannot be reassigned`);
    }
    if (input.deliveryUserId) {
      const driver = await UserModel.findById(input.deliveryUserId).exec();
      if (!driver || driver.role !== 'delivery' || !driver.isActive) {
        throw new BadRequestError('Choose an active delivery person');
      }
      order.assignedTo = driver._id;
    } else {
      order.assignedTo = undefined;
    }
    await order.save();
    await this.audit.record({
      action: 'order.assigned',
      actorKind: 'employee',
      actorId: actor.sub,
      targetType: 'order',
      targetId: order._id,
      metadata: { assignedTo: input.deliveryUserId },
      ...ctx,
    });
    const fresh = await this.orders.findById(id);
    return toPublicOrder(fresh!);
  }

  async updateStatus(actor: Actor, id: string, input: UpdateOrderStatusInput, ctx: RequestContext) {
    const order = await this.orders.findById(id);
    if (!order) throw new NotFoundError('Order not found');
    if (actor.role === 'delivery') {
      if (assignedIdOf(order) !== actor.sub) throw new NotFoundError('Order not found');
      if (order.status !== 'out_for_delivery' || input.status !== 'delivered') {
        throw new ForbiddenError(
          'Delivery staff can only mark out-for-delivery orders as delivered',
        );
      }
    }
    if (order.status === input.status) return toPublicOrder(order);
    if (TERMINAL.has(order.status)) {
      throw new BadRequestError(`A ${order.status} order cannot be changed`);
    }
    const from = order.status;
    order.status = input.status;
    order.statusHistory.push({ status: input.status, at: new Date() });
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
