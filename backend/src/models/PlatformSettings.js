import mongoose from 'mongoose';

const platformSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
    },
    siteName: {
      type: String,
      default: 'SnapMemories',
    },
    supportEmail: {
      type: String,
      default: 'support@snapmemories.ai',
    },
    maxUploadSizeMb: {
      type: Number,
      default: 15,
      min: 1,
      max: 100,
    },
    defaultStorageQuotaGb: {
      type: Number,
      default: 50,
      min: 5,
      max: 5000,
    },
    faceMatchThreshold: {
      type: Number,
      default: 0.45,
      min: 0.2,
      max: 0.9,
    },
    allowNewSignups: {
      type: Boolean,
      default: true,
    },
    maintenanceMode: {
      type: Boolean,
      default: false,
    },
    liveModeDefault: {
      type: Boolean,
      default: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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

export const PlatformSettings = mongoose.model('PlatformSettings', platformSettingsSchema);
export default PlatformSettings;
