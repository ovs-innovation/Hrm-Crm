import WhatsappSettings from '../models/WhatsappSettings.js';
import WhatsappKeyword from '../models/WhatsappKeyword.js';
import WhatsappFlow from '../models/WhatsappFlow.js';
import WhatsappLead from '../models/WhatsappLead.js';
import WhatsappMessage from '../models/WhatsappMessage.js';
import WhatsappSession from '../models/WhatsappSession.js';
import { DEFAULT_FALLBACK, DEFAULT_KEYWORDS, DEFAULT_STEPS, SERVICE_OPTIONS, isWithinBusinessHours, matchKeyword, matchService, normalizePhone } from './defaults.js';
import { sendCloudServiceList, sendCloudText } from './cloudClient.js';
import { suggestReply } from './replyProvider.js';

const LEAD_FIELDS = ['business', 'requirement', 'budget', 'timeline', 'city'];

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function ensureDefaults() {
  let settings = await WhatsappSettings.findOne({ singleton: 'default' });
  if (!settings) {
    settings = await WhatsappSettings.create({
      singleton: 'default',
      welcomeMessage: 'Hi 👋 Thanks for contacting Vastora Tech.',
      fallbackMessage: DEFAULT_FALLBACK,
      outsideHoursMessage: 'Thanks for messaging Vastora Tech. We are currently outside business hours and will reply when we are back.',
    });
  }
  const keywordCount = await WhatsappKeyword.countDocuments();
  if (keywordCount === 0) {
    await WhatsappKeyword.insertMany(DEFAULT_KEYWORDS);
  }
  let flow = await WhatsappFlow.findOne({ singleton: 'default' });
  if (!flow) {
    flow = await WhatsappFlow.create({ singleton: 'default', steps: DEFAULT_STEPS });
  }
  return { settings, flow };
}

function leadIsComplete(lead) {
  return LEAD_FIELDS.every((field) => String(lead[field] || '').trim());
}

export async function processInboundMessage({ phone, name, text, externalMessageId, referralSource, selectionId }) {
  const normalized = normalizePhone(phone);
  const body = String(text || '').trim();
  if (!normalized || !body) return { skipped: true, reason: 'empty' };

  if (externalMessageId) {
    const duplicate = await WhatsappMessage.findOne({ externalMessageId, direction: 'inbound' });
    if (duplicate) return { skipped: true, reason: 'duplicate' };
  }

  const { settings, flow } = await ensureDefaults();
  const steps = flow?.enabled && Array.isArray(flow.steps) && flow.steps.length ? flow.steps : DEFAULT_STEPS;

  let session = await WhatsappSession.findOne({ phone: normalized });
  if (!session) {
    session = await WhatsappSession.create({
      phone: normalized,
      contactName: name || '',
      currentStep: 0,
      stepKey: steps[0]?.key || '',
      phase: 'idle',
    });
  } else if (name && !session.contactName) {
    session.contactName = name;
  }

  let lead = session.leadId ? await WhatsappLead.findById(session.leadId) : null;
  if (!lead) lead = await WhatsappLead.findOne({ phone: normalized });
  if (!lead) {
    lead = await WhatsappLead.create({
      phone: normalized,
      name: name || normalized,
      source: 'WhatsApp',
      status: 'New',
      referralSource: referralSource || '',
    });
  } else if (name && (!lead.name || lead.name === lead.phone)) {
    lead.name = name;
  }
  if (referralSource && !lead.referralSource) lead.referralSource = referralSource;
  session.leadId = lead._id;

  const inbound = await WhatsappMessage.create({
    phone: normalized,
    direction: 'inbound',
    body,
    status: 'received',
    externalMessageId: externalMessageId || '',
    stepKey: steps[session.currentStep]?.key || '',
  });

  if (!settings.enabled) {
    inbound.status = 'skipped';
    await inbound.save();
    await session.save();
    await lead.save();
    return { skipped: true, reason: 'disabled' };
  }

  if (!isWithinBusinessHours(settings.businessHours)) {
    const reply = settings.outsideHoursMessage || 'We are currently outside business hours.';
    await deliverReply({ phone: normalized, body: reply, settings, inbound, stepKey: 'outside_hours' });
    await session.save();
    await lead.save();
    return { replied: true, reason: 'outside_hours', stepKey: 'outside_hours' };
  }

  const keywords = await WhatsappKeyword.find({ enabled: true }).sort({ priority: -1 });
  const service = matchService(body, selectionId);
  const questionSteps = steps.filter((step) => step.field);
  const decision = decideReply({ session, lead, body, service, selectionId, keywords, settings, questionSteps });

  session.phase = decision.phase;
  session.currentStep = decision.currentStep;
  session.stepKey = decision.stepKey;
  session.completed = decision.phase === 'done';
  if (decision.requirement) lead.requirement = decision.requirement;
  if (decision.answerField && LEAD_FIELDS.includes(decision.answerField)) {
    lead[decision.answerField] = String(body || '').trim().slice(0, decision.answerField === 'requirement' ? 2000 : 200);
  }

  let reply = decision.reply;
  const matched = decision.matched || '';
  const stepKey = decision.stepKey;

  const enhanced = await suggestReply({ text: body, draft: reply });
  if (enhanced && typeof enhanced === 'string') reply = enhanced;

  if (settings.autoQualify && leadIsComplete(lead)) lead.status = 'Qualified';

  await lead.save();
  await session.save();
  await deliverReply({
    phone: normalized,
    body: reply,
    settings,
    inbound,
    stepKey,
    matchedKeyword: matched,
    interactive: decision.interactive || '',
  });
  return { replied: true, stepKey, matched, phase: session.phase, leadId: String(lead._id) };
}

