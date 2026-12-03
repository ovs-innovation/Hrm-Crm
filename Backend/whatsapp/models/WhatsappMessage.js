import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const whatsappMessageSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, index: true, maxlength: 32 },
    direction: { type: String, enum: ['inbound', 'outbound'], required: true },
    body: { type: String, default: '', maxlength: 4000 },
    status: { type: String, enum: ['received', 'replied', 'pending', 'sent', 'failed', 'skipped'], default: 'received' },
    externalMessageId: { type: String, default: '' },
    matchedKeyword: { type: String, default: '' },
    stepKey: { type: String, default: '' },
  },
  { timestamps: true }
);

whatsappMessageSchema.index({ tenantId: 1, phone: 1, createdAt: -1 });
whatsappMessageSchema.index({ tenantId: 1, externalMessageId: 1 }, { sparse: true });
tenantScoped(whatsappMessageSchema);

export default mongoose.model('WhatsappMessage', whatsappMessageSchema);
