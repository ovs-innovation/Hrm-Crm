import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const whatsappSessionSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, maxlength: 32 },
    contactName: { type: String, default: '', maxlength: 160 },
    currentStep: { type: Number, default: 0 },
    stepKey: { type: String, default: '' },
    phase: { type: String, enum: ['idle', 'menu', 'collecting', 'done'], default: 'idle' },
    completed: { type: Boolean, default: false },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsappLead', default: null },
  },
  { timestamps: true }
);

whatsappSessionSchema.index({ tenantId: 1, phone: 1 }, { unique: true });
tenantScoped(whatsappSessionSchema);

export default mongoose.model('WhatsappSession', whatsappSessionSchema);
