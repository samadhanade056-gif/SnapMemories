import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Event } from '../models/Event.js';
import { Photo } from '../models/Photo.js';
import { Face } from '../models/Face.js';
import { Payment } from '../models/Payment.js';
import { Complaint } from '../models/Complaint.js';
import { AuditLog } from '../models/AuditLog.js';
import { AuthLog } from '../models/AuthLog.js';
import { PlatformSettings } from '../models/PlatformSettings.js';
import { deleteStoredAsset, getSignedPhotoUrls } from '../config/cloudinary.js';
import { deleteVectorsByPhotoIds } from '../config/qdrant.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';

const BYTES_PER_GB = 1024 * 1024 * 1024;

function escapeRegex(str = '') {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function logAdminAction(req, action, targetType, targetId, detail) {
  try {
    await AuditLog.create({
      adminId: req.user._id,
      adminEmail: req.user.email,
      action,
      targetType,
      targetId: String(targetId || ''),
      detail: String(detail || ''),
      ip: req.ip || '',
    });
  } catch (err) {
    console.warn('[AUDIT] Failed to record admin action:', err.message);
  }
}

async function getOrCreateSettings() {
  let settings = await PlatformSettings.findOne({ key: 'global' });
  if (!settings) {
    settings = await PlatformSettings.create({ key: 'global' });
  }
  return settings;
}

/**
 * @route   GET /api/admin/overview
 */
export const getAdminOverview = asyncHandler(async (_req, res) => {
  const [
    totalPhotographers,
    suspendedPhotographers,
    totalEvents,
    activeEvents,
    photoAgg,
    openComplaints,
    paidRevenueAgg,
    monthlyRevenueAgg,
    recentAuditLogs,
  ] = await Promise.all([
    User.countDocuments({ role: 'photographer' }),
    User.countDocuments({ role: 'photographer', status: 'suspended' }),
    Event.countDocuments(),
    Event.countDocuments({ status: 'live' }),
    Photo.aggregate([
      {
        $group: {
          _id: null,
          totalPhotos: { $sum: 1 },
          totalBytes: { $sum: { $ifNull: ['$size', 0] } },
          totalFaces: { $sum: { $ifNull: ['$totalFaces', 0] } },
        },
      },
    ]),
    Complaint.countDocuments({ status: { $in: ['open', 'reviewing'] } }),
    Payment.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$amountInr' } } },
    ]),
    Payment.aggregate([
      { $match: { status: 'paid' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          revenue: { $sum: '$amountInr' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    AuditLog.find().sort({ createdAt: -1 }).limit(12),
  ]);

  // Build 6-month revenue trend filled with zeros when empty
  const revMap = new Map(monthlyRevenueAgg.map((r) => [r._id, r.revenue]));
  const revenueSeries = [];
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString('en-US', { month: 'short' });
    revenueSeries.push({ month: label, revenue: revMap.get(key) || 0 });
  }

  const pStat = photoAgg[0] || { totalPhotos: 0, totalBytes: 0, totalFaces: 0 };

  return res.status(200).json({
    success: true,
    kpis: {
      totalPhotographers,
      suspendedPhotographers,
      totalEvents,
      activeEvents,
      totalPhotos: pStat.totalPhotos,
      totalFaces: pStat.totalFaces,
      storageGB: Number((pStat.totalBytes / BYTES_PER_GB).toFixed(2)),
      openComplaints,
      totalRevenueInr: paidRevenueAgg[0]?.total || 0,
    },
    revenueSeries,
    recentAuditLogs: recentAuditLogs.map((l) => l.toJSON()),
  });
});

/**
 * @route   GET /api/admin/photographers
 */
export const listAdminPhotographers = asyncHandler(async (req, res) => {
  const search = String(req.query.search || '').trim();
  const status = String(req.query.status || 'all');

  const filter = { role: 'photographer' };
  if (status === 'active' || status === 'suspended') filter.status = status;
  if (search) {
    const re = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: re }, { email: re }, { studioName: re }];
  }

  const users = await User.find(filter).sort({ createdAt: -1 }).limit(100);
  const userIds = users.map((u) => u._id);

  const [eventCounts, photoCounts] = await Promise.all([
    Event.aggregate([
      { $match: { photographerId: { $in: userIds } } },
      { $group: { _id: '$photographerId', events: { $sum: 1 } } },
    ]),
    Photo.aggregate([
      { $match: { photographerId: { $in: userIds } } },
      {
        $group: {
          _id: '$photographerId',
          photos: { $sum: 1 },
          bytes: { $sum: { $ifNull: ['$size', 0] } },
        },
      },
    ]),
  ]);

  const eMap = new Map(eventCounts.map((r) => [r._id.toString(), r.events]));
  const pMap = new Map(photoCounts.map((r) => [r._id.toString(), r]));

  const photographers = users.map((u) => {
    const id = u._id.toString();
    const p = pMap.get(id) || { photos: 0, bytes: 0 };
    return {
      ...u.toSafeObject(),
      plan: u.plan || 'starter',
      status: u.status || 'active',
      suspendedReason: u.suspendedReason || '',
      eventCount: eMap.get(id) || 0,
      photoCount: p.photos,
      storageGB: Number((p.bytes / BYTES_PER_GB).toFixed(3)),
    };
  });

  return res.status(200).json({ success: true, photographers });
});

/**
 * @route   PATCH /api/admin/photographers/:id/status
 */
export const updatePhotographerStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid photographer ID.');

  const { status, reason = '' } = req.body || {};
  if (!['active', 'suspended'].includes(status)) {
    throw new ApiError(400, 'Status must be active or suspended.');
  }

  const user = await User.findOne({ _id: id, role: 'photographer' });
  if (!user) throw new ApiError(404, 'Photographer not found.');

  user.status = status;
  user.suspendedReason = status === 'suspended' ? String(reason).trim().slice(0, 240) : '';
  user.suspendedAt = status === 'suspended' ? new Date() : null;
  await user.save();

  await logAdminAction(
    req,
    status === 'suspended' ? 'photographer_suspended' : 'photographer_activated',
    'user',
    user._id,
    `${user.email} set to ${status}${reason ? ` (${reason})` : ''}`
  );

  return res.status(200).json({
    success: true,
    message: `${user.studioName || user.name} is now ${status}.`,
    photographer: user.toSafeObject(),
  });
});

