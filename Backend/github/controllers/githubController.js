import mongoose from 'mongoose';
import GhSettings from '../models/GhSettings.js';
import GhSyncLog from '../models/GhSyncLog.js';
import GhNotice from '../models/GhNotice.js';
import { encryptSecret, decryptSecret, last4 } from '../utils/crypto.js';
import { logAudit } from '../../utils/auditLogger.js';
import { scopeFor } from '../middleware/access.js';
import { verifyWebhookSignature } from '../middleware/access.js';
import * as dash from '../services/dashboardService.js';
import { buildReport, buildCsv } from '../services/reportService.js';
import {
  syncTenant,
  listRemoteOrgs,
  listRemoteRepos,
  applyWebhook,
} from '../services/syncService.js';
import * as outcomes from '../services/outcomesService.js';
import { resolveToken } from '../services/githubClient.js';
import { withoutTenantScope } from '../../plugins/tenantScope.plugin.js';

const asyncWrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((err) => {
    const status = err.status || 500;
    if (status >= 500) console.error('[github]', err.message);
    res.status(status).json({ message: err.message || 'Something went wrong' });
  });

const publicSettings = (doc) => ({
  authMode: doc.authMode,
  connected: doc.connected,
  tokenLast4: doc.tokenLast4 || '',
  hasToken: Boolean(doc.tokenLast4) || doc.authMode === 'app',
  appId: doc.appId || '',
  installationId: doc.installationId || '',
  hasPrivateKey: Boolean(doc.webhookSecretLast4) || undefined,
  webhookSecretLast4: doc.webhookSecretLast4 || '',
  organizations: doc.organizations || [],
  repositories: doc.repositories || [],
  syncIntervalMinutes: doc.syncIntervalMinutes || 5,
  largeChangeLines: doc.largeChangeLines || 500,
  productionNames: doc.productionNames || [],
  notifications: doc.notifications || {},
  teamNames: doc.teamNames || [],
  memberCount: doc.memberCount || 0,
  accountLinks: doc.accountLinks || [],
  lastSyncAt: doc.lastSyncAt,
  lastSyncStatus: doc.lastSyncStatus,
  lastSyncError: doc.lastSyncError,
  initialSyncDone: doc.initialSyncDone,
});

async function getOrCreateSettings() {
  let doc = await GhSettings.findOne({ singleton: 'default' });
  if (!doc) doc = await GhSettings.create({ singleton: 'default' });
  return doc;
}

export const getSettings = asyncWrap(async (req, res) => {
  if (req.engineeringLevel !== 'executive') {
    return res.json({ level: req.engineeringLevel, connected: Boolean(await GhSettings.exists({ singleton: 'default', connected: true })) });
  }
  const doc = await getOrCreateSettings();
  const fresh = await GhSettings.findById(doc._id).select('+tokenEnc +privateKeyEnc');
  res.json({
    ...publicSettings(fresh),
    hasToken: Boolean(decryptSecret(fresh.tokenEnc)),
    hasPrivateKey: Boolean(decryptSecret(fresh.privateKeyEnc)),
    level: req.engineeringLevel,
  });
});

