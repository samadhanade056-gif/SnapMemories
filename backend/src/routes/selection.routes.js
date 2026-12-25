import { Router } from 'express';
import {
  deleteAlbum,
  exportSelectionsCsv,
  exportSelectionsZip,
  getEventSelections,
  getNotifications,
  markAllNotificationsRead,
  saveEventAlbum,
  submitGuestSelections,
} from '../controllers/selection.controller.js';
import { authorize, protect } from '../middleware/auth.js';

const router = Router();

// Public guest submission endpoint (scoped strictly by QR token)
router.post('/guest/:qrToken/submit', submitGuestSelections);

// Protected photographer endpoints
router.use(protect, authorize('photographer', 'admin'));

router.get('/notifications', getNotifications);
router.post('/notifications/read-all', markAllNotificationsRead);

router.get('/event/:eventId', getEventSelections);
router.post('/event/:eventId/albums', saveEventAlbum);
router.get('/event/:eventId/export/csv', exportSelectionsCsv);
router.get('/event/:eventId/export/zip', exportSelectionsZip);
router.delete('/albums/:albumId', deleteAlbum);

export default router;