/**
 * @route   GET /api/admin/events
 */
export const listAdminEvents = asyncHandler(async (_req, res) => {
  const events = await Event.find()
    .populate('photographerId', 'name studioName email')
    .sort({ createdAt: -1 })
    .limit(100);

  return res.status(200).json({
    success: true,
    events: events.map((e) => ({
      ...e.toJSON(),
      owner: e.photographerId
        ? {
            id: e.photographerId._id,
            name: e.photographerId.name,
            studioName: e.photographerId.studioName,
            email: e.photographerId.email,
          }
        : null,
    })),
  });
});

/**
 * @route   PATCH /api/admin/events/:id/status
 */
export const updateAdminEventStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid event ID.');

  const { status } = req.body || {};
  if (!['draft', 'live', 'processing', 'archived'].includes(status)) {
    throw new ApiError(400, 'Invalid event status.');
  }

  const event = await Event.findById(id);
  if (!event) throw new ApiError(404, 'Event not found.');

  event.status = status;
  await event.save();

  await logAdminAction(
    req,
    status === 'archived' ? 'event_archived' : 'event_status_updated',
    'event',
    event._id,
    `Event "${event.eventName}" changed to ${status}`
  );

  return res.status(200).json({ success: true, event: event.toJSON() });
});

/**
 * @route   GET /api/admin/subscriptions
 */
