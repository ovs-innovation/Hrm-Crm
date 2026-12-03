import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const whatsappLeadSchema = new mongoose.Schema(
  {
    name: { type: String, default: '', trim: true, maxlength: 160 },
    phone: { type: String, required: true, trim: true, maxlength: 32 },
    business: { type: String, default: '', trim: true, maxlength: 200 },
    requirement: { type: String, default: '', trim: true, maxlength: 2000 },
    budget: { type: String, default: '', trim: true, maxlength: 200 },
    timeline: { type: String, default: '', trim: true, maxlength: 200 },
    city: { type: String, default: '', trim: true, maxlength: 120 },
    source: { type: String, default: 'WhatsApp' },
    status: { type: String, enum: ['New', 'Qualified'], default: 'New' },
    assignedTo: { type: String, default: '', trim: true, maxlength: 160 },
    referralSource: { type: String, default: '', maxlength: 80 },
  },
  { timestamps: true }
);

whatsappLeadSchema.index({ tenantId: 1, phone: 1 }, { unique: true });
whatsappLeadSchema.index({ tenantId: 1, createdAt: -1 });
tenantScoped(whatsappLeadSchema);

export default mongoose.model('WhatsappLead', whatsappLeadSchema);
