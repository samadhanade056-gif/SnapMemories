import { Router } from 'express';
import {
  getAuthHistory,
  getMe,
  login,
  logout,
  register,
} from '../controllers/auth.controller.js';
import { protect } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validators/auth.validator.js';

const router = Router();

router.post('/register', authRateLimiter, validate(registerSchema), register);
router.post('/login', authRateLimiter, validate(loginSchema), login);
router.get('/me', protect, getMe);
router.get('/history', protect, getAuthHistory);
router.post('/logout', logout);

export default router;