export const putSettings = asyncWrap(async (req, res) => {
  const doc = await getOrCreateSettings();
  const body = req.body || {};
  if (body.authMode === 'pat' || body.authMode === 'app') doc.authMode = body.authMode;
  if (typeof body.token === 'string' && body.token.trim()) {
    doc.tokenEnc = encryptSecret(body.token.trim());
    doc.tokenLast4 = last4(body.token.trim());
    await logAudit({ req, action: 'github.token.update', module: 'github', entityId: doc._id, entityLabel: 'GitHub token' });
  }
  if (typeof body.appId === 'string') doc.appId = body.appId.trim();
  if (typeof body.installationId === 'string') doc.installationId = body.installationId.trim();
  if (typeof body.privateKey === 'string' && body.privateKey.trim()) {
    doc.privateKeyEnc = encryptSecret(body.privateKey.trim());
    await logAudit({ req, action: 'github.app.update', module: 'github', entityId: doc._id, entityLabel: 'GitHub App' });
  }
  if (typeof body.webhookSecret === 'string' && body.webhookSecret.trim()) {
    doc.webhookSecretEnc = encryptSecret(body.webhookSecret.trim());
    doc.webhookSecretLast4 = last4(body.webhookSecret.trim());
  }
  if (Array.isArray(body.organizations)) {
    doc.organizations = body.organizations.map((x) => String(x).trim()).filter(Boolean);
    await logAudit({ req, action: 'github.orgs.update', module: 'github', entityLabel: doc.organizations.join(', ') });
  }
  if (Array.isArray(body.repositories)) {
    doc.repositories = body.repositories.map((x) => String(x).trim()).filter(Boolean);
    await logAudit({ req, action: 'github.repos.update', module: 'github', entityLabel: `${doc.repositories.length} repositories` });
  }
  if (body.syncIntervalMinutes) doc.syncIntervalMinutes = Math.max(5, Math.min(120, Number(body.syncIntervalMinutes) || 5));
  if (body.largeChangeLines) doc.largeChangeLines = Math.max(50, Number(body.largeChangeLines) || 500);
  if (Array.isArray(body.productionNames)) doc.productionNames = body.productionNames.map(String);
  if (body.notifications && typeof body.notifications === 'object') {
    doc.notifications = { ...doc.notifications?.toObject?.() || doc.notifications || {}, ...body.notifications };
  }
  if (Array.isArray(body.accountLinks)) {
    doc.accountLinks = body.accountLinks
      .map((row) => ({
        email: String(row.email || '').toLowerCase(),
        login: String(row.login || '').trim(),
        name: String(row.name || '').trim(),
      }))
      .filter((row) => row.email && row.login);
  }
  doc.connected = doc.authMode === 'app' ? Boolean(doc.appId && doc.installationId && doc.privateKeyEnc) : Boolean(doc.tokenEnc);
  await doc.save();
  res.json(publicSettings(doc));
});

export const testConnection = asyncWrap(async (req, res) => {
  const doc = await GhSettings.findOne({ singleton: 'default' }).select('+tokenEnc +privateKeyEnc');
  if (!doc) return res.status(400).json({ message: 'Save a connection first' });
  const token = await resolveToken(doc, decryptSecret);
  const me = await gh(token, '/user');
  doc.connected = true;
  await doc.save();
  await logAudit({ req, action: 'github.connection.test', module: 'github', entityLabel: me.login || 'github' });
  res.json({ ok: true, account: me.login || me.name || 'connected' });
});

export const orgs = asyncWrap(async (req, res) => {
  const doc = await GhSettings.findOne({ singleton: 'default' }).select('+tokenEnc +privateKeyEnc');
  if (!doc) return res.json([]);
  res.json(await listRemoteOrgs(doc));
});

export const remoteRepos = asyncWrap(async (req, res) => {
  const doc = await GhSettings.findOne({ singleton: 'default' }).select('+tokenEnc +privateKeyEnc');
  if (!doc) return res.json([]);
  res.json(await listRemoteRepos(doc));
});

export const syncNow = asyncWrap(async (req, res) => {
  const tenantId = req.tenantId;
  const result = await syncTenant(tenantId, { reason: 'manual' });
  await logAudit({ req, action: 'github.sync', module: 'github', entityLabel: 'manual sync' });
  res.json(result);
});

export const syncLogs = asyncWrap(async (req, res) => {
  const rows = await GhSyncLog.find({}).sort({ createdAt: -1 }).limit(50).lean();
  res.json(rows.map((r) => ({
    id: String(r._id),
    kind: r.kind,
    status: r.status,
    message: r.message,
    repository: r.repoFullName,
    at: r.createdAt,
  })));
});

const withScope = (handler) =>
  asyncWrap(async (req, res) => {
    const scope = await scopeFor(req);
    return handler(req, res, scope);
  });

