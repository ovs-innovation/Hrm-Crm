import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const ghSyncLogSchema = new mongoose.Schema(
  {
    kind: { type: String, default: 'sync' },
    status: { type: String, default: 'ok' },
    message: { type: String, default: '' },
    repoFullName: { type: String, default: '' },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    fetched: { type: Number, default: 0 },
  },
  { timestamps: true }
);

ghSyncLogSchema.index({ tenantId: 1, createdAt: -1 });
tenantScoped(ghSyncLogSchema);

export default mongoose.model('GhSyncLog', ghSyncLogSchema);
