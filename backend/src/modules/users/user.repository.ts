import type { QueryFilter, Types } from 'mongoose';
import type { Page, Pagination } from '../../core/http/pagination.js';
import { skipOf } from '../../core/http/pagination.js';
import { UserModel } from './user.model.js';
import type { IUser, UserDoc } from './user.model.js';

export type NewUser = Pick<IUser, 'email' | 'fullName' | 'passwordHash' | 'role'> &
  Partial<Pick<IUser, 'mobile' | 'isActive'>> & { branchIds?: Types.ObjectId[] | string[] };

export class UserRepository {
  findByEmailWithPassword(email: string): Promise<UserDoc | null> {
    return UserModel.findOne({ email }).select('+passwordHash').exec();
  }

  findByMobileWithPassword(mobile: string): Promise<UserDoc | null> {
    return UserModel.findOne({ mobile }).select('+passwordHash').exec();
  }

  findById(id: string): Promise<UserDoc | null> {
    return UserModel.findById(id).exec();
  }

  create(data: NewUser): Promise<UserDoc> {
    return UserModel.create(data);
  }

  async list(filter: QueryFilter<IUser>, pagination: Pagination): Promise<Page<UserDoc>> {
    const [items, total] = await Promise.all([
      UserModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skipOf(pagination))
        .limit(pagination.limit)
        .exec(),
      UserModel.countDocuments(filter).exec(),
    ]);
    return { items, total };
  }

  async recordLoginSuccess(id: Types.ObjectId): Promise<void> {
    await UserModel.updateOne(
      { _id: id },
      { $set: { failedLoginAttempts: 0, lastLoginAt: new Date() }, $unset: { lockedUntil: 1 } },
    );
  }

  /** Increments the failure counter atomically and locks the account at the threshold. */
  async recordLoginFailure(id: Types.ObjectId, maxAttempts: number, lockMs: number): Promise<void> {
    const updated = await UserModel.findByIdAndUpdate(
      id,
      { $inc: { failedLoginAttempts: 1 } },
      { returnDocument: 'after' },
    );
    if (updated && updated.failedLoginAttempts >= maxAttempts) {
      await UserModel.updateOne(
        { _id: id },
        { $set: { lockedUntil: new Date(Date.now() + lockMs), failedLoginAttempts: 0 } },
      );
    }
  }
}
