import type { Types } from 'mongoose';
import { logger } from '../../core/logger.js';
import { AuditLogModel } from './auditLog.model.js';
import type { AuditAction, IAuditLog } from './auditLog.model.js';

export interface RequestContext {
  ip?: string;
  userAgent?: string;
}

export interface AuditEntry extends RequestContext {
  action: AuditAction;
  outcome?: 'success' | 'failure';
  actorKind: IAuditLog['actorKind'];
  actorId?: Types.ObjectId | string;
  targetType?: IAuditLog['targetType'];
  targetId?: Types.ObjectId | string;
  metadata?: Record<string, unknown>;
}

const SENSITIVE_KEY = /pass|otp|code|token|secret|hash|authorization|cookie/i;

/** Drops anything that looks like a credential, recursively, before it reaches the log. */
export function sanitizeMetadata(value: unknown, depth = 0): unknown {
  if (Array.isArray(value)) return value.map((item) => sanitizeMetadata(item, depth + 1));
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    if (depth > 4) return undefined;
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([key]) => !SENSITIVE_KEY.test(key))
        .map(([key, item]) => [key, sanitizeMetadata(item, depth + 1)]),
    );
  }
  return value;
}

export class AuditService {
  /** Audit failures must never break the request that triggered them. */
  async record(entry: AuditEntry): Promise<void> {
    try {
      await AuditLogModel.create({
        action: entry.action,
        outcome: entry.outcome ?? 'success',
        actorKind: entry.actorKind,
        actorId: entry.actorId,
        targetType: entry.targetType,
        targetId: entry.targetId,
        ip: entry.ip,
        userAgent: entry.userAgent,
        metadata: entry.metadata
          ? (sanitizeMetadata(entry.metadata) as Record<string, unknown>)
          : undefined,
      });
    } catch (error) {
      logger.error('Failed to write audit log', error instanceof Error ? error.message : error);
    }
  }
}

export const requestContext = (req: {
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
}): RequestContext => ({
  ip: req.ip,
  userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
});
