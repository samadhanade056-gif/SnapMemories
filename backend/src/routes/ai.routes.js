import { Router } from 'express';
import {
  deleteGuestFaceData,
  getAiServiceHealth,
  getEventAiProgress,
  guestSelfieSearch,
  processEventAi,
  reportFaceMismatch,
  searchByEmbedding,
} from '../controllers/ai.controller.js';
import { authorize, protect } from '../middleware/auth.js';
import { selfieSearchRateLimiter } from '../middleware/rateLimiter.js';
import { photoMemoryUpload } from '../middleware/upload.js';

const router = Router();

// Public, rate-limited, QR-token-scoped guest selfie search endpoints
router.post(
  '/search',
  selfieSearchRateLimiter,
  photoMemoryUpload.single('selfie'),
  guestSelfieSearch
);
router.post('/report-mismatch', selfieSearchRateLimiter, reportFaceMismatch);
router.delete('/face-data/:deletionToken', deleteGuestFaceData);

// Protected studio endpoints
router.use(protect, authorize('photographer', 'admin'));

router.get('/status', getAiServiceHealth);
router.post('/process', processEventAi);
router.get('/progress/:eventId', getEventAiProgress);
router.post('/studio-search', searchByEmbedding);

export default router;
