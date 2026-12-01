import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const ghSettingsSchema = new mongoose.Schema(
  {
    singleton: { type: String, default: 'default' },
    authMode: { type: String, enum: ['pat', 'app'], default: 'pat' },
    tokenEnc: { type: String, default: '', select: false },
    tokenLast4: { type: String, default: '' },
    appId: { type: String, default: '' },
    installationId: { type: String, default: '' },
    privateKeyEnc: { type: String, default: '', select: false },
    webhookSecretEnc: { type: String, default: '', select: false },
    webhookSecretLast4: { type: String, default: '' },
    organizations: { type: [String], default: [] },
    repositories: { type: [String], default: [] },
    syncIntervalMinutes: { type: Number, default: 5, min: 5, max: 120 },
    largeChangeLines: { type: Number, default: 500 },
    productionNames: { type: [String], default: ['main', 'master', 'production'] },
    notifications: {
      idleDay: { type: Boolean, default: true },
      criticalRepo: { type: Boolean, default: true },
      productionUpdated: { type: Boolean, default: true },
      deployFailed: { type: Boolean, default: true },
      largeChange: { type: Boolean, default: true },
      disconnected: { type: Boolean, default: true },
    },
    memberCount: { type: Number, default: 0 },
    teamNames: { type: [String], default: [] },
    accountLinks: {
      type: [{ email: String, login: String, name: String }],
      default: [],
    },
    repoCursors: { type: mongoose.Schema.Types.Mixed, default: {} },
    initialSyncDone: { type: Boolean, default: false },
    lastSyncAt: { type: Date, default: null },
    lastSyncStatus: { type: String, default: 'never' },
    lastSyncError: { type: String, default: '' },
    connected: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ghSettingsSchema.index({ tenantId: 1, singleton: 1 }, { unique: true });
tenantScoped(ghSettingsSchema);

export default mongoose.model('GhSettings', ghSettingsSchema);
