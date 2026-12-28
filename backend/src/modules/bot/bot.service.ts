import { ForbiddenError, NotFoundError } from '../../core/errors/AppError.js';
import type { AddressRepository } from '../addresses/address.repository.js';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { CustomerDoc } from '../customers/customer.model.js';
import type { CustomerRepository } from '../customers/customer.repository.js';
import type { OrderRepository } from '../orders/order.repository.js';
import { addressText, toPublicOrder } from '../orders/order.service.js';
import type { BotCreateOrderInput } from './bot.schema.js';

const isDuplicateOn = (error: unknown, field: string): boolean =>
  typeof error === 'object' &&
  error !== null &&
  (error as { code?: number }).code === 11000 &&
  field in ((error as { keyPattern?: Record<string, unknown> }).keyPattern ?? {});

export class BotService {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly addresses: AddressRepository,
    private readonly orders: OrderRepository,
    private readonly audit: AuditService,
  ) {}

  async lookup(mobile: string) {
    const customer = await this.customers.findByMobile(mobile);
    if (!customer) return { customer: null, addresses: [] };
    const addresses = await this.addresses.listByCustomer(customer.id);
    return {
      customer: { id: customer.id, fullName: customer.fullName, status: customer.status },
      addresses: addresses.map((a) => ({
        id: a.id,
        label: a.label,
        text: addressText(a),
        isDefault: a.isDefault,
      })),
    };
  }

  /** Creates the order for the customer owning the WhatsApp number, registering them if new. */
  async createOrder(input: BotCreateOrderInput, ctx: RequestContext) {
    const existing = await this.orders.findByExternalId(input.messageId);
    if (existing) return { order: toPublicOrder(existing), customerCreated: false, created: false };

    let customer = await this.customers.findByMobile(input.mobile);
    let customerCreated = false;
    if (!customer) {
      ({ customer, customerCreated } = await this.registerCustomer(input));
    }
    if (customer.status !== 'active') throw new ForbiddenError('This customer cannot place orders');

    const address = await this.resolveAddress(customer, input);
    let order;
    try {
      order = await this.orders.create({
        customerId: customer._id,
        itemsText: input.itemsText,
        address,
        source: 'whatsapp',
        externalId: input.messageId,
      });
    } catch (error) {
      if (!isDuplicateOn(error, 'externalId')) throw error;
      const raced = await this.orders.findByExternalId(input.messageId);
      if (!raced) throw error;
      return { order: toPublicOrder(raced), customerCreated: false, created: false };
    }
    await this.audit.record({
      action: 'order.created',
      actorKind: 'system',
      targetType: 'order',
      targetId: order._id,
      metadata: { source: 'whatsapp', customerId: customer.id },
      ...ctx,
    });
    return { order: toPublicOrder(order), customerCreated, created: true };
  }

  private async registerCustomer(
    input: BotCreateOrderInput,
  ): Promise<{ customer: CustomerDoc; customerCreated: boolean }> {
    const name = input.profileName && input.profileName.length >= 2 ? input.profileName : null;
    try {
      const customer = await this.customers.create({
        mobile: input.mobile,
        fullName: name ?? 'WhatsApp customer',
        registeredVia: 'whatsapp',
        // WhatsApp has already verified ownership of the number.
        isMobileVerified: true,
      });
      await this.audit.record({
        action: 'customer.registered',
        actorKind: 'system',
        targetType: 'customer',
        targetId: customer._id,
        metadata: { via: 'whatsapp' },
      });
      return { customer, customerCreated: true };
    } catch (error) {
      if (!isDuplicateOn(error, 'mobile')) throw error;
      const raced = await this.customers.findByMobile(input.mobile);
      if (!raced) throw error;
      return { customer: raced, customerCreated: false };
    }
  }

  private async resolveAddress(customer: CustomerDoc, input: BotCreateOrderInput) {
    if (input.addressId) {
      const saved = await this.addresses.findById(input.addressId);
      // Another customer's address is indistinguishable from a missing one.
      if (!saved || !saved.customerId.equals(customer._id)) {
        throw new NotFoundError('Address not found');
      }
      return { addressId: saved._id, text: addressText(saved), location: saved.location };
    }
    return { text: input.addressText! };
  }
}
