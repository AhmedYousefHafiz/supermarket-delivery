import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';
import {
  connectDatabase,
  disconnectDatabase,
  initializeIndexes,
} from '../../src/config/database.js';

/** Connects to a unique `supermarket-test-*` database for this file and wipes it between tests. */
export function useTestDatabase(): void {
  const dbName = `supermarket-test-${randomBytes(4).toString('hex')}`;

  beforeAll(async () => {
    if (!dbName.includes('test')) throw new Error('Refusing to run against a non-test database');
    await connectDatabase(`${inject('mongoBaseUri')}/${dbName}`);
    await initializeIndexes();
  });

  beforeEach(async () => {
    const collections = await mongoose.connection.db!.collections();
    await Promise.all(collections.map((collection) => collection.deleteMany({})));
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });
}
