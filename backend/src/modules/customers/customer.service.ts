import type { QueryFilter } from 'mongoose';
import type { Actor } from '../../core/auth/actor.js';
import { CUSTOMER_STAFF_ROLES } from '../../core/auth/roles.js';
import { ForbiddenError, NotFoundError } from '../../core/errors/AppError.js';
import { escapeRegex, paginationMeta } from '../../core/http/pagination.js';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { SessionService } from '../auth/session.service.js';
import type { CustomerDoc, ICustomer } from './customer.model.js';
import type { CustomerRepository } from './customer.repository.js';
import type {
  CreateCustomerInput,
  SearchCustomersQuery,
  UpdateCustomerInput,
} from './customer.schema.js';

export const toPublicCustomer = (customer: CustomerDoc) => ({
  id: customer.id,
  code: customer.code,
  mobile: customer.mobile,
  alternativeMobile: customer.alternativeMobile,
  fullName: customer.fullName,
  email: customer.email,
  isMobileVerified: customer.isMobileVerified,
  status: customer.status,
  lastLoginAt: customer.lastLoginAt,
  createdAt: customer.createdAt,
  updatedAt: customer.updatedAt,
});

/**
 * Who may touch a customer record: the customer themself, or sales/manager/admin staff.
 * Delivery staff get no direct access (least privilege until order-scoped access exists).
 */
export function assertCanAccessCustomer(actor: Actor, customerId: string): void {
  if (actor.kind === 'customer') {
    if (actor.sub !== customerId) throw new ForbiddenError();
    return;
  }
  if (!CUSTOMER_STAFF_ROLES.includes(actor.role as (typeof CUSTOMER_STAFF_ROLES)[number])) {
    throw new ForbiddenError();
  }
}

const SELF_EDITABLE = ['fullName', 'email', 'alternativeMobile'] as const;

export class CustomerService {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async createByStaff(actor: Actor, input: CreateCustomerInput, ctx: RequestContext) {
    const customer = await this.customers.create({
      ...input,
      registeredVia: 'employee',
      isMobileVerified: false,
    });
    await this.audit.record({
      action: 'customer.created',
      actorKind: 'employee',
      actorId: actor.sub,
      targetType: 'customer',
      targetId: customer._id,
      ...ctx,
    });
    return toPublicCustomer(customer);
  }

  async search(query: SearchCustomersQuery) {
    const filter: QueryFilter<ICustomer> = {};
    if (query.status) filter.status = query.status;
    if (query.q) {
      const term = escapeRegex(query.q);
      const clauses: QueryFilter<ICustomer>[] = [
        { fullName: new RegExp(term, 'i') },
        { code: new RegExp(`^${term}`, 'i') },
        { email: new RegExp(`^${term}`, 'i') },
      ];
      // Phone-like input: match any stored mobile containing the digits (leading 0/20 dropped).
      const digits = query.q.replace(/[\s\-+]/g, '');
      if (/^\d{3,}$/.test(digits)) {
        clauses.push({ mobile: new RegExp(escapeRegex(digits.replace(/^(00)?20|^0/, ''))) });
      }
      filter.$or = clauses;
    }
    const page = await this.customers.search(filter, query);
    return { items: page.items.map(toPublicCustomer), meta: paginationMeta(query, page.total) };
  }

  async getById(actor: Actor, id: string) {
    assertCanAccessCustomer(actor, id);
    return toPublicCustomer(await this.requireCustomer(id));
  }

  async update(actor: Actor, id: string, input: UpdateCustomerInput, ctx: RequestContext) {
    assertCanAccessCustomer(actor, id);
    const isSelf = actor.kind === 'customer';
    const canManage = actor.role === 'admin' || actor.role === 'manager';

    const requested = Object.keys(input);
    const allowed = isSelf
      ? (SELF_EDITABLE as readonly string[])
      : [...SELF_EDITABLE, ...(canManage ? ['mobile', 'status'] : [])];
    const forbidden = requested.filter((field) => !allowed.includes(field));
    if (forbidden.length) throw new ForbiddenError(`You cannot change: ${forbidden.join(', ')}`);

    const customer = await this.requireCustomer(id);
    const previousStatus = customer.status;

    if (input.fullName !== undefined) customer.fullName = input.fullName;
    if (input.email !== undefined) customer.email = input.email ?? undefined;
    if (input.alternativeMobile !== undefined)
      customer.alternativeMobile = input.alternativeMobile ?? undefined;
    if (input.status !== undefined) customer.status = input.status;
    if (input.mobile !== undefined && input.mobile !== customer.mobile) {
      customer.mobile = input.mobile;
      customer.isMobileVerified = false;
    }
    await customer.save();

    const statusChanged = input.status !== undefined && input.status !== previousStatus;
    if (statusChanged && customer.status !== 'active') {
      await this.sessions.revokeAllFor('customer', customer._id);
    }
    await this.audit.record({
      action: statusChanged ? 'customer.status_changed' : 'customer.profile_updated',
      actorKind: actor.kind,
      actorId: actor.sub,
      targetType: 'customer',
      targetId: customer._id,
      metadata: {
        changedFields: requested,
        ...(statusChanged ? { previousStatus, newStatus: customer.status } : {}),
      },
      ...ctx,
    });
    return toPublicCustomer(customer);
  }

  private async requireCustomer(id: string): Promise<CustomerDoc> {
    const customer = await this.customers.findById(id);
    if (!customer) throw new NotFoundError('Customer not found');
    return customer;
  }
}
