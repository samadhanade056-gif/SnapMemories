import { Router } from 'express';
import {
  getAdminOverview,
  getAdminSettings,
  getAdminStorage,
  listAdminComplaints,
  listAdminEvents,
  listAdminPayments,
  listAdminPhotographers,
  listAdminSubscriptions,
  listAuditLogs,
  listAuthLogs,
  moderateComplaint,
  updateAdminEventStatus,
  updateAdminSettings,
  updatePhotographerStatus,
} from '../controllers/admin.controller.js';
import { authorize, protect } from '../middleware/auth.js';

const router = Router();

// Strictly protect EVERY admin endpoint with JWT + role: 'admin'
router.use(protect, authorize('admin'));

router.get('/overview', getAdminOverview);
router.get('/photographers', listAdminPhotographers);
router.patch('/photographers/:id/status', updatePhotographerStatus);
router.get('/events', listAdminEvents);
router.patch('/events/:id/status', updateAdminEventStatus);
router.get('/subscriptions', listAdminSubscriptions);
router.get('/payments', listAdminPayments);
router.get('/storage', getAdminStorage);
router.get('/complaints', listAdminComplaints);
router.patch('/complaints/:id', moderateComplaint);
router.get('/audit-logs', listAuditLogs);
router.get('/auth-logs', listAuthLogs);
router.get('/settings', getAdminSettings);
router.put('/settings', updateAdminSettings);

export default router;
