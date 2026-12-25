import { Router } from 'express';
import {
  getCaptureInfo,
  uploadCapturePhoto,
} from '../controllers/uploadToken.controller.js';
import { authenticateUploader } from '../middleware/authenticateUploader.js';
import { photoMemoryUpload } from '../middleware/upload.js';

const router = Router();

router.use(authenticateUploader);

router.get('/info', getCaptureInfo);
router.post('/upload', photoMemoryUpload.single('photo'), uploadCapturePhoto);

export default router;
