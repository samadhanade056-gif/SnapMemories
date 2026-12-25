import mongoose from 'mongoose';

const ftpSessionLogSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      default: null,
      index: true,
    },
    credentialId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FtpCredential',
      default: null,
    },
    username: {
      type: String,
      trim: true,
      default: '',
    },
    ip: {
      type: String,
      default: '',
    },
    action: {
      type: String,
      enum: ['login_ok', 'login_failed', 'file_ingested', 'file_rejected', 'disconnect', 'throttled'],
      required: true,
    },
    detail: {
      type: String,
      default: '',
    },
    createdAt: {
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
        return ret;
      },
    },
  }
);

export const FtpSessionLog = mongoose.model('FtpSessionLog', ftpSessionLogSchema);
export default FtpSessionLog;
