import { Router } from 'express';
import {
  createEvent,
  deleteEvent,
  duplicateEvent,
  getEventById,
  getEventQr,
  getEvents,
  regenerateQrToken,
  updateEvent,
  uploadCoverImage,
} from '../controllers/event.controller.js';
import {
  createUploadToken,
  listUploadTokens,
  regenerateUploadToken,
  revokeUploadToken,
} from '../controllers/uploadToken.controller.js';
import {
  createFtpCredential,
  listFtpCredentials,
  regenerateFtpCredential,
  revokeFtpCredential,
  testFtpServerConnection,
} from '../controllers/ftp.controller.js';
import { authorize, protect } from '../middleware/auth.js';
import { coverUpload } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  createEventSchema,
  eventIdParamSchema,
  listEventsQuerySchema,
  updateEventSchema,
} from '../validators/event.validator.js';

const router = Router();

router.use(protect, authorize('photographer', 'admin'));

// Cover upload must be registered before /:id
router.post('/upload-cover', coverUpload.single('cover'), uploadCoverImage);

router
  .route('/')
  .post(validate(createEventSchema), createEvent)
  .get(validate(listEventsQuerySchema), getEvents);

router
  .route('/:id')
  .get(validate(eventIdParamSchema), getEventById)
  .put(validate(updateEventSchema), updateEvent)
  .delete(validate(eventIdParamSchema), deleteEvent);

router.get('/:id/qr', validate(eventIdParamSchema), getEventQr);
router.post('/:id/duplicate', validate(eventIdParamSchema), duplicateEvent);
router.post('/:id/regenerate-qr', validate(eventIdParamSchema), regenerateQrToken);

// Multi-source shooter upload tokens (mobile camera, FTP, desktop)
router.get('/:eventId/upload-tokens', listUploadTokens);
router.post('/:eventId/upload-tokens', createUploadToken);
router.patch('/:eventId/upload-tokens/:tokenId/revoke', revokeUploadToken);
router.post('/:eventId/upload-tokens/:tokenId/regenerate', regenerateUploadToken);

// Professional camera FTP ingest credentials
router.get('/:eventId/ftp-credentials', listFtpCredentials);
router.post('/:eventId/ftp-credentials', createFtpCredential);
router.post('/:eventId/ftp-credentials/test', testFtpServerConnection);
router.patch('/:eventId/ftp-credentials/:credId/revoke', revokeFtpCredential);
router.post('/:eventId/ftp-credentials/:credId/regenerate', regenerateFtpCredential);

export default router;
