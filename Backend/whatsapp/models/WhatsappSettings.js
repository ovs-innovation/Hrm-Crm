import mongoose from 'mongoose';
import { tenantScoped } from '../../plugins/tenantScope.plugin.js';

const whatsappSettingsSchema = new mongoose.Schema(
  {
    singleton: { type: String, default: 'default' },
    enabled: { type: Boolean, default: false },
    companyName: { type: String, default: 'Vastora Tech', trim: true, maxlength: 120 },
    welcomeMessage: { type: String, default: '', maxlength: 2000 },
    fallbackMessage: { type: String, default: '', maxlength: 2000 },
    outsideHoursMessage: { type: String, default: '', maxlength: 2000 },
    businessHours: {
      enabled: { type: Boolean, default: false },
      timezone: { type: String, default: 'Asia/Kolkata' },
      start: { type: String, default: '10:00' },
      end: { type: String, default: '19:00' },
      days: { type: [Number], default: [1, 2, 3, 4, 5, 6] },
    },
    typingDelaySec: { type: Number, default: 2, min: 1, max: 10 },
    autoQualify: { type: Boolean, default: false },
  },
  { timestamps: true }
);

whatsappSettingsSchema.index({ tenantId: 1, singleton: 1 }, { unique: true });
tenantScoped(whatsappSettingsSchema);

export default mongoose.model('WhatsappSettings', whatsappSettingsSchema);