export const listAdminSubscriptions = asyncHandler(async (_req, res) => {
  const [countsAgg, users] = await Promise.all([
    User.aggregate([
      { $match: { role: 'photographer' } },
      { $group: { _id: { $ifNull: ['$plan', 'starter'] }, count: { $sum: 1 } } },
    ]),
    User.find({ role: 'photographer' })
      .sort({ createdAt: -1 })
      .select('name studioName email plan status createdAt'),
  ]);

  const breakdown = { starter: 0, pro: 0, studio: 0 };
  for (const row of countsAgg) {
    if (row._id in breakdown) breakdown[row._id] = row.count;
  }

  return res.status(200).json({
    success: true,
    breakdown,
    subscribers: users.map((u) => ({
      id: u._id,
      name: u.name,
      studioName: u.studioName,
      email: u.email,
      plan: u.plan || 'starter',
      status: u.status || 'active',
      createdAt: u.createdAt,
    })),
  });
});

/**
 * @route   GET /api/admin/payments
 */
export const listAdminPayments = asyncHandler(async (_req, res) => {
  const payments = await Payment.find()
    .populate('photographerId', 'name studioName email')
    .sort({ createdAt: -1 })
    .limit(100);

  const totalRevenueInr = payments
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + p.amountInr, 0);

  return res.status(200).json({
    success: true,
    totalRevenueInr,
    payments: payments.map((p) => ({
      ...p.toJSON(),
      studio: p.photographerId?.studioName || p.photographerId?.name || 'Unknown',
      email: p.photographerId?.email || '',
    })),
  });
});

/**
 * @route   GET /api/admin/storage
 */
export const getAdminStorage = asyncHandler(async (_req, res) => {
  const byOwner = await Photo.aggregate([
    {
      $group: {
        _id: '$photographerId',
        photos: { $sum: 1 },
        bytes: { $sum: { $ifNull: ['$size', 0] } },
      },
    },
    { $sort: { bytes: -1 } },
    { $limit: 50 },
  ]);

  const users = await User.find({ _id: { $in: byOwner.map((b) => b._id) } }).select(
    'name studioName email plan'
  );
  const uMap = new Map(users.map((u) => [u._id.toString(), u]));

  const totalBytes = byOwner.reduce((sum, row) => sum + row.bytes, 0);
  const totalPhotos = byOwner.reduce((sum, row) => sum + row.photos, 0);

  const studios = byOwner.map((row) => {
    const user = uMap.get(row._id?.toString());
    const quotaGB = user?.plan === 'studio' ? 1000 : user?.plan === 'pro' ? 250 : 50;
    const usedGB = Number((row.bytes / BYTES_PER_GB).toFixed(3));
    return {
      photographerId: row._id,
      studioName: user?.studioName || user?.name || 'Unknown Studio',
      email: user?.email || '',
      plan: user?.plan || 'starter',
      photos: row.photos,
      usedGB,
      quotaGB,
      percent: Math.min(100, Number(((usedGB / quotaGB) * 100).toFixed(1))),
    };
  });

  return res.status(200).json({
    success: true,
    totalPhotos,
    totalGB: Number((totalBytes / BYTES_PER_GB).toFixed(2)),
    studios,
  });
});

/**
 * @route   GET /api/admin/complaints
 */
export const listAdminComplaints = asyncHandler(async (_req, res) => {
  const complaints = await Complaint.find()
    .populate('eventId', 'eventName status')
    .populate('photoId', 'publicId imageUrl thumbnailUrl originalFilename reviewStatus')
    .sort({ createdAt: -1 })
    .limit(100);

  const formatted = complaints.map((c) => {
    const photo = c.photoId;
    const signed = photo ? getSignedPhotoUrls(photo) : null;
    return {
      ...c.toJSON(),
      eventName: c.eventId?.eventName || 'Unknown Event',
      photo: photo
        ? {
            id: photo._id,
            originalFilename: photo.originalFilename,
            reviewStatus: photo.reviewStatus,
            thumbnailUrl: signed?.thumbnailUrl || photo.thumbnailUrl,
          }
        : null,
    };
  });

  return res.status(200).json({ success: true, complaints: formatted });
});

