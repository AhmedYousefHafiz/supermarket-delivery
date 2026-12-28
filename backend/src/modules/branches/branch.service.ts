import type { QueryFilter } from 'mongoose';
import type { Actor } from '../../core/auth/actor.js';
import { NotFoundError } from '../../core/errors/AppError.js';
import { escapeRegex, paginationMeta } from '../../core/http/pagination.js';
import type { BranchDoc, IBranch } from './branch.model.js';
import type { BranchRepository } from './branch.repository.js';
import type { CreateBranchInput, ListBranchesQuery } from './branch.schema.js';

export const toPublicBranch = (branch: BranchDoc) => ({
  id: branch.id,
  code: branch.code,
  name: branch.name,
  phone: branch.phone,
  address: branch.address,
  location: branch.location,
  isActive: branch.isActive,
  createdAt: branch.createdAt,
  updatedAt: branch.updatedAt,
});

export class BranchService {
  constructor(private readonly branches: BranchRepository) {}

  async create(input: CreateBranchInput) {
    return toPublicBranch(await this.branches.create(input));
  }

  /** Non-admin employees only see the branches they are assigned to. */
  async list(actor: Actor, query: ListBranchesQuery) {
    const filter: QueryFilter<IBranch> = {};
    if (query.isActive !== undefined) filter.isActive = query.isActive;
    if (query.q) {
      const regex = new RegExp(escapeRegex(query.q), 'i');
      filter.$or = [{ name: regex }, { code: regex }];
    }
    if (actor.role !== 'admin') filter._id = { $in: actor.branchIds };

    const page = await this.branches.list(filter, query);
    return { items: page.items.map(toPublicBranch), meta: paginationMeta(query, page.total) };
  }

  async getById(id: string) {
    const branch = await this.branches.findById(id);
    if (!branch) throw new NotFoundError('Branch not found');
    return toPublicBranch(branch);
  }
}
