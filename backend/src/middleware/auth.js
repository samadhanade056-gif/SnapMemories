import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { verifyAuthToken } from '../utils/token.js';
import { ApiError, asyncHandler } from './errorHandler.js';

/**
 * Protect middleware: verifies JWT from httpOnly cookie (or Bearer fallback for API tools).
 * Attaches sanitized user document to `req.user`.
 */
export const protect = asyncHandler(async (req, _res, next) => {
  let token = req.cookies?.[env.cookieName];

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    throw new ApiError(401, 'Authentication required. Please sign in.');
  }

  const decoded = verifyAuthToken(token);
  const user = await User.findById(decoded.sub);

  if (!user) {
    throw new ApiError(401, 'The account for this session no longer exists.');
  }

  if (user.status === 'suspended') {
    throw new ApiError(
      403,
      user.suspendedReason
        ? `Your account has been suspended: ${user.suspendedReason}`
        : 'Your account has been suspended by an administrator.'
    );
  }

  req.user = user;
  next();
});

/**
 * Role authorization middleware factory.
 * Example: router.get('/admin/stats', protect, authorize('admin'), handler)
 */
export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(403, 'You do not have permission to access this resource.')
      );
    }

    return next();
  };
}
