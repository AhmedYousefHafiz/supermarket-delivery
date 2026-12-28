process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://localhost:27017/supermarket-test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.JWT_EXPIRES_IN = '1h';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.BCRYPT_ROUNDS = '4';
process.env.REFRESH_TOKEN_TTL_DAYS = '7';
process.env.LOGIN_MAX_FAILED_ATTEMPTS = '3';
process.env.OTP_MAX_ATTEMPTS = '3';
process.env.OTP_RESEND_COOLDOWN_SECONDS = '60';
process.env.OTP_MAX_SENDS_PER_HOUR = '3';
process.env.SMS_PROVIDER = 'mock';

process.env.BOT_API_KEY = 'test-bot-key-0123456789abcdef0123456789';
