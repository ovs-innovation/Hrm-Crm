import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const ghActivitySchema = new mongoose.Schema(
  {
    sourceKey: { type: String, required: true },
    kind: { type: String, required: true, index: true },
    headline: { type: String, required: true },
    detail: { type: String, default: '' },
    personName: { type: String, default: '' },
    personLogin: { type: String, default: '', index: true },
    avatarUrl: { type: String, default: '' },
    repoFullName: { type: String, default: '', index: true },
    projectName: { type: String, default: '' },
    happenedAt: { type: Date, required: true, index: true },
    filesChanged: { type: Number, default: 0 },
    additions: { type: Number, default: 0 },
    deletions: { type: Number, default: 0 },
    large: { type: Boolean, default: false },
    critical: { type: Boolean, default: false },
    environment: { type: String, default: '' },
    itemNumber: { type: Number, default: null },
    internalRef: { type: String, default: '', select: false },
  },
  { timestamps: true }
);

ghActivitySchema.index({ tenantId: 1, sourceKey: 1 }, { unique: true });
ghActivitySchema.index({ tenantId: 1, happenedAt: -1 });
ghActivitySchema.index({ tenantId: 1, personLogin: 1, happenedAt: -1 });
ghActivitySchema.index({ tenantId: 1, repoFullName: 1, happenedAt: -1 });
tenantScoped(ghActivitySchema);

export default mongoose.model('GhActivity', ghActivitySchema);
