import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { ALL_MODELS, initializeIndexes, isDatabaseConnected } from '../src/config/database.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { useTestDatabase } from './helpers/db.js';

useTestDatabase();

describe('database', () => {
  it('connects to a dedicated test database', () => {
    expect(isDatabaseConnected()).toBe(true);
    expect(mongoose.connection.name).toMatch(/^supermarket-test-/);
  });

  it('creates all ten collections and is idempotent', async () => {
    await initializeIndexes();
    const names = (await mongoose.connection.db!.listCollections().toArray()).map((c) => c.name);
    for (const model of ALL_MODELS) expect(names).toContain(model.collection.name);
    expect(ALL_MODELS).toHaveLength(10);
  });

  it('creates the required unique and geospatial indexes', async () => {
    const indexes = async (name: string) => mongoose.connection.db!.collection(name).indexes();

    const customers = await indexes('customers');
    expect(customers.find((i) => i.key.mobile === 1)?.unique).toBe(true);
    expect(customers.find((i) => i.key.code === 1)?.unique).toBe(true);

    const users = await indexes('users');
    expect(users.find((i) => i.key.email === 1)?.unique).toBe(true);
    expect(users.find((i) => i.key.mobile === 1)?.partialFilterExpression).toBeDefined();

    expect((await indexes('addresses')).some((i) => i.key.location === '2dsphere')).toBe(true);
    expect((await indexes('branches')).some((i) => i.key.location === '2dsphere')).toBe(true);
    expect((await indexes('refreshtokens')).find((i) => i.key.tokenHash === 1)?.unique).toBe(true);
    expect((await indexes('refreshtokens')).some((i) => i.expireAfterSeconds === 0)).toBe(true);
  });

  it('validates schemas (non-admin employees need a branch)', async () => {
    await expect(
      UserModel.create({ email: 'x@example.com', fullName: 'X', role: 'sales', passwordHash: 'h' }),
    ).rejects.toThrow(/at least one branch/);
  });
});
