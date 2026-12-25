import mongoose from 'mongoose';

const clientSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Client name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    contact: {
      type: String,
      required: [true, 'Contact (email or phone) is required'],
      trim: true,
      maxlength: [120, 'Contact cannot exceed 120 characters'],
    },
    submittedAt: {
      type: Date,
      default: Date.now,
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

clientSchema.index({ eventId: 1, contact: 1 });

export const Client = mongoose.model('Client', clientSchema);
export default Client;
