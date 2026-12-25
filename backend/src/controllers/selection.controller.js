import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { ZipArchive } from 'archiver';
import { Event } from '../models/Event.js';
import { Photo } from '../models/Photo.js';
import { Client } from '../models/Client.js';
import { Selection } from '../models/Selection.js';
import { Album } from '../models/Album.js';
import { Notification } from '../models/Notification.js';
import { LOCAL_PHOTOS_DIR, getSignedPhotoUrls } from '../config/cloudinary.js';
import { notifyPhotographerSelectionSubmitted } from '../services/notifications.js';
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
    throw new ApiError(403, 'You do not have permission to access this event.');
  }
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * @route   POST /api/selections/guest/:qrToken/submit
 * @desc    Public guest endpoint to submit selected photos with name, contact & optional notes
 * @access  Public (QR-token scoped, enforces event expiry & albumQuota)
 */
export const submitGuestSelections = asyncHandler(async (req, res) => {
  const { qrToken } = req.params;
  const { name, contact, items } = req.body || {};

  if (!qrToken || qrToken.trim().length < 6) {
    throw new ApiError(400, 'Invalid gallery link.');
  }
  if (!name || String(name).trim().length < 2) {
    throw new ApiError(400, 'Please enter your name (at least 2 characters).');
  }
  if (!contact || String(contact).trim().length < 5) {
    throw new ApiError(400, 'Please enter a valid email or phone number.');
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'Please select at least one photo before submitting.');
  }

  const event = await Event.findOne({ qrToken: qrToken.trim() });
  if (!event) throw new ApiError(404, 'Wedding gallery not found.');
  if (event.status === 'draft' || event.status === 'archived') {
    throw new ApiError(403, 'This wedding gallery is not accepting selections right now.');
  }
  if (event.settings?.expiryDate && new Date(event.settings.expiryDate).getTime() < Date.now()) {
    throw new ApiError(410, 'This gallery link has expired.');
  }

  // Enforce album quota if configured on the event
  const albumQuota = Number(event.settings?.albumQuota) || 0;
  if (albumQuota > 0 && items.length > albumQuota) {
    throw new ApiError(
      400,
      `You can select up to ${albumQuota} photo${albumQuota === 1 ? '' : 's'} for this album.`
    );
  }

  const cleanIds = [
    ...new Set(
      items
        .map((i) => String(i?.photoId || ''))
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
    ),
  ];

  const validPhotos = await Photo.find({
    _id: { $in: cleanIds },
    eventId: event._id,
  }).select('_id');

  const validIdSet = new Set(validPhotos.map((p) => p._id.toString()));
  if (validIdSet.size === 0) {
    throw new ApiError(400, 'None of the selected photos belong to this gallery.');
  }

  const cleanName = String(name).trim().slice(0, 100);
  const cleanContact = String(contact).trim().slice(0, 120);

  let client = await Client.findOne({ eventId: event._id, contact: cleanContact });
  if (!client) {
    client = await Client.create({
      eventId: event._id,
      name: cleanName,
      contact: cleanContact,
      submittedAt: new Date(),
    });
  } else {
    client.name = cleanName;
    client.submittedAt = new Date();
    await client.save();
  }

  // Upsert selections so resubmissions update notes cleanly
  const ops = items
    .filter((item) => validIdSet.has(String(item?.photoId || '')))
    .map((item) => ({
      updateOne: {
        filter: { clientId: client._id, photoId: item.photoId },
        update: {
          $set: {
            eventId: event._id,
            selected: true,
            note: typeof item.note === 'string' ? item.note.trim().slice(0, 500) : '',
          },
        },
        upsert: true,
      },
    }));

  await Selection.bulkWrite(ops);

  // Sync Photo.isSelected & Event.clientCount
  const totalClients = await Client.countDocuments({ eventId: event._id });
  await Promise.all([
    Photo.updateMany({ _id: { $in: Array.from(validIdSet) } }, { $set: { isSelected: true } }),
    Event.updateOne({ _id: event._id }, { $set: { clientCount: totalClients } }),
    notifyPhotographerSelectionSubmitted({
      photographerId: event.photographerId,
      event,
      client,
      count: ops.length,
    }),
  ]);

  return res.status(201).json({
    success: true,
    message: `Submitted ${ops.length} selected photo${ops.length === 1 ? '' : 's'}. Thank you, ${cleanName}!`,
    client: client.toJSON(),
    submittedCount: ops.length,
  });
});

/**
 * @route   GET /api/selections/event/:eventId
 * @desc    Return clients, grouped selections with notes, most-selected ranking & albums
 * @access  Private (photographer | admin)
 */
