import mongoose from 'mongoose';

const complaintSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      default: null,
      index: true,
    },
    photoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Photo',
      default: null,
    },
    reporterName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    reporterContact: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    type: {
      type: String,
      enum: ['photo_takedown', 'privacy', 'abuse', 'copyright', 'other'],
      default: 'photo_takedown',
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['open', 'reviewing', 'resolved', 'dismissed'],
      default: 'open',
      index: true,
    },
    resolutionNote: {
      type: String,
      trim: true,
      default: '',
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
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

export const Complaint = mongoose.model('Complaint', complaintSchema);
export default Complaint;
