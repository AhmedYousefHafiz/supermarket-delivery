import type { Actor } from '../../core/auth/actor.js';
import { BadRequestError, NotFoundError } from '../../core/errors/AppError.js';
import type { CustomerRepository } from '../customers/customer.repository.js';
import { assertCanAccessCustomer } from '../customers/customer.service.js';
import type { AddressDoc } from './address.model.js';
import type { AddressRepository } from './address.repository.js';
import type { CreateAddressInput, UpdateAddressInput } from './address.schema.js';

export const MAX_ADDRESSES_PER_CUSTOMER = 10;

export const toPublicAddress = (address: AddressDoc) => ({
  id: address.id,
  customerId: address.customerId.toString(),
  label: address.label,
  country: address.country,
  city: address.city,
  area: address.area,
  street: address.street,
  building: address.building,
  floor: address.floor,
  apartment: address.apartment,
  landmark: address.landmark,
  location: address.location,
  isDefault: address.isDefault,
  createdAt: address.createdAt,
  updatedAt: address.updatedAt,
});

export class AddressService {
  constructor(
    private readonly addresses: AddressRepository,
    private readonly customers: CustomerRepository,
  ) {}

  async create(actor: Actor, customerId: string, input: CreateAddressInput) {
    assertCanAccessCustomer(actor, customerId);
    if (!(await this.customers.findById(customerId))) throw new NotFoundError('Customer not found');

    const existing = await this.addresses.countByCustomer(customerId);
    if (existing >= MAX_ADDRESSES_PER_CUSTOMER) {
      throw new BadRequestError(
        `A customer can have at most ${MAX_ADDRESSES_PER_CUSTOMER} addresses`,
      );
    }

    const makeDefault = existing === 0 || input.isDefault === true;
    if (makeDefault) await this.addresses.clearDefault(customerId);
    const address = await this.addresses.create({
      ...input,
      customerId: customerId as never,
      isDefault: makeDefault,
    });
    return toPublicAddress(address);
  }

  async list(actor: Actor, customerId: string) {
    assertCanAccessCustomer(actor, customerId);
    return (await this.addresses.listByCustomer(customerId)).map(toPublicAddress);
  }

  async update(actor: Actor, addressId: string, input: UpdateAddressInput) {
    const address = await this.requireOwned(actor, addressId);

    if (input.isDefault === false && address.isDefault) {
      throw new BadRequestError(
        'Choose another address as the default instead of unsetting this one',
      );
    }
    if (input.isDefault === true && !address.isDefault) {
      await this.addresses.clearDefault(address.customerId, address._id);
    }

    const { isDefault, ...fields } = input;
    for (const [key, value] of Object.entries(fields)) {
      address.set(key, value === null ? undefined : value);
    }
    if (isDefault !== undefined) address.isDefault = isDefault;
    await address.save();
    return toPublicAddress(address);
  }

  async delete(actor: Actor, addressId: string): Promise<void> {
    const address = await this.requireOwned(actor, addressId);
    await this.addresses.delete(address._id);
    if (address.isDefault) await this.addresses.promoteLatest(address.customerId);
  }

  /**
   * Customers get 404 (not 403) for addresses that are not theirs so ids cannot be probed;
   * staff are checked by role.
   */
  private async requireOwned(actor: Actor, addressId: string): Promise<AddressDoc> {
    const address = await this.addresses.findById(addressId);
    if (!address) throw new NotFoundError('Address not found');
    if (actor.kind === 'customer' && address.customerId.toString() !== actor.sub) {
      throw new NotFoundError('Address not found');
    }
    assertCanAccessCustomer(actor, address.customerId.toString());
    return address;
  }
}
