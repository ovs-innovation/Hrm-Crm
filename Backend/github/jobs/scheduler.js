import GhSettings from '../models/GhSettings.js';
import { syncTenant } from '../services/syncService.js';
import { istNow, saveDailyBriefing, saveWeeklyBriefing, saveMonthlyBriefing } from '../services/outcomesService.js';
import { withoutTenantScope } from '../../plugins/tenantScope.plugin.js';
import { contextStorage } from '../../middlewares/contextMiddleware.js';

let started = false;
let timer = null;
const lastRun = new Map();

export function startGithubJobs() {
  if (started) return;
  started = true;
  timer = setInterval(() => {
    tick().catch((err) => console.error('[github:job]', err.message));
  }, 60 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
  tick().catch((err) => console.error('[github:job]', err.message));
}

export function stopGithubJobs() {
  if (timer) clearInterval(timer);
  timer = null;
  started = false;
}

const lastBrief = new Map();

async function briefings() {
  const rows = await withoutTenantScope(() => GhSettings.find({ connected: true }).select('tenantId').lean());
  const clock = istNow();
  for (const row of rows) {
    const key = String(row.tenantId);
    if (clock.hour === 20 && clock.minute < 2 && lastBrief.get(`d:${key}`) !== clock.dayKey) {
      lastBrief.set(`d:${key}`, clock.dayKey);
      await contextStorage.run({ tenantId: key, skipTenantScope: false }, () =>
        saveDailyBriefing(row.tenantId).catch((err) => console.error('[github:brief]', err.message))
      );
    }
    if (clock.dow === 1 && clock.hour === 8 && clock.minute < 2 && lastBrief.get(`w:${key}`) !== clock.dayKey) {
      lastBrief.set(`w:${key}`, clock.dayKey);
      await contextStorage.run({ tenantId: key, skipTenantScope: false }, () =>
        saveWeeklyBriefing(row.tenantId).catch((err) => console.error('[github:week]', err.message))
      );
    }
    if (clock.dayKey.endsWith('-01') && clock.hour === 8 && clock.minute < 2 && lastBrief.get(`m:${key}`) !== clock.dayKey.slice(0, 7)) {
      lastBrief.set(`m:${key}`, clock.dayKey.slice(0, 7));
      await contextStorage.run({ tenantId: key, skipTenantScope: false }, () =>
        saveMonthlyBriefing(row.tenantId).catch((err) => console.error('[github:month]', err.message))
      );
    }
  }
}
async function tick() {
  await briefings();
  const rows = await withoutTenantScope(() =>
    GhSettings.find({ connected: true }).select('tenantId syncIntervalMinutes').lean()
  );
  const now = Date.now();
  for (const row of rows) {
    const minutes = Math.max(5, Number(row.syncIntervalMinutes) || 5);
    const key = String(row.tenantId);
    const prev = lastRun.get(key) || 0;
    if (now - prev < minutes * 60 * 1000) continue;
    lastRun.set(key, now);
    await contextStorage.run({ tenantId: key, skipTenantScope: false }, () =>
      syncTenant(row.tenantId, { reason: 'schedule' }).catch((err) => {
        console.error('[github:sync]', err.message);
      })
    );
  }
}