export function decideReply({ session, lead, body, service, selectionId, keywords, settings, questionSteps }) {
  const menu = settings.fallbackMessage || settings.welcomeMessage || DEFAULT_FALLBACK;
  const phase = session.phase || 'idle';

  if (phase === 'collecting') {
    const index = Math.min(session.currentStep || 0, questionSteps.length);
    const current = questionSteps[index];
    if (!current) {
      return {
        reply: 'Thank you. Our team will assist you shortly.',
        phase: 'done',
        currentStep: questionSteps.length,
        stepKey: 'finish',
      };
    }
    const next = questionSteps[index + 1];
    if (!next) {
      return {
        reply: 'Thank you. Our team will assist you shortly.',
        phase: 'done',
        currentStep: questionSteps.length,
        stepKey: 'finish',
        answerField: current.field,
      };
    }
    return {
      reply: next.prompt,
      phase: 'collecting',
      currentStep: index + 1,
      stepKey: next.key,
      answerField: current.field,
    };
  }

  if (phase === 'done') {
    return {
      reply: 'Thanks, we already have your details. Our team will assist you shortly.',
      phase: 'done',
      currentStep: session.currentStep || questionSteps.length,
      stepKey: 'finish',
    };
  }

  if (service && (phase === 'menu' || selectionId)) {
    const first = questionSteps[0];
    return {
      reply: first?.prompt || 'What is your business name?',
      phase: 'collecting',
      currentStep: 0,
      stepKey: first?.key || 'business',
      requirement: service.requirement,
    };
  }

  if (phase === 'menu') {
    return {
      reply: menu,
      phase: 'menu',
      currentStep: 0,
      stepKey: 'menu',
      interactive: 'menu',
    };
  }

  const hit = matchKeyword(body, keywords);
  if (hit) {
    const known = matchService(hit.keyword);
    return {
      reply: hit.replyMessage,
      phase: 'collecting',
      currentStep: 0,
      stepKey: 'keyword',
      matched: hit.keyword,
      requirement: lead?.requirement || known?.requirement || '',
    };
  }

  return {
    reply: menu,
    phase: 'menu',
    currentStep: 0,
    stepKey: 'menu',
    interactive: 'menu',
  };
}

async function deliverReply({ phone, body, settings, inbound, stepKey, matchedKeyword, interactive }) {
  const wait = process.env.WHATSAPP_SKIP_DELAY === '1'
    ? 0
    : Math.min(10, Math.max(1, Number(settings.typingDelaySec) || 1)) * 1000;
  if (wait) await delay(wait);
  let status = 'sent';
  try {
    const result = interactive === 'menu'
      ? await sendCloudServiceList({ to: phone, body, options: SERVICE_OPTIONS })
      : await sendCloudText({ to: phone, body });
    if (!result.sent && result.reason !== 'not_configured') status = 'failed';
  } catch (error) {
    status = 'failed';
    console.error('[WhatsAppAutomation] deliver', error.message);
  }
  await WhatsappMessage.create({
    phone,
    direction: 'outbound',
    body,
    status,
    stepKey: stepKey || '',
    matchedKeyword: matchedKeyword || '',
  });
  inbound.status = 'replied';
  inbound.matchedKeyword = matchedKeyword || '';
  await inbound.save();
}

export async function dashboardStats() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const [todayLeads, qualifiedLeads, totalLeads, pendingReplies, totalConversations] = await Promise.all([
    WhatsappLead.countDocuments({ createdAt: { $gte: start } }),
    WhatsappLead.countDocuments({ status: 'Qualified' }),
    WhatsappLead.countDocuments(),
    WhatsappMessage.countDocuments({ direction: 'inbound', status: { $in: ['received', 'pending'] } }),
    WhatsappSession.countDocuments(),
  ]);
  const conversionRate = totalLeads ? Math.round((qualifiedLeads / totalLeads) * 1000) / 10 : 0;
  return { todayLeads, qualifiedLeads, pendingReplies, totalConversations, conversionRate, totalLeads };
}
