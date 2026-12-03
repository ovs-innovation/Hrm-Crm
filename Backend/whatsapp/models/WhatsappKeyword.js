import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const whatsappKeywordSchema = new mongoose.Schema(
  {
    keyword: { type: String, required: true, trim: true, maxlength: 80 },
    replyMessage: { type: String, required: true, maxlength: 2000 },
    priority: { type: Number, default: 0 },
    enabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

whatsappKeywordSchema.index({ tenantId: 1, keyword: 1 });
tenantScoped(whatsappKeywordSchema);

export default mongoose.model('WhatsappKeyword', whatsappKeywordSchema);
