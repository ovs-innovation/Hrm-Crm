import crypto from 'crypto';

const ALGO = 'aes-256-gcm';
const SALT = 'vastora-github-v1';

const getKey = () => {
  const secret = process.env.GITHUB_CREDENTIALS_KEY || process.env.JWT_SECRET || 'github-dev-key';
  return crypto.scryptSync(String(secret), SALT, 32);
};

export const encryptSecret = (plain) => {
  if (plain == null || plain === '') return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, getKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
};

export const decryptSecret = (payload) => {
  if (!payload || typeof payload !== 'string' || !payload.startsWith('v1:')) return '';
  const [, ivB64, tagB64, dataB64] = payload.split(':');
  const decipher = crypto.createDecipheriv(ALGO, getKey(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]).toString('utf8');
};

export const last4 = (value) => {
  const s = String(value || '');
  return s.length <= 4 ? s : s.slice(-4);
};
