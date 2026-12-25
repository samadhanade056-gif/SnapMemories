import { Router } from 'express';
import {
  getGuestEventInfo,
  getGuestEventPhotos,
  toggleGuestFavorite,
} from '../controllers/guest.controller.js';

const router = Router();

router.get('/:qrToken', getGuestEventInfo);
router.get('/:qrToken/photos', getGuestEventPhotos);
router.post('/:qrToken/photos/:photoId/favorite', toggleGuestFavorite);

export default router;
