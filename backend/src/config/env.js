import dotenv from 'dotenv';

dotenv.config();

const clientOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const rawMongoUri = (
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/snapmemories_ai'
)
  .trim()
  .replace(/^["']|["']$/g, '');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 5000,
  clientOrigins,
  mongodbUri: rawMongoUri,
  jwtSecret: (process.env.JWT_SECRET || '').trim(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  jwtCookieExpiresDays: Number(process.env.JWT_COOKIE_EXPIRES_DAYS) || 7,
  cookieName: process.env.COOKIE_NAME || 'snapmemories_token',
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX) || 100,
  authRateLimitMax: Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
};

export function assertRequiredEnv() {
  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    throw new Error(
      'Invalid configuration: JWT_SECRET must be set and at least 32 characters long.'
    );
  }
  if (!env.mongodbUri) {
    throw new Error('Invalid configuration: MONGODB_URI must be set.');
  }
}
