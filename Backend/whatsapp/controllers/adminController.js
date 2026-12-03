import WhatsappSettings from '../models/WhatsappSettings.js';
import WhatsappKeyword from '../models/WhatsappKeyword.js';
import WhatsappFlow from '../models/WhatsappFlow.js';
import WhatsappLead from '../models/WhatsappLead.js';
import WhatsappMessage from '../models/WhatsappMessage.js';
import WhatsappSession from '../models/WhatsappSession.js';
import Message from '../../models/Message.js';
import { dashboardStats, ensureDefaults } from '../services/automationService.js';
import { normalizePhone } from '../services/defaults.js';
import { sendCloudText } from '../services/cloudClient.js';

const LEAD_FIELDS = ['business', 'requirement', 'budget', 'timeline', 'city'];

export async function getSettings(_req, res) {
  try {
    const { settings } = await ensureDefaults();
    res.json(settings);
  } catch (error) {
    console.error('[WhatsAppAutomation] settings', error.message);
    res.status(500).json({ message: 'Could not load settings' });
  }
}

export async function updateSettings(req, res) {
  try {
    const { settings } = await ensureDefaults();
    const body = req.body || {};
    if (typeof body.enabled === 'boolean') settings.enabled = body.enabled;
    if (typeof body.companyName === 'string') settings.companyName = body.companyName.trim().slice(0, 120);
    if (typeof body.welcomeMessage === 'string') settings.welcomeMessage = body.welcomeMessage.slice(0, 2000);
    if (typeof body.fallbackMessage === 'string') settings.fallbackMessage = body.fallbackMessage.slice(0, 2000);
    if (typeof body.outsideHoursMessage === 'string') settings.outsideHoursMessage = body.outsideHoursMessage.slice(0, 2000);
    if (body.businessHours && typeof body.businessHours === 'object') {
      settings.businessHours = {
        enabled: Boolean(body.businessHours.enabled),
        timezone: String(body.businessHours.timezone || 'Asia/Kolkata').slice(0, 64),
        start: String(body.businessHours.start || '10:00').slice(0, 5),
        end: String(body.businessHours.end || '19:00').slice(0, 5),
        days: Array.isArray(body.businessHours.days) ? body.businessHours.days.map(Number).filter((d) => d >= 0 && d <= 6) : [1, 2, 3, 4, 5, 6],
      };
    }
    if (body.typingDelaySec != null) {
      const n = Number(body.typingDelaySec);
      if (!Number.isFinite(n) || n < 1 || n > 10) {
        return res.status(400).json({ message: 'Typing delay must be between 1 and 10 seconds' });
      }
      settings.typingDelaySec = n;
    }
    if (typeof body.autoQualify === 'boolean') settings.autoQualify = body.autoQualify;
    await settings.save();
    res.json(settings);
  } catch (error) {
    console.error('[WhatsAppAutomation] settings update', error.message);
    res.status(500).json({ message: 'Could not save settings' });
  }
}

export async function listKeywords(_req, res) {
  const rows = await WhatsappKeyword.find().sort({ priority: -1, keyword: 1 });
  res.json(rows);
}

export async function createKeyword(req, res) {
  const keyword = String(req.body?.keyword || '').trim().toLowerCase();
  const replyMessage = String(req.body?.replyMessage || '').trim();
  if (!keyword || keyword.length > 80) return res.status(400).json({ message: 'Keyword is required' });
  if (!replyMessage) return res.status(400).json({ message: 'Reply message is required' });
  const row = await WhatsappKeyword.create({
    keyword,
    replyMessage: replyMessage.slice(0, 2000),
    priority: Number(req.body?.priority) || 0,
    enabled: req.body?.enabled !== false,
  });
  res.status(201).json(row);
}

export async function updateKeyword(req, res) {
  const row = await WhatsappKeyword.findById(req.params.id);
  if (!row) return res.status(404).json({ message: 'Keyword not found' });
  if (req.body?.keyword != null) row.keyword = String(req.body.keyword).trim().toLowerCase().slice(0, 80);
  if (req.body?.replyMessage != null) row.replyMessage = String(req.body.replyMessage).slice(0, 2000);
  if (req.body?.priority != null) row.priority = Number(req.body.priority) || 0;
  if (typeof req.body?.enabled === 'boolean') row.enabled = req.body.enabled;
  if (!row.keyword || !row.replyMessage) return res.status(400).json({ message: 'Keyword and reply are required' });
  await row.save();
  res.json(row);
}

export async function deleteKeyword(req, res) {
  const row = await WhatsappKeyword.findByIdAndDelete(req.params.id);
  if (!row) return res.status(404).json({ message: 'Keyword not found' });
  res.json({ ok: true });
}

export async function getFlow(_req, res) {
  await ensureDefaults();
  const flow = await WhatsappFlow.findOne({ singleton: 'default' });
  res.json(flow);
}

