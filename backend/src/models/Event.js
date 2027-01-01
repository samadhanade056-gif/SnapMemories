import crypto from 'node:crypto';
import mongoose from 'mongoose';

export function generateQrToken() {
  return crypto.randomBytes(24).toString('base64url');
}

export function slugifyEventName(name = '') {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'wedding-event'}-${suffix}`;
}

const eventSettingsSchema = new mongoose.Schema(
  {
    allowDownload: {
      type: Boolean,
      default: true,
    },
    requireGuestName: {
      type: Boolean,
      default: false,
    },
    faceSearchEnabled: {
      type: Boolean,
      default: true,
    },
    privateOnlyYou: {
      type: Boolean,
      default: false, // When true, hides full gallery so guests only see photos containing their own face
    },
    expiryDate: {
      type: Date,
      default: null,
    },
    albumQuota: {
      type: Number,
      default: 0, // 0 means unlimited selections
      min: 0,
    },
    liveMode: {
      type: Boolean,
      default: true, // When true, new photos publish immediately; when false, enter review queue
    },
  },
  { _id: false }
);

const eventSchema = new mongoose.Schema(
  {
    photographerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Photographer owner is required'],
      index: true,
    },
    eventName: {
      type: String,
      required: [true, 'Event name is required'],
      trim: true,
      minlength: [2, 'Event name must be at least 2 characters'],
      maxlength: [120, 'Event name cannot exceed 120 characters'],
    },
    eventDate: {
      type: Date,
      required: [true, 'Event date is required'],
      default: Date.now,
    },
    location: {
      type: String,
      trim: true,
      maxlength: [160, 'Location cannot exceed 160 characters'],
      default: '',
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    coverImage: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: {
        values: ['draft', 'live', 'processing', 'archived'],
        message: 'Status must be draft, live, processing, or archived',
      },
      default: 'draft',
      index: true,
    },
    totalPhotos: {
      type: Number,
      default: 0,
      min: 0,
    },
    aiProcessedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    clientCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    storageUsedBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    biometricPurgedAt: {
      type: Date,
      default: null,
    },
    qrToken: {
      type: String,
      required: true,
      unique: true,
      index: true,
      default: generateQrToken,
    },
    settings: {
      type: eventSettingsSchema,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id;
        // Friendly aliases for existing dashboard UI components
        ret.title = ret.eventName;
        ret.coupleName = ret.eventName;
        ret.date = ret.eventDate;
        ret.photoCount = ret.totalPhotos;
        delete ret._id;
        return ret;
      },
    },
  }
);

eventSchema.index({ photographerId: 1, createdAt: -1 });
eventSchema.index({ photographerId: 1, status: 1 });
eventSchema.index({ eventName: 'text', location: 'text' });

eventSchema.pre('validate', function ensureTokens(next) {
  if (!this.qrToken) {
    this.qrToken = generateQrToken();
  }
  if (!this.slug) {
    this.slug = slugifyEventName(this.eventName);
  }
  next();
});

export const Event = mongoose.model('Event', eventSchema);
export default Event;
