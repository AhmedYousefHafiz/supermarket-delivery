import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../core/logger.js';
import { AddressModel } from '../modules/addresses/address.model.js';
import { AuditLogModel } from '../modules/audit/auditLog.model.js';
import { CategoryModel, ProductModel } from '../modules/catalog/catalog.model.js';
import { OrderModel } from '../modules/orders/order.model.js';
import { OtpChallengeModel } from '../modules/auth/otpChallenge.model.js';
import { RefreshTokenModel } from '../modules/auth/refreshToken.model.js';
import { BranchModel } from '../modules/branches/branch.model.js';
import { CustomerModel } from '../modules/customers/customer.model.js';
import { UserModel } from '../modules/users/user.model.js';

export const ALL_MODELS = [
  UserModel,
  CustomerModel,
  AddressModel,
  BranchModel,
  RefreshTokenModel,
  AuditLogModel,
  OtpChallengeModel,
  OrderModel,
  CategoryModel,
  ProductModel,
] as const;

let listenersAttached = false;

function attachConnectionListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;
  const { connection } = mongoose;
  connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  connection.on('error', (error: Error) => logger.error('MongoDB error', error.message));
}

/**
 * Connects to MongoDB. Indexes are NOT built implicitly (autoIndex off) so that production
 * start-up is predictable; call `initializeIndexes()` explicitly after connecting.
 */
export async function connectDatabase(uri: string = env.MONGODB_URI): Promise<void> {
  mongoose.set('strictQuery', true);
  mongoose.set('autoIndex', false);
  attachConnectionListeners();
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, maxPoolSize: 20 });
  logger.info('MongoDB connected');
}

/** Creates collections and indexes for every model (idempotent, non-destructive). */
export async function initializeIndexes(): Promise<void> {
  for (const model of ALL_MODELS) {
    await model.createCollection().catch(() => undefined);
    await model.createIndexes();
  }
  logger.info('MongoDB indexes ensured', { collections: ALL_MODELS.map((m) => m.collection.name) });
}

export async function initializeDatabase(uri: string = env.MONGODB_URI): Promise<void> {
  await connectDatabase(uri);
  await initializeIndexes();
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}

/** Mongoose readyState: 0 disconnected, 1 connected, 2 connecting, 3 disconnecting. */
export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
