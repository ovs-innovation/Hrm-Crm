import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const stepSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, maxlength: 40 },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    prompt: { type: String, required: true, maxlength: 2000 },
    field: { type: String, default: '', maxlength: 40 },
  },
  { _id: false }
);

const whatsappFlowSchema = new mongoose.Schema(
  {
    singleton: { type: String, default: 'default' },
    name: { type: String, default: 'Lead qualification', trim: true, maxlength: 120 },
    enabled: { type: Boolean, default: true },
    steps: { type: [stepSchema], default: [] },
  },
  { timestamps: true }
);

whatsappFlowSchema.index({ tenantId: 1, singleton: 1 }, { unique: true });
tenantScoped(whatsappFlowSchema);

export default mongoose.model('WhatsappFlow', whatsappFlowSchema);