/**
 * @route   PATCH /api/admin/complaints/:id
 * @desc    Resolve/dismiss complaint or execute photo takedown (hide or delete photo + vector)
 */
export const moderateComplaint = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid complaint ID.');

  const { action, resolutionNote = '' } = req.body || {};
  // action: 'hide_photo' | 'delete_photo' | 'dismiss' | 'resolve'
  const complaint = await Complaint.findById(id);
  if (!complaint) throw new ApiError(404, 'Complaint not found.');

  let auditAction = 'complaint_resolved';
  let detail = `Complaint ${id} action=${action}`;

  if (action === 'hide_photo' && complaint.photoId) {
    await Photo.updateOne({ _id: complaint.photoId }, { $set: { reviewStatus: 'hidden' } });
    complaint.status = 'resolved';
    auditAction = 'photo_takedown_hidden';
    detail = `Hid photo ${complaint.photoId} for complaint ${id}`;
  } else if (action === 'delete_photo' && complaint.photoId) {
    const photo = await Photo.findById(complaint.photoId);
    if (photo) {
      await Promise.allSettled([
        deleteStoredAsset(photo.publicId),
        deleteVectorsByPhotoIds([photo._id.toString()]),
        Face.deleteMany({ photoId: photo._id }),
      ]);
      await Photo.deleteOne({ _id: photo._id });
    }
    complaint.status = 'resolved';
    auditAction = 'photo_takedown_deleted';
    detail = `Deleted photo ${complaint.photoId} for complaint ${id}`;
  } else if (action === 'dismiss') {
    complaint.status = 'dismissed';
    auditAction = 'complaint_dismissed';
  } else {
    complaint.status = 'resolved';
  }

  complaint.resolutionNote = String(resolutionNote).trim().slice(0, 500);
  complaint.resolvedBy = req.user._id;
  complaint.resolvedAt = new Date();
  await complaint.save();

  await logAdminAction(req, auditAction, 'complaint', complaint._id, detail);

  return res.status(200).json({
    success: true,
    message: `Moderation action "${action}" completed.`,
    complaint: complaint.toJSON(),
  });
});

/**
 * @route   GET /api/admin/audit-logs
 */
export const listAuditLogs = asyncHandler(async (_req, res) => {
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100);
  return res.status(200).json({ success: true, logs: logs.map((l) => l.toJSON()) });
});

/**
 * @route   GET /api/admin/auth-logs
 */
export const listAuthLogs = asyncHandler(async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
  const filter = {};
  if (req.query.action && ['register', 'login', 'logout', 'login_failed'].includes(req.query.action)) {
    filter.action = req.query.action;
  }
  const logs = await AuthLog.find(filter).sort({ createdAt: -1 }).limit(limit);
  return res.status(200).json({ success: true, logs: logs.map((l) => l.toJSON()) });
});

/**
 * @route   GET /api/admin/settings
 */
export const getAdminSettings = asyncHandler(async (_req, res) => {
  const settings = await getOrCreateSettings();
  return res.status(200).json({ success: true, settings: settings.toJSON() });
});

/**
 * @route   PUT /api/admin/settings
 */
export const updateAdminSettings = asyncHandler(async (req, res) => {
  const settings = await getOrCreateSettings();
  const allowed = [
    'siteName',
    'supportEmail',
    'maxUploadSizeMb',
    'defaultStorageQuotaGb',
    'faceMatchThreshold',
    'allowNewSignups',
    'maintenanceMode',
    'liveModeDefault',
  ];

  for (const field of allowed) {
    if (req.body?.[field] !== undefined) {
      settings[field] = req.body[field];
    }
  }
  settings.updatedBy = req.user._id;
  await settings.save();

  await logAdminAction(
    req,
    'settings_updated',
    'settings',
    settings._id,
    'Updated global platform configuration'
  );

  return res.status(200).json({
    success: true,
    message: 'Platform settings saved.',
    settings: settings.toJSON(),
  });
});
