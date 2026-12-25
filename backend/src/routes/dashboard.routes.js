import { Router } from 'express';
import { getDashboardStats } from '../controllers/dashboard.controller.js';
import { authorize, protect } from '../middleware/auth.js';

const router = Router();

router.get('/stats', protect, authorize('photographer', 'admin'), getDashboardStats);

export default router;
