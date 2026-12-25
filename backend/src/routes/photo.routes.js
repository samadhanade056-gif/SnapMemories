import { Router } from 'express';
import {
  bulkDeletePhotos,
  deletePhoto,
  getEventPhotos,
  serveSignedPhoto,
  uploadPhotos,
} from '../controllers/photo.controller.js';
import { authorize, protect } from '../middleware/auth.js';
import { authenticateUploader } from '../middleware/authenticateUploader.js';
import { photoMemoryUpload } from '../middleware/upload.js';

const router = Router();

// Signed private URL delivery route (authenticated via HMAC signature + expiry)
router.get('/signed/:photoId', serveSignedPhoto);

// Dual-auth upload route (accepts JWT cookie OR X-Upload-Token header)
router.post(
  '/upload',
  authenticateUploader,
  photoMemoryUpload.array('photos', 30),
  uploadPhotos
);

// Management routes require photographer/admin JWT
router.use(protect, authorize('photographer', 'admin'));

router.post('/bulk-delete', bulkDeletePhotos);
router.get('/:eventId', getEventPhotos);
router.delete('/:photoId', deletePhoto);

export default router;
