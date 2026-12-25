import mongoose from 'mongoose';

const authLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: '',
      index: true,
    },
    role: {
      type: String,
      enum: ['photographer', 'admin', 'unknown'],
      default: 'unknown',
    },
    action: {
      type: String,
      enum: ['register', 'login', 'logout', 'login_failed'],
      required: true,
      index: true,
    },
    ip: {
      type: String,
      default: '',
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 300,
    },
    reason: {
      type: String,
      default: '',
      maxlength: 200,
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

authLogSchema.index({ userId: 1, createdAt: -1 });
authLogSchema.index({ action: 1, createdAt: -1 });

export const AuthLog = mongoose.model('AuthLog', authLogSchema);
export default AuthLog;
