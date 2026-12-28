import { randomUUID } from 'node:crypto';
import type { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { signAccessToken } from '../../core/auth/jwt.js';
import type { PrincipalKind } from '../../core/auth/roles.js';
import { UnauthorizedError } from '../../core/errors/AppError.js';
import { generateOpaqueToken, sha256 } from '../../core/utils/crypto.js';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { CustomerRepository } from '../customers/customer.repository.js';
import type { CustomerDoc } from '../customers/customer.model.js';
import type { UserRepository } from '../users/user.repository.js';
import type { UserDoc } from '../users/user.model.js';
import { RefreshTokenModel } from './refreshToken.model.js';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Issues, rotates and revokes access/refresh token pairs for employees and customers. */
export class SessionService {
  constructor(
    private readonly users: UserRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
  ) {}

  startEmployeeSession(user: UserDoc, ctx: RequestContext): Promise<TokenPair> {
    return this.issue(
      { kind: 'employee', id: user._id, role: user.role, branchIds: user.branchIds.map(String) },
      randomUUID(),
      ctx,
    );
  }

  startCustomerSession(customer: CustomerDoc, ctx: RequestContext): Promise<TokenPair> {
    return this.issue(
      { kind: 'customer', id: customer._id, role: 'customer', branchIds: [] },
      randomUUID(),
      ctx,
    );
  }

  /**
   * Rotation: the presented token is revoked and replaced. Presenting an already-rotated token
   * means it leaked, so the whole token family is revoked.
   */
  async refresh(rawToken: string, ctx: RequestContext): Promise<TokenPair> {
    const hash = sha256(rawToken);
    const stored = await RefreshTokenModel.findOne({ tokenHash: hash });
    if (!stored || stored.expiresAt <= new Date())
      throw new UnauthorizedError('Invalid refresh token');

    const newRaw = generateOpaqueToken();
    const newHash = sha256(newRaw);
    // Atomic claim: only one concurrent request can rotate a given token.
    const claimed = await RefreshTokenModel.findOneAndUpdate(
      { _id: stored._id, revokedAt: { $exists: false } },
      { revokedAt: new Date(), replacedByHash: newHash },
    );
    if (!claimed) {
      await RefreshTokenModel.updateMany(
        { familyId: stored.familyId, revokedAt: { $exists: false } },
        { revokedAt: new Date() },
      );
      await this.audit.record({
        action: 'token.reuse_detected',
        outcome: 'failure',
        actorKind: stored.subjectKind,
        actorId: stored.subjectId,
        ...ctx,
      });
      throw new UnauthorizedError('Invalid refresh token');
    }

    const principal = await this.loadPrincipal(stored.subjectKind, stored.subjectId);
    if (!principal) {
      await this.revokeFamily(stored.familyId);
      throw new UnauthorizedError('Invalid refresh token');
    }
    return this.issue(principal, stored.familyId, ctx, newRaw);
  }

  /** Idempotent: unknown or already revoked tokens are ignored. */
  async logout(rawToken: string): Promise<{ kind: PrincipalKind; id: Types.ObjectId } | null> {
    const stored = await RefreshTokenModel.findOne({ tokenHash: sha256(rawToken) });
    if (!stored) return null;
    const result = (await this.revokeFamily(stored.familyId)) as { modifiedCount: number };
    // Nothing active left to revoke: the session was already logged out.
    return result.modifiedCount > 0 ? { kind: stored.subjectKind, id: stored.subjectId } : null;
  }

  async revokeAllFor(kind: PrincipalKind, id: Types.ObjectId | string): Promise<void> {
    await RefreshTokenModel.updateMany(
      { subjectKind: kind, subjectId: id, revokedAt: { $exists: false } },
      { revokedAt: new Date() },
    );
  }

  private revokeFamily(familyId: string): Promise<unknown> {
    return RefreshTokenModel.updateMany(
      { familyId, revokedAt: { $exists: false } },
      { revokedAt: new Date() },
    );
  }

  private async loadPrincipal(kind: PrincipalKind, id: Types.ObjectId) {
    if (kind === 'employee') {
      const user = await this.users.findById(id.toString());
      if (!user || !user.isActive) return null;
      return {
        kind,
        id: user._id,
        role: user.role,
        branchIds: user.branchIds.map(String),
      };
    }
    const customer = await this.customers.findById(id.toString());
    if (!customer || customer.status !== 'active') return null;
    return { kind, id: customer._id, role: 'customer' as const, branchIds: [] as string[] };
  }

  private async issue(
    principal: {
      kind: PrincipalKind;
      id: Types.ObjectId;
      role: Parameters<typeof signAccessToken>[0]['role'];
      branchIds: string[];
    },
    familyId: string,
    ctx: RequestContext,
    rawRefresh = generateOpaqueToken(),
  ): Promise<TokenPair> {
    await RefreshTokenModel.create({
      tokenHash: sha256(rawRefresh),
      subjectKind: principal.kind,
      subjectId: principal.id,
      familyId,
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * DAY_MS),
      userAgent: ctx.userAgent,
      ip: ctx.ip,
    });
    return {
      accessToken: signAccessToken({
        sub: principal.id.toString(),
        role: principal.role,
        kind: principal.kind,
        branchIds: principal.branchIds,
      }),
      refreshToken: rawRefresh,
      tokenType: 'Bearer',
      expiresIn: env.JWT_EXPIRES_IN,
    };
  }
}