export const getExecutive = withScope((req, res, scope) => dash.executive(req.tenantId, req.query, scope).then((d) => res.json(d)));
export const getTeam = withScope((req, res, scope) => dash.team(req.tenantId, req.query, scope).then((d) => res.json(d)));
export const getPeople = withScope((req, res, scope) => dash.peopleList(req.tenantId, scope).then((d) => res.json(d)));
export const getProfile = withScope((req, res, scope) => dash.profile(req.tenantId, req.params.login, scope).then((d) => res.json(d)));
export const getRepos = asyncWrap(async (req, res) => {
  if (req.engineeringLevel === 'self') return res.json([]);
  res.json(await dash.repositories(req.tenantId));
});
export const getSummary = withScope((req, res, scope) => dash.dailySummary(req.tenantId, req.query, scope).then((d) => res.json(d)));
export const getProductivity = withScope((req, res, scope) => dash.productivity(req.tenantId, req.query, scope).then((d) => res.json(d)));
export const getTimeline = withScope((req, res, scope) => dash.timeline(req.tenantId, req.query, scope).then((d) => res.json(d)));
export const getProjects = asyncWrap(async (req, res) => {
  if (req.engineeringLevel === 'self') return res.json([]);
  res.json(await dash.projects(req.tenantId, req.query));
});
export const getNotices = asyncWrap(async (req, res) => res.json(await dash.notices(req.tenantId, req.query)));
export const readNotice = asyncWrap(async (req, res) => {
  await GhNotice.updateOne({ _id: req.params.id }, { $set: { read: true } });
  res.json({ ok: true });
});
export const getSearch = withScope((req, res, scope) => dash.searchAll(req.tenantId, req.query, scope).then((d) => res.json(d)));
export const getBriefing = asyncWrap(async (req, res) => {
  res.json(await outcomes.latestBriefings(req.tenantId));
});
export const getScorecards = withScope(async (req, res, scope) => {
  const data = await outcomes.scorecards(req.tenantId, req.query.month);
  if (scope?.login) data.cards = data.cards.filter((c) => c.login === scope.login);
  res.json(data);
});
export const getProjectHealth = asyncWrap(async (req, res) => {
  if (req.engineeringLevel === 'self') return res.json([]);
  res.json(await outcomes.projectHealth(req.tenantId));
});
export const getFeed = asyncWrap(async (req, res) => {
  res.json(await outcomes.workFeed(req.tenantId, req.query));
});
export const getRecord = asyncWrap(async (req, res) => {
  if (req.engineeringLevel === 'self') return res.status(403).json({ message: 'Project details are limited to managers and admins.' });
  const row = await outcomes.recordDetail(req.tenantId, req.query.name || '');
  if (!row) return res.status(404).json({ message: 'That project was not found' });
  res.json(row);
});
export const getDetail = withScope(async (req, res, scope) => {
  const row = await dash.activityDetails(req.tenantId, req.params.id, scope);
  if (!row) return res.status(404).json({ message: 'Not found' });
  res.json(row);
});

export const getReport = withScope(async (req, res, scope) => {
  if (req.engineeringLevel === 'self' && !['developer', 'daily'].includes(req.params.kind)) {
    return res.status(403).json({ message: 'That report is not available for your role' });
  }
  const builder = req.query.format === 'csv' ? buildCsv : buildReport;
  const { buffer, filename, contentType } = await builder(req.tenantId, req.params.kind, req.query, scope);
  res.setHeader('Content-Type', contentType || 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
});

export const webhook = asyncWrap(async (req, res) => {
  const event = req.get('x-github-event');
  const delivery = req.get('x-github-delivery') || '';
  if (!event || event === 'ping') return res.json({ ok: true });
  const payload = req.body || {};
  const settings = await withoutTenantScope(async () =>
    GhSettings.find({ connected: true }).select('+webhookSecretEnc tenantId').limit(50)
  );
  let matched = null;
  for (const row of settings) {
    const secret = decryptSecret(row.webhookSecretEnc || '');
    if (!secret) continue;
    if (verifyWebhookSignature(req.rawBody, req.get('x-hub-signature-256'), secret)) {
      matched = row;
      break;
    }
  }
  if (!matched) return res.status(401).json({ message: 'Webhook signature was rejected' });
  await applyWebhook(matched.tenantId, event, payload);
  res.json({ ok: true, delivery });
});

export const ensureIndexes = async () => {
  await Promise.all([
    GhSettings.syncIndexes(),
    GhSyncLog.syncIndexes(),
  ]);
};

export const tenantIdOf = (req) => {
  if (!req.tenantId || !mongoose.isValidObjectId(req.tenantId)) return null;
  return req.tenantId;
};
