import type { QueryFilter } from 'mongoose';
import type { Actor } from '../../core/auth/actor.js';
import type { EmployeeRole } from '../../core/auth/roles.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../core/errors/AppError.js';
import { escapeRegex, paginationMeta } from '../../core/http/pagination.js';
import { hashPassword } from '../../core/utils/crypto.js';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { SessionService } from '../auth/session.service.js';
import type { BranchRepository } from '../branches/branch.repository.js';
import type { IUser, UserDoc } from './user.model.js';
import type { CreateUserInput, ListUsersQuery, UpdateUserInput } from './user.schema.js';
import type { UserRepository } from './user.repository.js';

export interface PublicEmployee {
  id: string;
  email: string;
  mobile?: string;
  fullName: string;
  role: EmployeeRole;
  branchIds: string[];
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export const toPublicEmployee = (user: UserDoc): PublicEmployee => ({
  id: user.id,
  email: user.email,
  mobile: user.mobile,
  fullName: user.fullName,
  role: user.role,
  branchIds: user.branchIds.map(String),
  isActive: user.isActive,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

/** Roles a manager may create and manage (never peers or admins). */
const MANAGER_MANAGEABLE: EmployeeRole[] = ['sales', 'delivery'];

export class UserService {
  constructor(
    private readonly users: UserRepository,
    private readonly branches: BranchRepository,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async create(actor: Actor, input: CreateUserInput, ctx: RequestContext): Promise<PublicEmployee> {
    if (actor.role === 'manager') {
      if (!MANAGER_MANAGEABLE.includes(input.role))
        throw new ForbiddenError('Managers can only create sales and delivery staff');
      if (!input.branchIds.every((id) => actor.branchIds.includes(id))) {
        throw new ForbiddenError('You can only assign branches you belong to');
      }
    }
    await this.assertBranchesUsable(input.role, input.branchIds);

    const user = await this.users.create({
      email: input.email,
      mobile: input.mobile,
      fullName: input.fullName,
      role: input.role,
      branchIds: input.branchIds,
      passwordHash: await hashPassword(input.password),
    });
    await this.audit.record({
      action: 'user.created',
      actorKind: 'employee',
      actorId: actor.sub,
      targetType: 'user',
      targetId: user._id,
      metadata: { role: user.role, branchIds: user.branchIds.map(String) },
      ...ctx,
    });
    return toPublicEmployee(user);
  }

  async list(actor: Actor, query: ListUsersQuery) {
    const filter: QueryFilter<IUser> = {};
    if (query.role) filter.role = query.role;
    if (query.isActive !== undefined) filter.isActive = query.isActive;
    if (query.q) {
      const regex = new RegExp(escapeRegex(query.q), 'i');
      filter.$or = [{ fullName: regex }, { email: regex }, { mobile: regex }];
    }

    if (actor.role === 'manager') {
      if (query.branchId && !actor.branchIds.includes(query.branchId)) {
        throw new ForbiddenError('You do not have access to this branch');
      }
      filter.branchIds = { $in: query.branchId ? [query.branchId] : actor.branchIds };
      filter.role = query.role
        ? MANAGER_MANAGEABLE.includes(query.role)
          ? query.role
          : { $in: [] }
        : { $in: MANAGER_MANAGEABLE };
    } else if (query.branchId) {
      filter.branchIds = query.branchId;
    }

    const page = await this.users.list(filter, query);
    return { items: page.items.map(toPublicEmployee), meta: paginationMeta(query, page.total) };
  }

  async getById(actor: Actor, id: string): Promise<PublicEmployee> {
    const user = await this.findVisible(actor, id, { allowSelf: true });
    return toPublicEmployee(user);
  }

  async update(
    actor: Actor,
    id: string,
    input: UpdateUserInput,
    ctx: RequestContext,
  ): Promise<PublicEmployee> {
    const user = await this.findVisible(actor, id, { allowSelf: false });
    const isAdminActor = actor.role === 'admin';

    if ((input.role !== undefined || input.branchIds !== undefined) && !isAdminActor) {
      throw new ForbiddenError('Only administrators can change roles or branch assignments');
    }
    if (input.role !== undefined && input.role !== user.role && user.id === actor.sub) {
      throw new BadRequestError('You cannot change your own role');
    }

    const nextRole = input.role ?? user.role;
    const nextBranches = input.branchIds ?? user.branchIds.map(String);
    if (input.role !== undefined || input.branchIds !== undefined) {
      await this.assertBranchesUsable(nextRole, nextBranches);
    }

    const roleChanged = input.role !== undefined && input.role !== user.role;
    const previousRole = user.role;
    const accessChanged = roleChanged || input.branchIds !== undefined;

    if (input.email !== undefined) user.email = input.email;
    if (input.mobile !== undefined) user.mobile = input.mobile ?? undefined;
    if (input.fullName !== undefined) user.fullName = input.fullName;
    if (input.role !== undefined) user.role = input.role;
    if (input.branchIds !== undefined) user.set('branchIds', input.branchIds);
    await user.save();

    // Access-token claims are stale after a role/branch change, so force a fresh login.
    if (accessChanged) await this.sessions.revokeAllFor('employee', user._id);

    await this.audit.record({
      action: roleChanged ? 'user.role_changed' : 'user.updated',
      actorKind: 'employee',
      actorId: actor.sub,
      targetType: 'user',
      targetId: user._id,
      metadata: {
        changedFields: Object.keys(input),
        ...(roleChanged ? { previousRole, newRole: user.role } : {}),
      },
      ...ctx,
    });
    return toPublicEmployee(user);
  }

  async setStatus(
    actor: Actor,
    id: string,
    isActive: boolean,
    ctx: RequestContext,
  ): Promise<PublicEmployee> {
    const user = await this.findVisible(actor, id, { allowSelf: false });
    if (user.id === actor.sub) throw new BadRequestError('You cannot change your own status');

    if (user.isActive !== isActive) {
      user.isActive = isActive;
      await user.save();
      if (!isActive) await this.sessions.revokeAllFor('employee', user._id);
      await this.audit.record({
        action: isActive ? 'user.activated' : 'user.deactivated',
        actorKind: 'employee',
        actorId: actor.sub,
        targetType: 'user',
        targetId: user._id,
        ...ctx,
      });
    }
    return toPublicEmployee(user);
  }

  /**
   * Loads a user the actor is allowed to see. Out-of-scope users look non-existent (404) so
   * managers cannot probe other branches.
   */
  private async findVisible(
    actor: Actor,
    id: string,
    opts: { allowSelf: boolean },
  ): Promise<UserDoc> {
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundError('User not found');
    if (actor.role === 'admin') return user;
    if (opts.allowSelf && user.id === actor.sub) return user;
    if (
      actor.role === 'manager' &&
      MANAGER_MANAGEABLE.includes(user.role) &&
      user.branchIds.some((branchId) => actor.branchIds.includes(branchId.toString()))
    ) {
      return user;
    }
    throw new NotFoundError('User not found');
  }

  private async assertBranchesUsable(role: EmployeeRole, branchIds: string[]): Promise<void> {
    if (role !== 'admin' && branchIds.length === 0) {
      throw new BadRequestError('Non-admin employees must be assigned to at least one branch');
    }
    if (branchIds.length === 0) return;
    const unique = [...new Set(branchIds)];
    if ((await this.branches.countByIds(unique)) !== unique.length) {
      throw new BadRequestError('One or more branches do not exist');
    }
  }
}
