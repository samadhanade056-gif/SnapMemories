import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  getSignedPhotoUrls,
  isCloudinaryConfigured,
  uploadCoverBuffer,
} from '../config/cloudinary.js';
import { COVERS_DIR } from '../middleware/upload.js';
import { Event, generateQrToken, slugifyEventName } from '../models/Event.js';
import { Photo } from '../models/Photo.js';
import { Face } from '../models/Face.js';
import { deleteVectorsByEventId } from '../config/qdrant.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertEventOwnership(event, user) {
  if (!event) {
    throw new ApiError(404, 'Event not found.');
  }
  const isOwner = event.photographerId.toString() === user._id.toString();
  const isAdmin = user.role === 'admin';
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, 'You do not have permission to access this event.');
  }
}

/**
 * @route   POST /api/events/upload-cover
 * @desc    Upload a cover image file (JPG/PNG/WebP up to 5MB)
 * @access  Private (photographer | admin)
 */
export const uploadCoverImage = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please choose an image file to upload.');
  }

  // Upload cover directly to Cloudinary when configured
  if (isCloudinaryConfigured() || process.env.CLOUDINARY_REQUIRE_DIRECT === 'true') {
    const stored = await uploadCoverBuffer(req.file.buffer, {
      originalName: req.file.originalname,
    });
    return res.status(201).json({
      success: true,
      message: 'Cover image uploaded to Cloudinary.',
      url: stored.url,
      publicId: stored.publicId,
      filename: stored.filename,
      size: stored.size,
      storage: 'cloudinary',
    });
  }

  // Local development fallback when Cloudinary credentials are not set yet
  const ext = path.extname(req.file.originalname || '').toLowerCase() || '.jpg';
  const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
  const filename = `cover-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
  await fs.promises.writeFile(path.join(COVERS_DIR, filename), req.file.buffer);
  const relativeUrl = `/uploads/covers/${filename}`;

  return res.status(201).json({
    success: true,
    message: 'Cover image uploaded successfully.',
    url: relativeUrl,
    filename,
    size: req.file.size,
    storage: 'local',
  });
});

/**
 * @route   POST /api/events
 * @desc    Create a new wedding event owned by the logged-in photographer
 * @access  Private (photographer | admin)
 */
export const createEvent = asyncHandler(async (req, res) => {
  const { eventName, eventDate, location, coverImage, status, settings } = req.body;

  const event = await Event.create({
    photographerId: req.user._id,
    eventName,
    eventDate: new Date(eventDate),
    location: location || '',
    coverImage: coverImage || '',
    status: status || 'draft',
    slug: slugifyEventName(eventName),
    qrToken: generateQrToken(),
    settings: {
      allowDownload: settings?.allowDownload ?? true,
      requireGuestName: settings?.requireGuestName ?? false,
      privateOnlyYou: settings?.privateOnlyYou ?? true,
      // Private "Only You" albums require AI face search so guests can unlock their own photos
      faceSearchEnabled: (settings?.privateOnlyYou ?? true)
        ? true
        : (settings?.faceSearchEnabled ?? true),
      liveMode: settings?.liveMode ?? true,
      expiryDate: settings?.expiryDate ?? null,
      albumQuota: settings?.albumQuota ?? 0,
    },
  });

  return res.status(201).json({
    success: true,
    message: 'Wedding event created successfully.',
    event: event.toJSON(),
  });
});

/**
 * @route   GET /api/events
 * @desc    List paginated, searchable, filterable events for the logged-in photographer
 * @access  Private (photographer | admin)
 */
export const getEvents = asyncHandler(async (req, res) => {
  const { page = 1, limit = 9, search = '', status = 'all', sort = 'newest' } = req.query;

  const filter = {};
  // Strict ownership scoping (even admins viewing /api/events see their own unless expanded later)
  filter.photographerId = req.user._id;

  if (status && status !== 'all') {
    filter.status = status;
  }

  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ eventName: pattern }, { location: pattern }];
  }

  const sortMap = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    date_asc: { eventDate: 1 },
    date_desc: { eventDate: -1 },
    photos: { totalPhotos: -1, createdAt: -1 },
  };
  const sortOrder = sortMap[sort] || sortMap.newest;

  const skip = (page - 1) * limit;

  const [events, total, statusCountsAgg] = await Promise.all([
    Event.find(filter).sort(sortOrder).skip(skip).limit(limit),
    Event.countDocuments(filter),
    Event.aggregate([
      { $match: { photographerId: req.user._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const counts = { all: 0, draft: 0, live: 0, processing: 0, archived: 0 };
  for (const row of statusCountsAgg) {
    if (row._id in counts) counts[row._id] = row.count;
    counts.all += row.count;
  }

  return res.status(200).json({
    success: true,
    events: events.map((e) => e.toJSON()),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      hasNextPage: page * limit < total,
      hasPrevPage: page > 1,
    },
    counts,
  });
});

/**
 * @route   GET /api/events/:id
 * @desc    Fetch single event details (owner or admin only)
 * @access  Private (photographer | admin)
 */
export const getEventById = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  assertEventOwnership(event, req.user);

  const photos = await Photo.find({ eventId: event._id })
    .sort({ uploadedAt: -1 })
    .limit(24);

  return res.status(200).json({
    success: true,
    event: event.toJSON(),
    photos: photos.map((p) => {
      const json = p.toJSON();
      const signed = getSignedPhotoUrls(p);
      return {
        ...json,
        imageUrl: signed.imageUrl,
        url: signed.imageUrl,
        thumbnailUrl: signed.thumbnailUrl,
      };
    }),
  });
});

/**
 * @route   PUT /api/events/:id
 * @desc    Update event details, cover, status, or privacy settings (owner or admin only)
 * @access  Private (photographer | admin)
 */
export const updateEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  assertEventOwnership(event, req.user);

  const { eventName, eventDate, location, coverImage, status, settings } = req.body;

  if (eventName !== undefined) event.eventName = eventName;
  if (eventDate !== undefined) event.eventDate = new Date(eventDate);
  if (location !== undefined) event.location = location;
  if (coverImage !== undefined) event.coverImage = coverImage;
  if (status !== undefined) event.status = status;

  if (settings) {
    const nextPrivateOnlyYou =
      settings.privateOnlyYou ?? event.settings?.privateOnlyYou ?? true;
    event.settings = {
      allowDownload: settings.allowDownload ?? event.settings?.allowDownload ?? true,
      requireGuestName:
        settings.requireGuestName ?? event.settings?.requireGuestName ?? false,
      privateOnlyYou: nextPrivateOnlyYou,
      faceSearchEnabled: nextPrivateOnlyYou
        ? true
        : (settings.faceSearchEnabled ?? event.settings?.faceSearchEnabled ?? true),
      liveMode: settings.liveMode ?? event.settings?.liveMode ?? true,
      expiryDate:
        settings.expiryDate !== undefined
          ? settings.expiryDate
          : event.settings?.expiryDate ?? null,
      albumQuota:
        settings.albumQuota !== undefined
          ? Number(settings.albumQuota) || 0
          : event.settings?.albumQuota ?? 0,
    };
  }

  await event.save();

  return res.status(200).json({
    success: true,
    message: 'Event updated successfully.',
    event: event.toJSON(),
  });
});

/**
 * @route   DELETE /api/events/:id
 * @desc    Delete an event and its photos (owner or admin only)
 * @access  Private (photographer | admin)
 */
export const deleteEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  assertEventOwnership(event, req.user);

  await Promise.all([
    Photo.deleteMany({ eventId: event._id }),
    Face.deleteMany({ eventId: event._id }),
    deleteVectorsByEventId(event._id.toString()),
    Event.deleteOne({ _id: event._id }),
  ]);

  return res.status(200).json({
    success: true,
    message: 'Event deleted permanently.',
    deletedId: event._id,
  });
});

/**
 * @route   POST /api/events/:id/duplicate
 * @desc    Duplicate an event as a new draft with a fresh unguessable qrToken
 * @access  Private (photographer | admin)
 */
export const duplicateEvent = asyncHandler(async (req, res) => {
  const original = await Event.findById(req.params.id);
  assertEventOwnership(original, req.user);

  const cloneName = `${original.eventName} (Copy)`.slice(0, 120);

  const duplicate = await Event.create({
    photographerId: req.user._id,
    eventName: cloneName,
    eventDate: original.eventDate,
    location: original.location,
    coverImage: original.coverImage,
    status: 'draft',
    totalPhotos: 0,
    aiProcessedCount: 0,
    clientCount: 0,
    storageUsedBytes: 0,
    slug: slugifyEventName(cloneName),
    qrToken: generateQrToken(),
    settings: {
      allowDownload: original.settings?.allowDownload ?? true,
      requireGuestName: original.settings?.requireGuestName ?? false,
      privateOnlyYou: original.settings?.privateOnlyYou ?? true,
      faceSearchEnabled: (original.settings?.privateOnlyYou ?? true)
        ? true
        : (original.settings?.faceSearchEnabled ?? true),
      liveMode: original.settings?.liveMode ?? true,
      expiryDate: original.settings?.expiryDate ?? null,
      albumQuota: original.settings?.albumQuota ?? 0,
    },
  });

  return res.status(201).json({
    success: true,
    message: 'Event duplicated as a draft.',
    event: duplicate.toJSON(),
  });
});

/**
 * @route   GET /api/events/:id/qr
 * @desc    Generate high-resolution QR code pointing to {FRONTEND_URL}/g/:qrToken
 * @access  Private (photographer | admin)
 */
export const getEventQr = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  assertEventOwnership(event, req.user);

  const frontendUrl = (
    process.env.FRONTEND_URL ||
    process.env.CLIENT_URL?.split(',')[0] ||
    'http://localhost:5173'
  )
    .trim()
    .replace(/\/+$/, '');

  const guestUrl = `${frontendUrl}/g/${event.qrToken}`;

  const qrOptions = {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 600,
    color: {
      dark: '#1C1917',
      light: '#FFFFFF',
    },
  };

  if (req.query.format === 'png') {
    const pngBuffer = await QRCode.toBuffer(guestUrl, qrOptions);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="qr-${event.slug || event._id}.png"`
    );
    return res.status(200).send(pngBuffer);
  }

  const qrDataUrl = await QRCode.toDataURL(guestUrl, qrOptions);

  return res.status(200).json({
    success: true,
    guestUrl,
    qrToken: event.qrToken,
    qrDataUrl,
    event: {
      id: event._id,
      eventName: event.eventName,
      eventDate: event.eventDate,
      location: event.location,
      status: event.status,
      slug: event.slug,
    },
  });
});

/**
 * @route   POST /api/events/:id/regenerate-qr
 * @desc    Rotate the unguessable qrToken for security/revocation
 * @access  Private (photographer | admin)
 */
export const regenerateQrToken = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  assertEventOwnership(event, req.user);

  event.qrToken = generateQrToken();
  await event.save();

  return res.status(200).json({
    success: true,
    message: 'QR access token rotated successfully.',
    event: event.toJSON(),
  });
});