export const getEventSelections = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const [clients, selections, albums, eventPhotos] = await Promise.all([
    Client.find({ eventId: event._id }).sort({ submittedAt: -1 }),
    Selection.find({ eventId: event._id, selected: true }).sort({ updatedAt: -1 }),
    Album.find({ eventId: event._id }).sort({ updatedAt: -1 }),
    Photo.find({ eventId: event._id }),
  ]);

  const photoMap = new Map();
  for (const photo of eventPhotos) {
    const signed = getSignedPhotoUrls(photo, 3600);
    photoMap.set(photo._id.toString(), {
      id: photo._id.toString(),
      imageUrl: signed.imageUrl,
      thumbnailUrl: signed.thumbnailUrl,
      originalName: photo.originalName || 'wedding-photo.jpg',
      totalFaces: photo.totalFaces || 0,
      size: photo.size || 0,
      uploadedAt: photo.uploadedAt,
    });
  }

  // Group selections by clientId & compute most-selected ranking
  const selectionsByClient = {};
  const countByPhoto = new Map();

  for (const sel of selections) {
    const cKey = sel.clientId.toString();
    const pKey = sel.photoId.toString();
    const photoObj = photoMap.get(pKey);
    if (!photoObj) continue;

    if (!selectionsByClient[cKey]) selectionsByClient[cKey] = [];
    selectionsByClient[cKey].push({
      id: sel._id.toString(),
      photoId: pKey,
      note: sel.note || '',
      updatedAt: sel.updatedAt,
      photo: photoObj,
    });

    countByPhoto.set(pKey, (countByPhoto.get(pKey) || 0) + 1);
  }

  const mostSelectedRanking = Array.from(countByPhoto.entries())
    .map(([photoId, selectionCount]) => ({
      photoId,
      selectionCount,
      photo: photoMap.get(photoId),
    }))
    .filter((entry) => entry.photo)
    .sort((a, b) => b.selectionCount - a.selectionCount);

  const clientList = clients.map((c) => {
    const id = c._id.toString();
    return {
      ...c.toJSON(),
      id,
      selectionCount: (selectionsByClient[id] || []).length,
    };
  });

  const formattedAlbums = albums.map((album) => ({
    id: album._id.toString(),
    eventId: album.eventId.toString(),
    albumName: album.albumName,
    photoIds: album.photoIds.map((pid) => pid.toString()),
    photos: album.photoIds
      .map((pid) => photoMap.get(pid.toString()))
      .filter(Boolean),
    updatedAt: album.updatedAt,
  }));

  return res.status(200).json({
    success: true,
    event: {
      id: event._id,
      eventName: event.eventName,
      albumQuota: event.settings?.albumQuota || 0,
    },
    clients: clientList,
    selectionsByClient,
    mostSelectedRanking,
    albums: formattedAlbums,
  });
});

/**
 * @route   POST /api/selections/event/:eventId/albums
 * @desc    Create or update an ordered Album (drag-and-drop sequence of photoIds)
 * @access  Private (photographer | admin)
 */
export const saveEventAlbum = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { albumId, albumName, photoIds } = req.body || {};
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  if (!albumName || String(albumName).trim().length < 2) {
    throw new ApiError(400, 'Album name must be at least 2 characters.');
  }

  const orderedIds = Array.isArray(photoIds)
    ? [...new Set(photoIds.map((id) => String(id)).filter((id) => mongoose.Types.ObjectId.isValid(id)))]
    : [];

  let album;
  if (albumId && mongoose.Types.ObjectId.isValid(albumId)) {
    album = await Album.findOne({ _id: albumId, eventId: event._id });
    if (!album) throw new ApiError(404, 'Album not found.');
    album.albumName = String(albumName).trim();
    album.photoIds = orderedIds;
    await album.save();
  } else {
    album = await Album.create({
      eventId: event._id,
      photographerId: req.user._id,
      albumName: String(albumName).trim(),
      photoIds: orderedIds,
    });
  }

  return res.status(200).json({
    success: true,
    message: `Album "${album.albumName}" saved (${orderedIds.length} photos).`,
    album: album.toJSON(),
  });
});

/**
 * @route   DELETE /api/selections/albums/:albumId
 * @desc    Delete a saved album
 * @access  Private (photographer | admin)
 */
export const deleteAlbum = asyncHandler(async (req, res) => {
  const { albumId } = req.params;
  assertObjectId(albumId, 'album ID');

  const album = await Album.findById(albumId);
  if (!album) throw new ApiError(404, 'Album not found.');

  if (album.photographerId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw new ApiError(403, 'You do not have permission to delete this album.');
  }

  await Album.deleteOne({ _id: album._id });

  return res.status(200).json({
    success: true,
    message: 'Album deleted.',
    deletedId: album._id,
  });
});

