import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Photo } from '../models/Photo.js';
import { getSignedPhotoUrls } from '../config/cloudinary.js';
import { warmAiService } from '../services/aiClient.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';

/**
 * Fetches an event by qrToken and strictly enforces public availability + expiry rules.
 */
async function resolveAccessibleGuestEvent(qrToken) {
  if (!qrToken || typeof qrToken !== 'string' || qrToken.trim().length < 6) {
    throw new ApiError(404, 'Gallery link is invalid.');
  }

  const event = await Event.findOne({ qrToken: qrToken.trim() });
  if (!event) {
    throw new ApiError(404, 'This wedding gallery could not be found.');
  }

  if (event.status === 'archived') {
    throw new ApiError(403, 'This wedding gallery has been archived by the photographer.');
  }

  if (event.status === 'draft') {
    throw new ApiError(403, 'This wedding gallery is not live yet. Please check back soon.');
  }

  const expiryDate = event.settings?.expiryDate;
  if (expiryDate && new Date(expiryDate).getTime() < Date.now()) {
    throw new ApiError(410, 'This gallery link has expired.');
  }

  return event;
}

/**
 * @route   GET /api/guest/:qrToken
 * @desc    Public guest event info (no login required, enforces expiry & privacy)
 * @access  Public
 */
export const getGuestEventInfo = asyncHandler(async (req, res) => {
  const event = await resolveAccessibleGuestEvent(req.params.qrToken);

  // Start waking the AI service immediately as the guest reads the welcome/consent screen
  warmAiService();

  return res.status(200).json({
    success: true,
    event: {
      id: event._id,
      eventName: event.eventName,
      eventDate: event.eventDate,
      location: event.location,
      coverImage: event.coverImage,
      status: event.status,
      totalPhotos: event.totalPhotos || 0,
      settings: {
        allowDownload: event.settings?.allowDownload ?? true,
        requireGuestName: event.settings?.requireGuestName ?? false,
        faceSearchEnabled: event.settings?.privateOnlyYou !== false
          ? true
          : (event.settings?.faceSearchEnabled ?? true),
        privateOnlyYou: event.settings?.privateOnlyYou !== false,
        expiryDate: event.settings?.expiryDate ?? null,
        albumQuota: event.settings?.albumQuota ?? 0,
      },
    },
  });
});

/**
 * @route   GET /api/guest/:qrToken/photos
 * @desc    Public paginated guest photos with expiring signed URLs
 * @access  Public
 */
export const getGuestEventPhotos = asyncHandler(async (req, res) => {
  const event = await resolveAccessibleGuestEvent(req.params.qrToken);

  if (event.settings?.privateOnlyYou !== false) {
    throw new ApiError(
      403,
      'This is a private album. Scan your selfie to view only the photos you appear in.'
    );
  }

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 24));
  const skip = (page - 1) * limit;

  const [photos, total] = await Promise.all([
    Photo.find({
      eventId: event._id,
      uploadStatus: 'completed',
      reviewStatus: { $nin: ['pending_review', 'hidden'] },
    })
      .sort({ uploadedAt: -1 })
      .skip(skip)
      .limit(limit),
    Photo.countDocuments({
      eventId: event._id,
      uploadStatus: 'completed',
      reviewStatus: { $nin: ['pending_review', 'hidden'] },
    }),
  ]);

  const allowDownload = event.settings?.allowDownload ?? true;

  const formatted = photos.map((photo) => {
    const signed = getSignedPhotoUrls(photo, 3600);
    return {
      id: photo._id,
      imageUrl: allowDownload ? signed.imageUrl : signed.thumbnailUrl,
      thumbnailUrl: signed.thumbnailUrl,
      totalFaces: photo.totalFaces || 0,
      isSelected: Boolean(photo.isSelected),
      originalName: photo.originalName || '',
      uploadedAt: photo.uploadedAt,
    };
  });

  return res.status(200).json({
    success: true,
    allowDownload,
    photos: formatted,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      hasNextPage: page * limit < total,
      hasPrevPage: page > 1,
    },
  });
});

/**
 * @route   POST /api/guest/:qrToken/photos/:photoId/favorite
 * @desc    Toggle favorite flag on a photo for photographer Client Selections
 * @access  Public (scoped strictly by valid event qrToken)
 */
export const toggleGuestFavorite = asyncHandler(async (req, res) => {
  const event = await resolveAccessibleGuestEvent(req.params.qrToken);
  const { photoId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(photoId)) {
    throw new ApiError(400, 'Invalid photo ID.');
  }

  const photo = await Photo.findOne({ _id: photoId, eventId: event._id });
  if (!photo) {
    throw new ApiError(404, 'Photo not found in this gallery.');
  }

  photo.isSelected = Boolean(req.body?.isSelected);
  await photo.save();

  return res.status(200).json({
    success: true,
    photoId: photo._id,
    isSelected: photo.isSelected,
  });
});
