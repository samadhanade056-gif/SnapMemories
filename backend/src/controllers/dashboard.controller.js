import { Event } from '../models/Event.js';
import { Photo } from '../models/Photo.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const DEFAULT_STORAGE_QUOTA_GB = Number(process.env.DEFAULT_STORAGE_QUOTA_GB) || 50;
const BYTES_PER_GB = 1024 * 1024 * 1024;
const ACTIVITY_DAYS = 14;

function buildDateWindow(days) {
  const result = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    result.push({ date: key, label, uploads: 0, processed: 0 });
  }
  return result;
}

/**
 * @route   GET /api/dashboard/stats
 * @desc    Return aggregated dashboard stats strictly for the logged-in photographer
 * @access  Private (photographer | admin)
 */
export const getDashboardStats = asyncHandler(async (req, res) => {
  const ownerId = req.user._id;
  const startDate = new Date();
  startDate.setHours(0, 0, 0, 0);
  startDate.setDate(startDate.getDate() - (ACTIVITY_DAYS - 1));

  const [
    eventSummaryArr,
    photoSummaryArr,
    activityAgg,
    recentEvents,
  ] = await Promise.all([
    Event.aggregate([
      { $match: { photographerId: ownerId } },
      {
        $group: {
          _id: null,
          totalEvents: { $sum: 1 },
          totalClients: { $sum: { $ifNull: ['$clientCount', 0] } },
          eventPhotoSum: { $sum: { $ifNull: ['$totalPhotos', 0] } },
          eventAiSum: { $sum: { $ifNull: ['$aiProcessedCount', 0] } },
          eventStorageBytes: { $sum: { $ifNull: ['$storageUsedBytes', 0] } },
        },
      },
    ]),
    Photo.aggregate([
      { $match: { photographerId: ownerId } },
      {
        $group: {
          _id: null,
          totalPhotos: { $sum: 1 },
          aiProcessed: {
            $sum: { $cond: [{ $eq: ['$aiStatus', 'completed'] }, 1, 0] },
          },
          aiProcessing: {
            $sum: {
              $cond: [{ $in: ['$aiStatus', ['pending', 'processing']] }, 1, 0],
            },
          },
          clientSelections: {
            $sum: { $cond: [{ $eq: ['$isSelected', true] }, 1, 0] },
          },
          storageBytes: { $sum: { $ifNull: ['$size', 0] } },
        },
      },
    ]),
    Photo.aggregate([
      {
        $match: {
          photographerId: ownerId,
          uploadedAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$uploadedAt' },
          },
          uploads: { $sum: 1 },
          processed: {
            $sum: { $cond: [{ $eq: ['$aiStatus', 'completed'] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Event.find({ photographerId: ownerId })
      .sort({ createdAt: -1 })
      .limit(6)
      .select(
        'eventName slug eventDate location coverImage status totalPhotos aiProcessedCount clientCount storageUsedBytes createdAt'
      ),
  ]);

  const eventSummary = eventSummaryArr[0] || {
    totalEvents: 0,
    totalClients: 0,
    eventPhotoSum: 0,
    eventAiSum: 0,
    eventStorageBytes: 0,
  };

  const photoSummary = photoSummaryArr[0] || {
    totalPhotos: 0,
    aiProcessed: 0,
    aiProcessing: 0,
    clientSelections: 0,
    storageBytes: 0,
  };

  // Prefer live Photo collection totals; fall back to Event rollups if photos were tracked only on Event docs
  const totalPhotos = Math.max(photoSummary.totalPhotos, eventSummary.eventPhotoSum);
  const aiProcessed = Math.max(photoSummary.aiProcessed, eventSummary.eventAiSum);
  const usedBytes = Math.max(photoSummary.storageBytes, eventSummary.eventStorageBytes);
  const quotaBytes = DEFAULT_STORAGE_QUOTA_GB * BYTES_PER_GB;
  const usedGB = Number((usedBytes / BYTES_PER_GB).toFixed(2));
  const percent = Math.min(100, Number(((usedBytes / quotaBytes) * 100).toFixed(1)));

  // Fill complete 14-day activity window so charts always render smoothly
  const activityWindow = buildDateWindow(ACTIVITY_DAYS);
  const activityByDate = new Map(activityAgg.map((row) => [row._id, row]));
  const uploadActivity = activityWindow.map((day) => {
    const match = activityByDate.get(day.date);
    return match
      ? {
          ...day,
          uploads: match.uploads,
          processed: match.processed,
        }
      : day;
  });

  return res.status(200).json({
    success: true,
    data: {
      summary: {
        totalEvents: eventSummary.totalEvents,
        totalPhotos,
        totalClients: eventSummary.totalClients,
        aiProcessed,
        aiProcessing: photoSummary.aiProcessing,
        clientSelections: photoSummary.clientSelections,
      },
      storage: {
        usedBytes,
        usedGB,
        quotaBytes,
        quotaGB: DEFAULT_STORAGE_QUOTA_GB,
        percent,
      },
      uploadActivity,
      recentEvents: recentEvents.map((evt) => evt.toJSON()),
    },
  });
});
