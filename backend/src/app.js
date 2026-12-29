import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import { isCloudinaryConfigured } from './config/cloudinary.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { ApiError, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { sanitizeInputs } from './middleware/sanitize.js';
import authRoutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import eventRoutes from './routes/event.routes.js';
import photoRoutes from './routes/photo.routes.js';
import guestRoutes from './routes/guest.routes.js';
import aiRoutes from './routes/ai.routes.js';
import selectionRoutes from './routes/selection.routes.js';
import captureRoutes from './routes/capture.routes.js';
import liveCameraRoutes from './routes/liveCamera.routes.js';
import adminRoutes from './routes/admin.routes.js';
import privacyRoutes from './routes/privacy.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Trust proxy when behind Nginx / Render / Railway so secure cookies & rate limits work
if (env.isProduction) {
  app.set('trust proxy', 1);
}

// Security headers (allow cross-origin uploaded images for frontend dev/prod)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// CORS with credentials enabled for httpOnly cookies
app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server tools (Postman/curl) with no Origin header
      if (!origin || env.clientOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new ApiError(403, `Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Guest-Session',
      'X-Upload-Token',
    ],
  })
);

// Logging
app.use(morgan(env.isProduction ? 'combined' : 'dev'));

// Body & cookie parsing with safe size limits
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(sanitizeInputs);

// Global API rate limiter
app.use('/api', apiRateLimiter);

// Health check
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    service: 'snapmemories-backend',
    name: 'SnapMemories',
    storage: isCloudinaryConfigured() ? 'cloudinary' : 'local',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
  });
});

// Serve uploaded cover images statically
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/photos', photoRoutes);
app.use('/api/guest', guestRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/selections', selectionRoutes);
app.use('/api/capture', captureRoutes);
app.use('/api/live-camera', liveCameraRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/privacy', privacyRoutes);

// 404 & centralized error handler
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
