type Level = 'info' | 'warn' | 'error';

function log(level: Level, message: string, meta?: unknown): void {
  if (process.env.NODE_ENV === 'test') return;
  const line = JSON.stringify({ time: new Date().toISOString(), level, message, meta });
  (level === 'error' ? console.error : console.log)(line);
}

export const logger = {
  info: (message: string, meta?: unknown) => log('info', message, meta),
  warn: (message: string, meta?: unknown) => log('warn', message, meta),
  error: (message: string, meta?: unknown) => log('error', message, meta),
};
