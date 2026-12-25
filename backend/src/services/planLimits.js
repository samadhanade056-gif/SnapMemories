import mongoose from 'mongoose';
import { Photo } from '../models/Photo.js';
import { User } from '../models/User.js';
import { ApiError } from '../middleware/errorHandler.js';

const BYTES_PER_GB = 1024 * 1024 * 1024;

// Default Phase 14 SaaS plan quotas (override per-tier via env or User.plan)
export const PLAN_LIMITS = {
  starter: {
    maxPhotos: Number(process.env.PLAN_STARTER_MAX_PHOTOS) || 10000,
    maxStorageBytes: (Number(process.env.PLAN_STARTER_MAX_GB) || 50) * BYTES_PER_GB,
  },
  pro: {
    maxPhotos: Number(process.env.PLAN_PRO_MAX_PHOTOS) || 75000,
    maxStorageBytes: (Number(process.env.PLAN_PRO_MAX_GB) || 250) * BYTES_PER_GB,
  },
  studio: {
    maxPhotos: Number(process.env.PLAN_STUDIO_MAX_PHOTOS) || 250000,
    maxStorageBytes: (Number(process.env.PLAN_STUDIO_MAX_GB) || 1000) * BYTES_PER_GB,
  },
};

/**
 * Enforces plan photo-count & storage limits on every photo ingest path
 * (web, mobile_camera, ftp, desktop_uploader).
 */
export async function assertPlanAllowsUpload(photographerId, incomingBytes = 0) {
  const user = await User.findById(photographerId).select('plan role').lean();
  if (!user || user.role === 'admin') return;

  const planKey = (user.plan || 'starter').toLowerCase();
  const limits = PLAN_LIMITS[planKey] || PLAN_LIMITS.starter;

  const [usage] = await Photo.aggregate([
    { $match: { photographerId: new mongoose.Types.ObjectId(photographerId) } },
    {
      $group: {
        _id: null,
        totalPhotos: { $sum: 1 },
        totalBytes: { $sum: { $ifNull: ['$size', 0] } },
      },
    },
  ]);

  const currentPhotos = usage?.totalPhotos || 0;
  const currentBytes = usage?.totalBytes || 0;

  if (currentPhotos + 1 > limits.maxPhotos) {
    throw new ApiError(
      403,
      `Plan photo limit reached (${limits.maxPhotos.toLocaleString()} photos). Please upgrade your subscription to continue uploading.`
    );
  }

  if (currentBytes + incomingBytes > limits.maxStorageBytes) {
    const quotaGB = Math.round(limits.maxStorageBytes / BYTES_PER_GB);
    throw new ApiError(
      403,
      `Plan storage quota exceeded (${quotaGB} GB). Please upgrade your subscription to continue uploading.`
    );
  }
}
