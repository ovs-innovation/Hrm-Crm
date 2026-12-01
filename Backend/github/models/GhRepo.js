import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const ghRepoSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true },
    name: { type: String, required: true },
    owner: { type: String, default: '' },
    description: { type: String, default: '' },
    private: { type: Boolean, default: false },
    defaultArea: { type: String, default: '' },
    critical: { type: Boolean, default: false },
    languages: { type: mongoose.Schema.Types.Mixed, default: {} },
    languagesAt: { type: Date, default: null },
    pushedAt: { type: Date, default: null },
    openChanges: { type: Number, default: 0 },
    openProblems: { type: Number, default: 0 },
    branchCount: { type: Number, default: 0 },
    latestRelease: { type: String, default: '' },
    deployStatus: { type: String, default: 'No deployment yet' },
    disconnected: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ghRepoSchema.index({ tenantId: 1, fullName: 1 }, { unique: true });
ghRepoSchema.index({ tenantId: 1, pushedAt: -1 });
tenantScoped(ghRepoSchema);

export default mongoose.model('GhRepo', ghRepoSchema);
