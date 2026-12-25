import crypto from 'node:crypto';
import mongoose from 'mongoose';

export function generateDeletionToken() {
  return crypto.randomBytes(24).toString('base64url');
}

const notMeReportSchema = new mongoose.Schema(
  {
    photoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Photo',
      required: true,
    },
    reportedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const faceConsentSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    deletionToken: {
      type: String,
      required: true,
      unique: true,
      index: true,
      default: generateDeletionToken,
    },
    purpose: {
      type: String,
      required: true,
      default: 'one_time_wedding_photo_search',
    },
    guestName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    selfieStored: {
      type: Boolean,
      default: false,
    },
    matchedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    notMeReports: {
      type: [notMeReportSchema],
      default: [],
    },
    ipHash: {
      type: String,
      default: '',
    },
    consentedAt: {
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
        delete ret._id;
        delete ret.ipHash;
        return ret;
      },
    },
  }
);

export const FaceConsent = mongoose.model('FaceConsent', faceConsentSchema);
export default FaceConsent;
