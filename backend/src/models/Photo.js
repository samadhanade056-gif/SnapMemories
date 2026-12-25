import mongoose from 'mongoose';

export const PHOTO_SOURCES = ['web', 'mobile_camera', 'ftp', 'desktop_uploader'];

const photoSchema = new mongoose.Schema(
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
    source: {
      type: String,
      enum: PHOTO_SOURCES,
      default: 'web',
      index: true,
    },
    uploaderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    uploaderLabel: {
      type: String,
      trim: true,
      maxlength: 120,
      default: 'Studio Web',
    },
    fileHash: {
      type: String,
      trim: true,
      default: '',
    },
    capturedAt: {
      type: Date,
      default: null,
    },
    originalFilename: {
      type: String,
      trim: true,
      default: '',
    },
    imageUrl: {
      type: String,
      required: true,
      trim: true,
    },
    thumbnailUrl: {
      type: String,
      trim: true,
      default: '',
    },
    publicId: {
      type: String,
      required: true,
      trim: true,
    },
    originalName: {
      type: String,
      trim: true,
      default: '',
    },
    uploadStatus: {
      type: String,
      enum: ['uploading', 'completed', 'failed'],
      default: 'completed',
      index: true,
    },
    aiStatus: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed'],
      default: 'pending',
      index: true,
    },
    reviewStatus: {
      type: String,
      enum: ['approved', 'pending_review', 'hidden'],
      default: 'approved',
      index: true,
    },
    ingestDelayMs: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalFaces: {
      type: Number,
      default: 0,
      min: 0,
    },
    size: {
      type: Number,
      default: 0,
      min: 0,
    },
    isSelected: {
      type: Boolean,
      default: false,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id;
        // Friendly aliases for existing UI & dashboard compatibility
        ret.event = ret.eventId;
        ret.url = ret.imageUrl;
        ret.sizeBytes = ret.size;
        ret.faceCount = ret.totalFaces;
        ret.originalName = ret.originalFilename || ret.originalName || '';
        delete ret._id;
        return ret;
      },
    },
  }
);

photoSchema.index({ eventId: 1, uploadedAt: -1 });
photoSchema.index({ photographerId: 1, uploadedAt: -1 });
// Unique compound index for duplicate detection (skips legacy empty-hash docs cleanly)
photoSchema.index(
  { eventId: 1, fileHash: 1 },
  {
    unique: true,
    partialFilterExpression: { fileHash: { $type: 'string', $gt: '' } },
  }
);

export const Photo = mongoose.model('Photo', photoSchema);
export default Photo;