/**
 * @route   GET /api/selections/event/:eventId/export/csv?clientId=
 * @desc    Download selection list as CSV
 * @access  Private (photographer | admin)
 */
export const exportSelectionsCsv = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { clientId } = req.query;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const filter = { eventId: event._id, selected: true };
  if (clientId && mongoose.Types.ObjectId.isValid(clientId)) {
    filter.clientId = clientId;
  }

  const selections = await Selection.find(filter)
    .populate('clientId', 'name contact')
    .populate('photoId', 'originalName uploadedAt')
    .sort({ updatedAt: -1 });

  const header = ['Client Name', 'Contact', 'Photo Name', 'Photo ID', 'Note', 'Selected At']
    .map(escapeCsvCell)
    .join(',');

  const rows = selections.map((sel) =>
    [
      sel.clientId?.name || '',
      sel.clientId?.contact || '',
      sel.photoId?.originalName || '',
      sel.photoId?._id?.toString() || '',
      sel.note || '',
      sel.updatedAt ? new Date(sel.updatedAt).toISOString() : '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csvContent = [header, ...rows].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="selections-${event.slug || event._id}.csv"`
  );
  return res.status(200).send(csvContent);
});

/**
 * @route   GET /api/selections/event/:eventId/export/zip?clientId=&albumId=
 * @desc    Stream selected or album photos as a ZIP archive
 * @access  Private (photographer | admin)
 */
export const exportSelectionsZip = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { clientId, albumId } = req.query;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  let photoIds = [];
  if (albumId && mongoose.Types.ObjectId.isValid(albumId)) {
    const album = await Album.findOne({ _id: albumId, eventId: event._id });
    if (!album) throw new ApiError(404, 'Album not found.');
    photoIds = album.photoIds;
  } else {
    const filter = { eventId: event._id, selected: true };
    if (clientId && mongoose.Types.ObjectId.isValid(clientId)) {
      filter.clientId = clientId;
    }
    const selections = await Selection.find(filter).select('photoId');
    photoIds = [...new Set(selections.map((s) => s.photoId.toString()))];
  }

  if (photoIds.length === 0) {
    throw new ApiError(404, 'No selected photos available to download.');
  }

  const photos = await Photo.find({ _id: { $in: photoIds }, eventId: event._id });
  if (photos.length === 0) {
    throw new ApiError(404, 'No photo files found for export.');
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="selected-photos-${event.slug || event._id}.zip"`
  );

  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.on('error', (err) => {
    console.error('[ZIP-EXPORT] Archive error:', err.message);
  });
  archive.pipe(res);

  let index = 1;
  for (const photo of photos) {
    const safeName = `${String(index).padStart(3, '0')}-${(photo.originalName || 'photo.jpg').replace(/[^\w.-]/g, '_')}`;
    index += 1;

    try {
      if (photo.publicId?.startsWith('local:')) {
        const relative = photo.publicId.replace(/^local:/, '');
        const fullPath = path.join(LOCAL_PHOTOS_DIR, relative);
        if (fullPath.startsWith(LOCAL_PHOTOS_DIR) && fs.existsSync(fullPath)) {
          archive.file(fullPath, { name: safeName });
          continue;
        }
      }

      const signed = getSignedPhotoUrls(photo, 600);
      if (signed.imageUrl.startsWith('http')) {
        const imgRes = await fetch(signed.imageUrl);
        if (imgRes.ok) {
          const buf = Buffer.from(await imgRes.arrayBuffer());
          archive.append(buf, { name: safeName });
        }
      }
    } catch (err) {
      console.warn(`[ZIP-EXPORT] Skipping ${photo._id}:`, err.message);
    }
  }

  await archive.finalize();
});

/**
 * @route   GET /api/selections/notifications
 * @desc    Fetch recent notifications for logged-in photographer
 * @access  Private
 */
export const getNotifications = asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ recipientId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(20);
  const unreadCount = await Notification.countDocuments({
    recipientId: req.user._id,
    read: false,
  });

  return res.status(200).json({
    success: true,
    unreadCount,
    notifications: notifications.map((n) => n.toJSON()),
  });
});

/**
 * @route   POST /api/selections/notifications/read-all
 * @desc    Mark all notifications as read
 * @access  Private
 */
export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipientId: req.user._id, read: false },
    { $set: { read: true } }
  );
  return res.status(200).json({ success: true });
});
