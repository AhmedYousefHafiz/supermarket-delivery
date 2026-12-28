import { createApp } from './app.js';
import { disconnectDatabase, initializeDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './core/logger.js';

async function main(): Promise<void> {
  await initializeDatabase();
  const server = createApp().listen(env.PORT, () => {
    logger.info(`API listening on port ${env.PORT}`, { docs: `/api/docs` });
  });

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close(() => {
      void disconnectDatabase().finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error: unknown) => {
  logger.error('Failed to start server', error instanceof Error ? error.message : error);
  process.exit(1);
});
