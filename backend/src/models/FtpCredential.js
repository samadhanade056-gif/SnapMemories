import crypto from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

export function generateFtpUsername() {
  return `sm_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateFtpPassword() {
  return crypto.randomBytes(12).toString('base64url');
}

const ftpCredentialSchema = new mongoose.Schema(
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
      required: [true, 'Camera label is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    remoteFolder: {
      type: String,
      default: '/upload',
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
    lastLoginAt: {
      type: Date,
      default: null,
    },
    lastFileReceivedAt: {
      type: Date,
      default: null,
    },
    lastFileName: {
      type: String,
      default: '',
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
        delete ret.passwordHash;
        return ret;
      },
    },
  }
);

ftpCredentialSchema.methods.verifyPassword = function verifyPassword(plainPassword) {
  return bcrypt.compare(String(plainPassword || ''), this.passwordHash);
};

export async function hashFtpPassword(plainPassword) {
  const salt = await bcrypt.genSalt(SALT_ROUNDS);
  return bcrypt.hash(String(plainPassword), salt);
}

export const FtpCredential = mongoose.model('FtpCredential', ftpCredentialSchema);
export default FtpCredential;
