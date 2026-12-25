import mongoose from 'mongoose';

const albumSchema = new mongoose.Schema(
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
    albumName: {
      type: String,
      required: [true, 'Album name is required'],
      trim: true,
      minlength: [2, 'Album name must be at least 2 characters'],
      maxlength: [120, 'Album name cannot exceed 120 characters'],
    },
    photoIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Photo',
      },
    ],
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

albumSchema.index({ eventId: 1, createdAt: -1 });

export const Album = mongoose.model('Album', albumSchema);
export default Album;
