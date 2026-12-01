import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const ghNoticeSchema = new mongoose.Schema(
  {
    dedupeKey: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, default: '' },
    severity: { type: String, default: 'info' },
    link: { type: String, default: '/engineering/notices' },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ghNoticeSchema.index({ tenantId: 1, dedupeKey: 1 }, { unique: true });
ghNoticeSchema.index({ tenantId: 1, createdAt: -1 });
tenantScoped(ghNoticeSchema);

export default mongoose.model('GhNotice', ghNoticeSchema);
