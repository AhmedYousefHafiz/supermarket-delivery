import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

const valid = {
  MONGODB_URI: 'mongodb://localhost:27017/x',
  JWT_SECRET: 'a'.repeat(32),
};

describe('parseEnv', () => {
  it('applies defaults and splits CORS origins', () => {
    const env = parseEnv({ ...valid, CORS_ORIGINS: 'http://a.com, http://b.com' });
    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.CORS_ORIGINS).toEqual(['http://a.com', 'http://b.com']);
  });

  it('rejects a short JWT secret and a bad Mongo URI with readable messages', () => {
    expect(() => parseEnv({ MONGODB_URI: 'http://nope', JWT_SECRET: 'short' })).toThrow(
      /JWT_SECRET[\s\S]*MONGODB_URI|MONGODB_URI[\s\S]*JWT_SECRET/,
    );
  });
});

describe('parseEnv (Phase 2)', () => {
  it('refuses the mock SMS provider in production unless explicitly allowed', () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: 'production' })).toThrow(/mock SMS provider/);
    expect(
      parseEnv({ ...valid, NODE_ENV: 'production', ALLOW_MOCK_SMS_IN_PRODUCTION: 'true' })
        .ALLOW_MOCK_SMS_IN_PRODUCTION,
    ).toBe(true);
  });

  it('applies OTP and token defaults', () => {
    const env = parseEnv(valid);
    expect(env).toMatchObject({ OTP_TTL_SECONDS: 300, OTP_MAX_ATTEMPTS: 5, JWT_EXPIRES_IN: '15m' });
  });
});
