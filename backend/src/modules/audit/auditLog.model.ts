import { model, Schema } from 'mongoose';
import type { HydratedDocument, Types } from 'mongoose';

export const AUDIT_ACTIONS = [
  'employee.login',
  'employee.login_failed',
  'employee.logout',
  'customer.registered',
  'customer.login',
  'customer.otp_failed',
  'customer.created',
  'customer.profile_updated',
  'customer.status_changed',
  'user.created',
  'user.updated',
  'user.role_changed',
  'user.activated',
  'user.deactivated',
  'order.created',
  'order.edited',
  'order.status_changed',
  'order.assigned',
  'token.reuse_detected',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface IAuditLog {
  action: AuditAction;
  outcome: 'success' | 'failure';
  actorKind: 'employee' | 'customer' | 'anonymous' | 'system';
  actorId?: Types.ObjectId;
  targetType?: 'user' | 'customer' | 'address' | 'branch' | 'order';
  targetId?: Types.ObjectId;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export type AuditLogDoc = HydratedDocument<IAuditLog>;

const auditLogSchema = new Schema<IAuditLog>(
  {
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    outcome: { type: String, enum: ['success', 'failure'], required: true },
    actorKind: {
      type: String,
      enum: ['employee', 'customer', 'anonymous', 'system'],
      required: true,
    },
    actorId: { type: Schema.Types.ObjectId },
    targetType: { type: String, enum: ['user', 'customer', 'address', 'branch', 'order'] },
    targetId: { type: Schema.Types.ObjectId },
    ip: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 300 },
    metadata: { type: Schema.Types.Mixed },
  },
  // Append-only: no updatedAt.
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, outcome: 1, createdAt: -1 });

export const AuditLogModel = model<IAuditLog>('AuditLog', auditLogSchema);
