import crypto from 'crypto';
import GhSettings from '../models/GhSettings.js';
import { decryptSecret } from '../utils/crypto.js';

const LEVEL = {
  founder: 'executive',
  owner: 'executive',
  admin: 'executive',
  hr: 'people',
  manager: 'delivery',
  'project manager': 'delivery',
  developer: 'self',
};

export function engineeringLevel(user) {
  const role = String(user?.role || '').toLowerCase().trim();
  return LEVEL[role] || null;
}

export const requireEngineering = (req, res, next) => {
  const level = engineeringLevel(req.user);
  if (!level) return res.status(403).json({ message: 'You do not have access to engineering activity.' });
  req.engineeringLevel = level;
  next();
};

export const requireEngineeringAdmin = (req, res, next) => {
  if (req.engineeringLevel !== 'executive') {
    return res.status(403).json({ message: 'Only the owner or an admin can change GitHub settings.' });
  }
  next();
};

export async function scopeFor(req) {
  if (req.engineeringLevel !== 'self') return null;
  const settings = await GhSettings.findOne({ singleton: 'default' }).select('accountLinks').lean();
  const email = String(req.user?.email || '').toLowerCase();
  const link = (settings?.accountLinks || []).find((row) => String(row.email || '').toLowerCase() === email);
  const login = link?.login || '';
  if (!login) return { login: '__none__' };
  return { login };
}

export function verifyWebhookSignature(rawBody, signature, secret) {
  if (!secret) return false;
  if (!signature || !rawBody) return false;
  const hmac = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expected = Buffer.from(`sha256=${hmac}`);
  const got = Buffer.from(String(signature));
  if (expected.length !== got.length) return false;
  return crypto.timingSafeEqual(expected, got);
}

export async function webhookSecretFor(tenantId) {
  const settings = await GhSettings.findOne({ tenantId, singleton: 'default' }).select('+webhookSecretEnc');
  return decryptSecret(settings?.webhookSecretEnc || '');
}
