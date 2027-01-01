import mongoose from 'mongoose';

const bboxSchema = new mongoose.Schema(
  {
    x1: { type: Number, required: true },
    y1: { type: Number, required: true },
    x2: { type: Number, required: true },
    y2: { type: Number, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
  },
  { _id: false }
);

const faceSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    photoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Photo',
      required: true,
      index: true,
    },
    photographerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    qdrantPointId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    bbox: {
      type: bboxSchema,
      required: true,
    },
    detScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 1,
    },
    qualityScore: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Optional raw Float32Array (512-d, 2 KB) stored only when QDRANT_URL is not configured
    // (zero-card MongoDB Atlas vector fallback). Excluded from default projections.
    embeddingBytes: {
      type: Buffer,
      select: false,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        return ret;
      },
    },
  }
);

faceSchema.index({ eventId: 1, photoId: 1 });

export const Face = mongoose.model('Face', faceSchema);
export default Face;
