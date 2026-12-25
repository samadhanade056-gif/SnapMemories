import { Router } from 'express';
import {
  getLiveCameraSnapshot,
  retryLivePhoto,
  reviewPhoto,
  toggleEventLiveMode,
} from '../controllers/liveCamera.controller.js';
import { authorize, protect } from '../middleware/auth.js';

const router = Router();

router.use(protect, authorize('photographer', 'admin'));

router.get('/:eventId', getLiveCameraSnapshot);
router.patch('/:eventId/live-mode', toggleEventLiveMode);
router.patch('/:eventId/photos/:photoId/review', reviewPhoto);
router.post('/:eventId/retry/:photoId', retryLivePhoto);

export default router;
