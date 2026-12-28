import { MongoMemoryServer } from 'mongodb-memory-server';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    mongoBaseUri: string;
  }
}

/**
 * Provides a dedicated MongoDB for the test run. Set TEST_MONGODB_URI (server URI without a
 * database name, e.g. mongodb://localhost:27018) to use a real server; otherwise an in-memory
 * mongod is started. Each test file gets its own throw-away database, never `supermarket`.
 */
export default async function setup(project: TestProject) {
  const external = process.env.TEST_MONGODB_URI;
  if (external) {
    project.provide('mongoBaseUri', external.replace(/\/+$/, ''));
    return;
  }
  const server = await MongoMemoryServer.create();
  project.provide('mongoBaseUri', server.getUri().replace(/\/+$/, ''));
  return async () => {
    await server.stop();
  };
}
