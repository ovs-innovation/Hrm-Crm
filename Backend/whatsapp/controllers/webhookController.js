import crypto from 'crypto';
import mongoose from 'mongoose';
import { contextStorage } from '../../middlewares/contextMiddleware.js';
import { processInboundMessage } from '../services/automationService.js';
import { readInboundText } from '../services/inboundText.js';

async function resolveTenantId() {
  const raw = process.env.WHATSAPP_TENANT_ID || '';
  if (raw && mongoose.isValidObjectId(raw)) return raw;
  const { default: Tenant } = await import('../../models/Tenant.js');
  const tenant = await Tenant.findOne({ isActive: true }).sort({ createdAt: 1 }).setOptions({ skipTenantScope: true }).select('_id');
  return tenant?._id || null;
}

async function runInWhatsappTenant(fn) {
  const tenantId = await resolveTenantId();
  if (!tenantId) {
    console.warn('[WhatsAppAutomation] No tenant found; inbound message saved without a company');
    return fn();
  }
  return contextStorage.run({ tenantId, user: 'whatsapp-webhook', skipTenantScope: false }, fn);
}

function verifySignature(req) {
  const appSecret = process.env.WHATSAPP_APP_SECRET || '';
  if (!appSecret) {
    if (process.env.NODE_ENV === 'production') return false;
    return true;
  }
  const signature = req.get('x-hub-signature-256') || '';
  const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(raw).digest('hex')}`;
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function verifyWebhook(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expected = process.env.WHATSAPP_VERIFY_TOKEN || '';
  if (mode === 'subscribe' && token && expected && token === expected) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
}

export async function inboundWebhook(req, res) {
  try {
    if (!verifySignature(req)) return res.sendStatus(403);
    res.sendStatus(200);
    const entries = req.body?.entry || [];
    for (const entry of entries) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        const contacts = value.contacts || [];
        for (const msg of value.messages || []) {
          const { text, selectionId } = readInboundText(msg);
          if (!text) continue;
          const contact = contacts.find((c) => c.wa_id === msg.from);
          const referral = msg.referral?.source_type || msg.referral?.headline || '';
          await runInWhatsappTenant(() => processInboundMessage({
            phone: msg.from,
            name: contact?.profile?.name || '',
            text,
            selectionId,
            externalMessageId: msg.id || '',
            referralSource: referral,
          }));
        }
      }
    }
  } catch (error) {
    console.error('[WhatsAppAutomation] webhook', error.message);
    if (!res.headersSent) res.sendStatus(500);
  }
}
