import type { QueryFilter } from 'mongoose';
import type { Page, Pagination } from '../../core/http/pagination.js';
import { skipOf } from '../../core/http/pagination.js';
import { BranchModel } from './branch.model.js';
import type { BranchDoc, IBranch } from './branch.model.js';

export class BranchRepository {
  create(data: Partial<IBranch>): Promise<BranchDoc> {
    return BranchModel.create(data);
  }

  findById(id: string): Promise<BranchDoc | null> {
    return BranchModel.findById(id).exec();
  }

  countByIds(ids: string[]): Promise<number> {
    return BranchModel.countDocuments({ _id: { $in: ids }, isActive: true }).exec();
  }

  async list(filter: QueryFilter<IBranch>, pagination: Pagination): Promise<Page<BranchDoc>> {
    const [items, total] = await Promise.all([
      BranchModel.find(filter)
        .sort({ name: 1, _id: 1 })
        .skip(skipOf(pagination))
        .limit(pagination.limit)
        .exec(),
      BranchModel.countDocuments(filter).exec(),
    ]);
    return { items, total };
  }
}
