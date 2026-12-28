import { env } from '../../config/env.js';
import type { Actor } from '../../core/auth/actor.js';
import { NotFoundError, UnauthorizedError } from '../../core/errors/AppError.js';
import { hashPassword, verifyPassword } from '../../core/utils/crypto.js';
import { normalizeEgyptianMobile } from '../../core/utils/phone.js';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { CustomerRepository } from '../customers/customer.repository.js';
import { toPublicCustomer } from '../customers/customer.service.js';
import type { UserRepository } from '../users/user.repository.js';
import { toPublicEmployee } from '../users/user.service.js';
import type { SessionService } from './session.service.js';

// Compared against when the account does not exist so timing does not reveal it.
const DUMMY_HASH_PROMISE = hashPassword('not-a-real-password');

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly customers: CustomerRepository,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async employeeLogin(identifier: string, password: string, ctx: RequestContext) {
    const user = await this.findEmployee(identifier);
    const passwordOk = await verifyPassword(
      password,
      user?.passwordHash ?? (await DUMMY_HASH_PROMISE),
    );
    const locked = !!user?.lockedUntil && user.lockedUntil > new Date();

    const failure = !user
      ? 'unknown_user'
      : locked
        ? 'locked'
        : !passwordOk
          ? 'bad_password'
          : !user.isActive
            ? 'inactive'
            : null;

    if (failure || !user) {
      if (user && failure === 'bad_password') {
        await this.users.recordLoginFailure(
          user._id,
          env.LOGIN_MAX_FAILED_ATTEMPTS,
          env.LOGIN_LOCKOUT_MINUTES * 60_000,
        );
      }
      await this.audit.record({
        action: 'employee.login_failed',
        outcome: 'failure',
        actorKind: 'anonymous',
        targetType: user ? 'user' : undefined,
        targetId: user?._id,
        metadata: { reason: failure, identifier },
        ...ctx,
      });
      // Identical for every failure so the response never reveals which check failed.
      throw new UnauthorizedError('Invalid credentials');
    }

    await this.users.recordLoginSuccess(user._id);
    const tokens = await this.sessions.startEmployeeSession(user, ctx);
    await this.audit.record({
      action: 'employee.login',
      actorKind: 'employee',
      actorId: user._id,
      ...ctx,
    });
    return { ...tokens, user: toPublicEmployee(user) };
  }

  refresh(refreshToken: string, ctx: RequestContext) {
    return this.sessions.refresh(refreshToken, ctx);
  }

  async logout(refreshToken: string, ctx: RequestContext): Promise<void> {
    const subject = await this.sessions.logout(refreshToken);
    if (subject?.kind === 'employee') {
      await this.audit.record({
        action: 'employee.logout',
        actorKind: 'employee',
        actorId: subject.id,
        ...ctx,
      });
    }
  }

  async me(actor: Actor) {
    if (actor.kind === 'customer') {
      const customer = await this.customers.findById(actor.sub);
      if (!customer) throw new NotFoundError('User not found');
      return {
        kind: 'customer' as const,
        role: 'customer' as const,
        ...toPublicCustomer(customer),
      };
    }
    const user = await this.users.findById(actor.sub);
    if (!user) throw new NotFoundError('User not found');
    return { kind: 'employee' as const, ...toPublicEmployee(user) };
  }

  private findEmployee(identifier: string) {
    if (identifier.includes('@'))
      return this.users.findByEmailWithPassword(identifier.toLowerCase());
    const mobile = normalizeEgyptianMobile(identifier);
    return mobile ? this.users.findByMobileWithPassword(mobile) : Promise.resolve(null);
  }
}
