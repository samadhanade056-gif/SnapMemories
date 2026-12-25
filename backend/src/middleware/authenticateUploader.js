import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Event } from '../models/Event.js';
import { UploadToken, hashUploadToken } from '../models/UploadToken.js';
import { verifyAuthToken } from '../utils/token.js';
import { ApiError, asyncHandler } from './errorHandler.js';

// Lightweight in-memory per-token rate limiter (default: 120 uploads/minute per token)
const TOKEN_WINDOW_MS = 60 * 1000;
const TOKEN_MAX_REQUESTS = Number(process.env.UPLOAD_TOKEN_RATE_LIMIT_PER_MIN) || 120;
const tokenBuckets = new Map();

function checkTokenRateLimit(tokenId) {
  const now = Date.now();
  const key = String(tokenId);
  const bucket = tokenBuckets.get(key);

  if (!bucket || now - bucket.windowStart > TOKEN_WINDOW_MS) {
    tokenBuckets.set(key, { windowStart: now, count: 1 });
    return;
  }

  if (bucket.count >= TOKEN_MAX_REQUESTS) {
    throw new ApiError(
      429,
      'Upload rate limit reached for this token. Please pause a moment and try again.'
    );
  }

  bucket.count += 1;
}

const TOKEN_SOURCE_MAP = {
  mobile: 'mobile_camera',
  ftp: 'ftp',
  desktop: 'desktop_uploader',
};

/**
 * Dual authentication middleware for photo upload endpoints:
 * 1. Accepts `X-Upload-Token` header (scoped strictly to ONE event, hashed SHA-256 lookup,
 *    checks !revoked && expiresAt > now, enforces per-token rate limit).
 * 2. Otherwise accepts photographer JWT via httpOnly cookie or Bearer header.
 */
export const authenticateUploader = asyncHandler(async (req, _res, next) => {
  const rawUploadToken = req.headers['x-upload-token'];

  if (rawUploadToken && typeof rawUploadToken === 'string') {
    const tokenHash = hashUploadToken(rawUploadToken.trim());
    const tokenDoc = await UploadToken.findOne({ tokenHash });

    if (!tokenDoc) {
      throw new ApiError(401, 'Invalid upload token.');
    }
    if (tokenDoc.revoked) {
      throw new ApiError(403, 'This upload token has been revoked by the photographer.');
    }
    if (new Date(tokenDoc.expiresAt).getTime() < Date.now()) {
      throw new ApiError(403, 'This upload token has expired.');
    }

    const event = await Event.findById(tokenDoc.eventId);
    if (!event) {
      throw new ApiError(404, 'Event associated with this upload token no longer exists.');
    }
    if (event.status === 'archived') {
      throw new ApiError(403, 'This event has been archived and cannot accept uploads.');
    }

    checkTokenRateLimit(tokenDoc._id);

    req.uploadToken = tokenDoc;
    req.scopedEvent = event;
    req.uploaderContext = {
      type: 'token',
      source: TOKEN_SOURCE_MAP[tokenDoc.type] || 'mobile_camera',
      uploaderId: null,
      uploaderLabel: tokenDoc.label,
      uploadTokenId: tokenDoc._id,
      scopedEventId: event._id.toString(),
      photographerId: tokenDoc.photographerId,
    };
    return next();
  }

  // Fallback to photographer JWT cookie (or Authorization Bearer header)
  let jwtToken = req.cookies?.[env.cookieName];
  if (!jwtToken && req.headers.authorization?.startsWith('Bearer ')) {
    jwtToken = req.headers.authorization.split(' ')[1];
  }

  if (!jwtToken) {
    throw new ApiError(401, 'Authentication required (JWT cookie or X-Upload-Token).');
  }

  const decoded = verifyAuthToken(jwtToken);
  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new ApiError(401, 'Account associated with this session no longer exists.');
  }

  req.user = user;
  req.uploaderContext = {
    type: 'jwt',
    source: 'web',
    uploaderId: user._id,
    uploaderLabel: user.studioName || user.name || 'Studio Web',
    uploadTokenId: null,
    scopedEventId: null,
    photographerId: user._id,
  };
  return next();
});
