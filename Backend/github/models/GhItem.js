import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const ghItemSchema = new mongoose.Schema(
  {
    sourceKey: { type: String, required: true },
    kind: { type: String, enum: ['change', 'problem'], required: true },
    state: { type: String, enum: ['open', 'merged', 'closed'], default: 'open' },
    title: { type: String, default: '' },
    personName: { type: String, default: '' },
    personLogin: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    assigneeLogin: { type: String, default: '' },
    assigneeName: { type: String, default: '' },
    repoFullName: { type: String, default: '' },
    projectName: { type: String, default: '' },
    number: { type: Number, default: 0 },
    openedAt: { type: Date, default: null },
    updatedAtGh: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

ghItemSchema.index({ tenantId: 1, sourceKey: 1 }, { unique: true });
ghItemSchema.index({ tenantId: 1, kind: 1, state: 1, updatedAtGh: -1 });
ghItemSchema.index({ tenantId: 1, repoFullName: 1, state: 1 });
tenantScoped(ghItemSchema);

export default mongoose.model('GhItem', ghItemSchema);