export async function updateFlow(req, res) {
  await ensureDefaults();
  const flow = await WhatsappFlow.findOne({ singleton: 'default' });
  const steps = Array.isArray(req.body?.steps) ? req.body.steps : null;
  if (!steps || !steps.length || steps.length > 12) {
    return res.status(400).json({ message: 'Provide between 1 and 12 steps' });
  }
  const cleaned = [];
  for (const step of steps) {
    const key = String(step.key || '').trim().slice(0, 40);
    const label = String(step.label || '').trim().slice(0, 80);
    const prompt = String(step.prompt || '').trim().slice(0, 2000);
    const field = String(step.field || '').trim();
    if (!key || !label || !prompt) return res.status(400).json({ message: 'Each step needs a key, label, and prompt' });
    if (field && !LEAD_FIELDS.includes(field)) return res.status(400).json({ message: `Unknown field ${field}` });
    cleaned.push({ key, label, prompt, field });
  }
  flow.name = String(req.body?.name || flow.name).slice(0, 120);
  if (typeof req.body?.enabled === 'boolean') flow.enabled = req.body.enabled;
  flow.steps = cleaned;
  await flow.save();
  res.json(flow);
}

export async function listLeads(req, res) {
  const filter = {};
  const phone = String(req.query.phone || '').replace(/\D/g, '');
  if (phone) filter.phone = new RegExp(phone);
  const requirement = String(req.query.requirement || '').trim();
  if (requirement) filter.requirement = new RegExp(requirement.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (req.query.from || req.query.to) {
    filter.createdAt = {};
    if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
    if (req.query.to) {
      const end = new Date(req.query.to);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }
  const rows = await WhatsappLead.find(filter).sort({ createdAt: -1 }).limit(500);
  res.json(rows);
}

export async function assignLead(req, res) {
  const lead = await WhatsappLead.findById(req.params.id);
  if (!lead) return res.status(404).json({ message: 'Lead not found' });
  lead.assignedTo = String(req.body?.assignedTo || '').trim().slice(0, 160);
  await lead.save();
  res.json(lead);
}

export async function deleteLead(req, res) {
  const lead = await WhatsappLead.findByIdAndDelete(req.params.id);
  if (!lead) return res.status(404).json({ message: 'Lead not found' });
  res.json({ ok: true });
}

export async function exportLeadsCsv(req, res) {
  const rows = await WhatsappLead.find().sort({ createdAt: -1 }).limit(5000);
  const header = ['Name', 'Phone', 'Business', 'Requirement', 'Budget', 'Timeline', 'City', 'Source', 'Status', 'Assigned To', 'Created'];
  const lines = [header.join(',')];
  for (const row of rows) {
    const cells = [row.name, row.phone, row.business, row.requirement, row.budget, row.timeline, row.city, row.source, row.status, row.assignedTo, row.createdAt?.toISOString() || ''];
    lines.push(cells.map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`).join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="whatsapp-leads.csv"');
  res.send(lines.join('\n'));
}

export async function listMessages(req, res) {
  const phone = normalizePhone(req.query.phone || '');
  const tenantId = req.user?.tenantId;
  const visible = tenantId
    ? { $or: [{ tenantId }, { tenantId: null }, { tenantId: { $exists: false } }] }
    : {};
  const automationFilter = { ...visible };
  if (phone) automationFilter.phone = phone;
  const legacyFilter = { ...visible, channel: 'whatsapp' };
  if (phone) legacyFilter.whatsappPhone = phone.replace(/^\+/, '');

  const [automation, legacy] = await Promise.all([
    WhatsappMessage.find(automationFilter).setOptions({ skipTenantScope: true }).sort({ createdAt: -1 }).limit(400),
    Message.find(legacyFilter).setOptions({ skipTenantScope: true }).sort({ createdAt: -1 }).limit(400),
  ]);

  const rows = [
    ...automation.map((row) => row.toObject()),
    ...legacy.map((row) => ({
      _id: row._id,
      phone: normalizePhone(row.whatsappPhone),
      direction: row.direction || 'inbound',
      body: row.text || '',
      status: row.status || 'delivered',
      createdAt: row.createdAt,
    })),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  res.json(rows.slice(0, 400));
}

export async function sendReply(req, res) {
  try {
    const phone = normalizePhone(req.body?.phone);
    const body = String(req.body?.text || '').trim();
    if (!phone || phone.length < 8) return res.status(400).json({ message: 'Enter a WhatsApp number with country code' });
    if (!body) return res.status(400).json({ message: 'Message is required' });

    const result = await sendCloudText({ to: phone, body });
    const saved = await WhatsappMessage.create({
      phone,
      direction: 'outbound',
      body,
      status: result.sent ? 'sent' : 'failed',
      stepKey: 'agent',
      externalMessageId: result.id || '',
    });
    if (!result.sent) {
      return res.status(502).json({ message: result.reason || 'WhatsApp did not accept the message', data: saved });
    }
    res.status(201).json(saved);
  } catch (error) {
    console.error('[WhatsAppAutomation] send', error.message);
    res.status(500).json({ message: 'Could not send the WhatsApp message' });
  }
}

export async function deleteConversation(req, res) {
  const phone = normalizePhone(req.params.phone);
  if (!phone) return res.status(400).json({ message: 'Phone is required' });
  await WhatsappMessage.deleteMany({ phone });
  await WhatsappSession.deleteOne({ phone });
  res.json({ ok: true });
}

export async function getDashboard(_req, res) {
  try {
    res.json(await dashboardStats());
  } catch (error) {
    console.error('[WhatsAppAutomation] dashboard', error.message);
    res.status(500).json({ message: 'Could not load dashboard' });
  }
}
