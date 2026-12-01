import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const schema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['daily', 'weekly', 'monthly'], required: true },
    dayKey: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

schema.index({ tenantId: 1, kind: 1, dayKey: 1 }, { unique: true });
tenantScoped(schema);

export default mongoose.model('GhBriefing', schema);
