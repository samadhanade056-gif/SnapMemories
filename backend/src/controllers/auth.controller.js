import { User } from '../models/User.js';
import { AuthLog } from '../models/AuthLog.js';
import { env } from '../config/env.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import {
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
  verifyAuthToken,
} from '../utils/token.js';

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || '';
}

async function recordAuthEvent({ userId = null, email = '', role = 'unknown', action, req, reason = '' }) {
  try {
    await AuthLog.create({
      userId,
      email: String(email || '').toLowerCase().trim(),
      role: ['photographer', 'admin'].includes(role) ? role : 'unknown',
      action,
      ip: getClientIp(req),
      userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
      reason: String(reason || '').slice(0, 200),
      createdAt: new Date(),
    });
  } catch (err) {
    console.warn(`[AUTH_LOG] Failed to record "${action}" event:`, err.message);
  }
}

/**
 * @route   POST /api/auth/register
 * @desc    Register a new photographer studio account (role is always 'photographer')
 * @access  Public
 */
export const register = asyncHandler(async (req, res) => {
  const { name, email, password, studioName, phone } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.', [
      { field: 'email', message: 'This email is already registered.' },
    ]);
  }

  const now = new Date();

  // Always enforce 'photographer' on public signup to prevent privilege escalation
  const user = await User.create({
    name,
    email,
    password,
    studioName,
    phone: phone || '',
    role: 'photographer',
    lastLoginAt: now,
  });

  await recordAuthEvent({
    userId: user._id,
    email: user.email,
    role: user.role,
    action: 'register',
    req,
  });

  const token = signAuthToken(user);
  setAuthCookie(res, token);

  return res.status(201).json({
    success: true,
    message: 'Studio account created successfully.',
    user: user.toSafeObject(),
  });
});

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate user, record login event in MongoDB, and issue httpOnly JWT cookie
 * @access  Public
 */
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    await recordAuthEvent({
      email,
      action: 'login_failed',
      req,
      reason: 'user_not_found',
    });
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    await recordAuthEvent({
      userId: user._id,
      email: user.email,
      role: user.role,
      action: 'login_failed',
      req,
      reason: 'invalid_password',
    });
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (user.status === 'suspended') {
    await recordAuthEvent({
      userId: user._id,
      email: user.email,
      role: user.role,
      action: 'login_failed',
      req,
      reason: 'account_suspended',
    });
    throw new ApiError(
      403,
      user.suspendedReason
        ? `This studio account is suspended: ${user.suspendedReason}`
        : 'This studio account has been suspended. Please contact support.'
    );
  }

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  await recordAuthEvent({
    userId: user._id,
    email: user.email,
    role: user.role,
    action: 'login',
    req,
  });

  const token = signAuthToken(user);
  setAuthCookie(res, token);

  return res.status(200).json({
    success: true,
    message: 'Signed in successfully.',
    user: user.toSafeObject(),
  });
});

/**
 * @route   GET /api/auth/me
 * @desc    Get the currently authenticated user profile
 * @access  Private (protect)
 */
export const getMe = asyncHandler(async (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user.toSafeObject(),
  });
});

/**
 * @route   GET /api/auth/history
 * @desc    Get the currently authenticated user's login/logout history from MongoDB
 * @access  Private (protect)
 */
export const getAuthHistory = asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const logs = await AuthLog.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(limit);

  return res.status(200).json({
    success: true,
    history: logs.map((entry) => entry.toJSON()),
  });
});

/**
 * @route   POST /api/auth/logout
 * @desc    Record logout event in MongoDB and clear authentication cookie
 * @access  Public (best-effort session identification)
 */
export const logout = asyncHandler(async (req, res) => {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const token = req.cookies?.[env.cookieName] || bearerToken;

  if (token) {
    try {
      const decoded = verifyAuthToken(token);
      if (decoded?.sub) {
        const user = await User.findByIdAndUpdate(
          decoded.sub,
          { $set: { lastLogoutAt: new Date() } },
          { new: true }
        );

        await recordAuthEvent({
          userId: user?._id || decoded.sub,
          email: user?.email || '',
          role: user?.role || decoded.role || 'unknown',
          action: 'logout',
          req,
        });
      }
    } catch {
      // Token may already be expired/invalid; still clear cookie cleanly
    }
  }

  clearAuthCookie(res);

  return res.status(200).json({
    success: true,
    message: 'Signed out successfully.',
  });
});
