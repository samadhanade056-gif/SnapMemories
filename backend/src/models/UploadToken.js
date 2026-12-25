import crypto from 'node:crypto';
import mongoose from 'mongoose';

export function generateRawUploadToken() {
  return crypto.randomBytes(24).toString('base64url');
}

export function hashUploadToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

const uploadTokenSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    photographerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    label: {
      type: String,
      required: [true, 'Shooter or source label is required'],
      trim: true,
      minlength: [2, 'Label must be at least 2 characters'],
      maxlength: [80, 'Label cannot exceed 80 characters'],
    },
    type: {
      type: String,
      enum: ['mobile', 'ftp', 'desktop'],
      default: 'mobile',
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    revoked: {
      type: Boolean,
      default: false,
      index: true,
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
    uploadCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.tokenHash; // Never expose tokenHash in API responses
        return ret;
      },
    },
  }
);

uploadTokenSchema.index({ eventId: 1, createdAt: -1 });

export const UploadToken = mongoose.model('UploadToken', uploadTokenSchema);
export default UploadToken;
