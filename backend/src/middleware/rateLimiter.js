import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

export const apiRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  // Keep strict rate limiting in production; generous limit in local development
  max: env.isProduction ? env.rateLimitMax : Math.max(env.rateLimitMax, 2000),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: (req) =>
    !env.isProduction &&
    (req.path === '/health' ||
      req.path === '/ai/status' ||
      req.path.startsWith('/ai/progress/') ||
      req.path === '/selections/notifications'),
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again later.',
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isProduction ? env.authRateLimitMax : Math.max(env.authRateLimitMax, 100),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please wait 15 minutes and try again.',
  },
});

export const selfieSearchRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.SELFIE_SEARCH_RATE_LIMIT_MAX) || 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many selfie searches from this device. Please wait a few minutes and try again.',
  },
});
