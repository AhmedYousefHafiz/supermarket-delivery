import type { Types } from 'mongoose';
import { AddressModel } from './address.model.js';
import type { AddressDoc, IAddress } from './address.model.js';

export class AddressRepository {
  create(data: Partial<IAddress>): Promise<AddressDoc> {
    return AddressModel.create(data);
  }

  findById(id: string): Promise<AddressDoc | null> {
    return AddressModel.findById(id).exec();
  }

  listByCustomer(customerId: string): Promise<AddressDoc[]> {
    return AddressModel.find({ customerId }).sort({ isDefault: -1, createdAt: -1 }).exec();
  }

  countByCustomer(customerId: string): Promise<number> {
    return AddressModel.countDocuments({ customerId }).exec();
  }

  async clearDefault(
    customerId: Types.ObjectId | string,
    exceptId?: Types.ObjectId,
  ): Promise<void> {
    await AddressModel.updateMany(
      { customerId, isDefault: true, ...(exceptId ? { _id: { $ne: exceptId } } : {}) },
      { $set: { isDefault: false } },
    );
  }

  async promoteLatest(customerId: Types.ObjectId): Promise<void> {
    const latest = await AddressModel.findOne({ customerId }).sort({ createdAt: -1 }).exec();
    if (latest) await AddressModel.updateOne({ _id: latest._id }, { $set: { isDefault: true } });
  }

  async delete(id: Types.ObjectId): Promise<void> {
    await AddressModel.deleteOne({ _id: id });
  }
}
