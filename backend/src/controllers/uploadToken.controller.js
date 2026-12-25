import QRCode from 'qrcode';
import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import {
  UploadToken,
  generateRawUploadToken,
  hashUploadToken,
} from '../models/UploadToken.js';
import { ingestPhoto } from '../services/ingestPhoto.js';
import { emitUploadTokenConnected } from '../config/socket.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';

function assertObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}.`);
  }
}

function assertEventOwnership(event, user) {
  if (!event) throw new ApiError(404, 'Event not found.');
  const isOwner = event.photographerId.toString() === user._id.toString();
  if (!isOwner && user.role !== 'admin') {
    throw new ApiError(403, 'You do not have permission to manage this event.');
  }
}

function buildCaptureUrl(rawToken) {
  const frontendUrl = (
    process.env.FRONTEND_URL ||
    process.env.CLIENT_URL?.split(',')[0] ||
    'http://localhost:5173'
  )
    .trim()
    .replace(/\/+$/, '');
  return `${frontendUrl}/capture/${rawToken}`;
}

async function generateCaptureQr(url) {
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 480,
    color: { dark: '#1C1917', light: '#FFFFFF' },
  });
}

/**
 * @route   POST /api/events/:eventId/upload-tokens
 * @desc    Create a labelled UploadToken (mobile/ftp/desktop) with expiry & return link + QR
 * @access  Private (photographer | admin)
 */
export const createUploadToken = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const label = String(req.body?.label || '').trim();
  const type = ['mobile', 'ftp', 'desktop'].includes(req.body?.type)
    ? req.body.type
    : 'mobile';
  const expiresInHours = Math.min(24 * 90, Math.max(1, Number(req.body?.expiresInHours) || 48));

  if (label.length < 2) {
    throw new ApiError(400, 'Please provide a shooter or camera label (at least 2 characters).');
  }

  const rawToken = generateRawUploadToken();
  const tokenHash = hashUploadToken(rawToken);
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

  const tokenDoc = await UploadToken.create({
    eventId: event._id,
    photographerId: req.user._id,
    label,
    type,
    tokenHash,
    expiresAt,
  });

  const captureUrl = buildCaptureUrl(rawToken);
  const qrDataUrl = await generateCaptureQr(captureUrl);

  return res.status(201).json({
    success: true,
    message: `Upload link created for "${label}". Save this link now — the raw token is shown once.`,
    uploadToken: tokenDoc.toJSON(),
    token: rawToken,
    captureUrl,
    qrDataUrl,
  });
});

/**
 * @route   GET /api/events/:eventId/upload-tokens
 * @desc    List all upload tokens for an event (hashes are never exposed)
 * @access  Private (photographer | admin)
 */
export const listUploadTokens = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const tokens = await UploadToken.find({ eventId: event._id }).sort({ createdAt: -1 });

  return res.status(200).json({
    success: true,
    tokens: tokens.map((t) => t.toJSON()),
  });
});

/**
 * @route   PATCH /api/events/:eventId/upload-tokens/:tokenId/revoke
 * @desc    Revoke an active upload token immediately
 * @access  Private (photographer | admin)
 */
export const revokeUploadToken = asyncHandler(async (req, res) => {
  const { eventId, tokenId } = req.params;
  assertObjectId(eventId, 'event ID');
  assertObjectId(tokenId, 'token ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const tokenDoc = await UploadToken.findOne({ _id: tokenId, eventId: event._id });
  if (!tokenDoc) throw new ApiError(404, 'Upload token not found.');

  tokenDoc.revoked = true;
  await tokenDoc.save();

  return res.status(200).json({
    success: true,
    message: `Token for "${tokenDoc.label}" has been revoked.`,
    uploadToken: tokenDoc.toJSON(),
  });
});

/**
 * @route   POST /api/events/:eventId/upload-tokens/:tokenId/regenerate
 * @desc    Rotate an upload token's hash, extend expiry, un-revoke, and return fresh link + QR
 * @access  Private (photographer | admin)
 */
export const regenerateUploadToken = asyncHandler(async (req, res) => {
  const { eventId, tokenId } = req.params;
  assertObjectId(eventId, 'event ID');
  assertObjectId(tokenId, 'token ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const tokenDoc = await UploadToken.findOne({ _id: tokenId, eventId: event._id });
  if (!tokenDoc) throw new ApiError(404, 'Upload token not found.');

  const expiresInHours = Math.min(24 * 90, Math.max(1, Number(req.body?.expiresInHours) || 48));
  const rawToken = generateRawUploadToken();

  tokenDoc.tokenHash = hashUploadToken(rawToken);
  tokenDoc.revoked = false;
  tokenDoc.expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
  await tokenDoc.save();

  const captureUrl = buildCaptureUrl(rawToken);
  const qrDataUrl = await generateCaptureQr(captureUrl);

  return res.status(200).json({
    success: true,
    message: `New capture link generated for "${tokenDoc.label}".`,
    uploadToken: tokenDoc.toJSON(),
    token: rawToken,
    captureUrl,
    qrDataUrl,
  });
});

/**
 * @route   GET /api/capture/info
 * @desc    Public capture metadata for /capture/:token PWA (authenticated via X-Upload-Token)
 * @access  UploadToken
 */
export const getCaptureInfo = asyncHandler(async (req, res) => {
  const tokenDoc = req.uploadToken;
  const event = req.scopedEvent;

  emitUploadTokenConnected(event._id, {
    eventId: event._id.toString(),
    tokenId: tokenDoc._id.toString(),
    label: tokenDoc.label,
    type: tokenDoc.type,
    connectedAt: new Date().toISOString(),
  });

  return res.status(200).json({
    success: true,
    event: {
      id: event._id,
      eventName: event.eventName,
      eventDate: event.eventDate,
      location: event.location,
      status: event.status,
      totalPhotos: event.totalPhotos || 0,
    },
    shooter: {
      label: tokenDoc.label,
      type: tokenDoc.type,
      uploadCount: tokenDoc.uploadCount || 0,
      expiresAt: tokenDoc.expiresAt,
    },
  });
});

/**
 * @route   POST /api/capture/upload
 * @desc    Upload ONE mobile camera image through the shared ingestPhoto service
 * @access  UploadToken (X-Upload-Token header, rate-limited per token)
 */
export const uploadCapturePhoto = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please attach a photo file under the "photo" field.');
  }

  const ctx = req.uploaderContext;
  const result = await ingestPhoto(req.file, ctx.scopedEventId, 'mobile_camera', {
    uploaderId: null,
    uploaderLabel: ctx.uploaderLabel,
    uploadTokenId: ctx.uploadTokenId,
  });

  return res.status(201).json({
    success: true,
    duplicate: Boolean(result.duplicate),
    message: result.duplicate
      ? 'Duplicate shot skipped.'
      : 'Photo uploaded & queued for AI indexing!',
    photo: result.photo,
    eventStats: result.eventStats,
  });
});
