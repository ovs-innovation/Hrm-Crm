import GhActivity from '../models/GhActivity.js';
import GhItem from '../models/GhItem.js';
import GhRepo from '../models/GhRepo.js';
import GhBriefing from '../models/GhBriefing.js';
import Attendance from '../../models/Attendance.js';
import Employee from '../../models/Employee.js';
import { cleanTitle, firstName } from '../utils/language.js';
import { notifyAdmins } from './syncService.js';

export function istNow(date = new Date()) {
  const shifted = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  return {
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    dow: shifted.getUTCDay(),
    dayKey: shifted.toISOString().slice(0, 10),
  };
}

export function contributionOutOfTen({ features = 0, bugs = 0, reviews = 0, deploys = 0, consistency = 0, updates = 0, days = 1 }) {
  const points =
    features * 2 +
    bugs * 1.5 +
    reviews * 0.7 +
    deploys * 1.6 +
    consistency * 8 +
    Math.min(updates, 10) * 0.05;
  const ratio = points / (Math.max(1, days) * 2.2);
  return Math.round(10 * (1 - Math.exp(-ratio)) * 10) / 10;
}

export function activityBand(score) {
  if (score >= 8.5) return 'Very High';
  if (score >= 7) return 'High';
  if (score >= 4.5) return 'Steady';
  if (score > 0) return 'Light';
  return 'Quiet';
}

export function workLines(rows) {
  const done = [];
  const review = [];
  const seen = new Set();
  for (const row of rows) {
    const title = cleanTitle(row.detail || row.headline || '');
    if (!title || title === 'an update') continue;
    const key = `${row.kind}:${title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (row.kind === 'problem_closed') done.push({ tone: 'done', text: title });
    else if (row.kind === 'change_merged') done.push({ tone: 'done', text: title });
    else if (row.kind === 'deploy_ok') done.push({ tone: 'done', text: `Released ${row.projectName || 'an update'}` });
    else if (row.kind === 'review') done.push({ tone: 'done', text: `Reviewed ${title}` });
    else if (row.kind === 'change_opened') review.push({ tone: 'review', text: title });
    else if (row.kind === 'update') done.push({ tone: 'done', text: title });
  }
  return {
    done: done.slice(0, 8),
    review: review.slice(0, 4),
    featuresCompleted: rows.filter((r) => r.kind === 'change_merged').length,
    inReview: rows.filter((r) => r.kind === 'change_opened').length,
  };
}

export async function buildDailyBriefing(tenantId, from, to) {
  const rows = await GhActivity.find({ tenantId, happenedAt: { $gte: from, $lt: to } }).sort({ happenedAt: 1 }).limit(3000).lean();
  const people = new Set(rows.map((r) => r.personLogin || r.personName).filter(Boolean));
  const projects = new Map();
  for (const row of rows) {
    if (!row.projectName) continue;
    projects.set(row.projectName, (projects.get(row.projectName) || 0) + 1);
  }
  const topProject = [...projects.entries()].sort((a, b) => b[1] - a[1])[0];
  const peopleCounts = new Map();
  for (const row of rows) {
    const name = row.personName || row.personLogin;
    if (!name) continue;
    peopleCounts.set(name, (peopleCounts.get(name) || 0) + (row.kind === 'update' ? 0.2 : 1));
  }
  const topPerson = [...peopleCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  const openReviews = await GhItem.countDocuments({ tenantId, kind: 'change', state: 'open' });
  const blocked = await GhItem.countDocuments({ tenantId, kind: 'problem', state: 'open', assigneeLogin: { $ne: '' } });
  return {
    title: 'Engineering daily summary',
    developersWorked: people.size,
    updatesCompleted: rows.filter((r) => r.kind === 'update' || r.kind === 'change_merged').length,
    bugsFixed: rows.filter((r) => r.kind === 'problem_closed').length,
    featuresCompleted: rows.filter((r) => r.kind === 'change_merged').length,
    deploymentsCompleted: rows.filter((r) => r.kind === 'deploy_ok').length,
    productionIssuesResolved: rows.filter((r) => r.kind === 'problem_closed' && r.critical).length,
    mostActiveProject: topProject ? topProject[0] : '—',
    topContributor: topPerson ? firstName(topPerson[0]) : '—',
    pendingReviews: openReviews,
    blockedTasks: blocked,
  };
}

export async function saveDailyBriefing(tenantId) {
  const { dayKey } = istNow();
  const from = new Date(`${dayKey}T00:00:00+05:30`);
  const to = new Date(from.getTime() + 24 * 3600 * 1000);
  const payload = await buildDailyBriefing(tenantId, from, to);
  await GhBriefing.updateOne(
    { tenantId, kind: 'daily', dayKey },
    { $set: { tenantId, kind: 'daily', dayKey, payload } },
    { upsert: true }
  );
  await notifyAdmins(tenantId, {
    title: 'Engineering daily summary',
    message: `${payload.developersWorked} people worked. ${payload.featuresCompleted} features completed. ${payload.bugsFixed} bugs fixed.`,
    dedupeKey: `brief:${dayKey}`,
    link: '/engineering/summary',
  });
  return payload;
}

export async function buildWeeklyBriefing(tenantId) {
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 24 * 3600 * 1000);
  const rows = await GhActivity.find({ tenantId, happenedAt: { $gte: start, $lt: end } }).limit(5000).lean();
  const byProject = new Map();
  for (const row of rows) {
    const name = row.projectName || 'General';
    if (!byProject.has(name)) byProject.set(name, []);
    byProject.get(name).push(row);
  }
  const projects = [];
  for (const [name, list] of byProject) {
    const deploys = list.filter((r) => r.kind === 'deploy_ok').length;
    const failed = list.filter((r) => r.kind === 'deploy_failed').length;
    const denom = deploys + failed;
    const days = new Set(list.map((r) => new Date(r.happenedAt).toISOString().slice(0, 10))).size;
    projects.push({
      name,
      featuresCompleted: list.filter((r) => r.kind === 'change_merged').length,
      bugsFixed: list.filter((r) => r.kind === 'problem_closed').length,
      deploymentSuccess: denom ? Math.round((deploys / denom) * 100) : null,
      criticalIncidents: list.filter((r) => r.kind === 'deploy_failed' && r.critical).length,
      teamActivity: Math.min(100, Math.round((days / 7) * 100)),
    });
  }
  projects.sort((a, b) => b.featuresCompleted + b.bugsFixed - (a.featuresCompleted + a.bugsFixed));
  return { title: 'Last week', projects: projects.slice(0, 8) };
}

export async function buildMonthlyBriefing(tenantId) {
  const end = new Date();
  const start = new Date(end.getTime() - 30 * 24 * 3600 * 1000);
  const weekly = await buildWeeklyBriefing(tenantId);
  const rows = await GhActivity.find({ tenantId, happenedAt: { $gte: start, $lt: end } }).limit(8000).lean();
  const people = new Set(rows.map((r) => r.personLogin || r.personName).filter(Boolean));
  return {
    title: 'This month',
    developersWorked: people.size,
    featuresCompleted: rows.filter((r) => r.kind === 'change_merged').length,
    bugsFixed: rows.filter((r) => r.kind === 'problem_closed').length,
    deploymentsCompleted: rows.filter((r) => r.kind === 'deploy_ok').length,
    projects: weekly.projects,
  };
}

export async function saveMonthlyBriefing(tenantId) {
  const { dayKey } = istNow();
  const payload = await buildMonthlyBriefing(tenantId);
  await GhBriefing.updateOne(
    { tenantId, kind: 'monthly', dayKey: dayKey.slice(0, 7) },
    { $set: { tenantId, kind: 'monthly', dayKey: dayKey.slice(0, 7), payload } },
    { upsert: true }
  );
  return payload;
}

export async function saveWeeklyBriefing(tenantId) {
  const { dayKey } = istNow();
  const payload = await buildWeeklyBriefing(tenantId);
  await GhBriefing.updateOne(
    { tenantId, kind: 'weekly', dayKey },
    { $set: { tenantId, kind: 'weekly', dayKey, payload } },
    { upsert: true }
  );
  return payload;
}

export async function latestBriefings(tenantId) {
  const [daily, weekly, monthly] = await Promise.all([
    GhBriefing.findOne({ tenantId, kind: 'daily' }).sort({ dayKey: -1 }).lean(),
    GhBriefing.findOne({ tenantId, kind: 'weekly' }).sort({ dayKey: -1 }).lean(),
    GhBriefing.findOne({ tenantId, kind: 'monthly' }).sort({ dayKey: -1 }).lean(),
  ]);
  const { dayKey } = istNow();
  const from = new Date(`${dayKey}T00:00:00+05:30`);
  const live = await buildDailyBriefing(tenantId, from, new Date(from.getTime() + 86400000));
  const weekLive = await buildWeeklyBriefing(tenantId);
  const monthLive = await buildMonthlyBriefing(tenantId);
  return {
    nightly: daily ? { day: daily.dayKey, ...daily.payload } : null,
    todaySoFar: live,
    weekly: weekly ? { day: weekly.dayKey, ...weekly.payload } : { day: null, ...weekLive },
    monthly: monthly ? { day: monthly.dayKey, ...monthly.payload } : { day: null, ...monthLive },
  };
}

function monthBounds(ym) {
  const [y, m] = ym.split('-').map(Number);
  const from = new Date(`${ym}-01T00:00:00+05:30`);
  const nextMonth = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  const to = new Date(`${nextMonth}-01T00:00:00+05:30`);
  const days = Math.round((to - from) / 86400000);
  return { from, to, days };
}

export async function scorecards(tenantId, month) {
  const ym = month || istNow().dayKey.slice(0, 7);
  const { from, to, days } = monthBounds(ym);
  const rows = await GhActivity.find({ tenantId, happenedAt: { $gte: from, $lt: to } }).limit(8000).lean();
  const map = new Map();
  for (const row of rows) {
    const login = row.personLogin || row.personName;
    if (!login) continue;
    if (!map.has(login)) {
      map.set(login, { login: row.personLogin || login, name: row.personName || login, projects: new Set(), features: 0, bugs: 0, reviews: 0, deploys: 0, updates: 0, days: new Set() });
    }
    const p = map.get(login);
    if (row.projectName) p.projects.add(row.projectName);
    if (row.kind === 'change_merged') p.features += 1;
    if (row.kind === 'problem_closed') p.bugs += 1;
    if (row.kind === 'review') p.reviews += 1;
    if (row.kind === 'deploy_ok') p.deploys += 1;
    if (row.kind === 'update') p.updates += 1;
    p.days.add(new Date(row.happenedAt).toISOString().slice(0, 10));
  }
  const cards = [];
  for (const p of map.values()) {
    const consistency = p.days.size / days;
    const score = contributionOutOfTen({ ...p, consistency, days });
    let attendance = null;
    try {
      const employee = await Employee.findOne({
        tenantId,
        name: new RegExp(`^${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      }).select('_id name').lean();
      if (employee) {
        const marks = await Attendance.find({
          tenantId,
          employeeId: employee._id,
          date: { $gte: ym + '-01', $lte: ym + '-31' },
        }).select('status date').lean();
        const present = marks.filter((m) => /present|completed|late|active/i.test(m.status || '')).length;
        attendance = marks.length ? Math.round((present / marks.length) * 100) : null;
      }
    } catch {
      attendance = null;
    }
    cards.push({
      name: p.name,
      login: p.login,
      projects: p.projects.size,
      featuresCompleted: p.features,
      bugFixes: p.bugs,
      reviews: p.reviews,
      deployments: p.deploys,
      averageActivity: activityBand(score),
      attendance,
      overall: score,
    });
  }
  cards.sort((a, b) => b.overall - a.overall);
  return { month: ym, cards };
}

export async function projectHealth(tenantId) {
  const repos = await GhRepo.find({ tenantId }).lean();
  const out = [];
  for (const repo of repos) {
    const [developers, openBugs, pendingReviews, deployments] = await Promise.all([
      GhActivity.distinct('personLogin', { tenantId, repoFullName: repo.fullName, personLogin: { $ne: '' } }),
      GhItem.countDocuments({ tenantId, repoFullName: repo.fullName, kind: 'problem', state: 'open' }),
      GhItem.countDocuments({ tenantId, repoFullName: repo.fullName, kind: 'change', state: 'open' }),
      GhActivity.countDocuments({ tenantId, repoFullName: repo.fullName, kind: 'deploy_ok' }),
    ]);
    let health = 100 - openBugs * 4 - pendingReviews * 3;
    if (String(repo.deployStatus || '').includes('attention')) health -= 20;
    if (repo.disconnected) health -= 30;
    if (repo.pushedAt && Date.now() - new Date(repo.pushedAt).getTime() > 7 * 86400000) health -= 8;
    health = Math.max(0, Math.min(100, health));
    out.push({
      name: repo.name,
      fullName: repo.fullName,
      health,
      developers: developers.length,
      openBugs,
      pendingReviews,
      deployments,
      lastUpdate: repo.pushedAt,
      status: health >= 85 ? 'Healthy' : health >= 60 ? 'Needs attention' : 'At risk',
    });
  }
  return out;
}

export async function recordDetail(tenantId, name) {
  const all = await projectHealth(tenantId);
  const project = all.find((p) => p.name === name || p.fullName === name);
  if (!project) return null;
  const repo = await GhRepo.findOne({ tenantId, fullName: project.fullName }).lean();
  const recent = await GhActivity.find({
    tenantId,
    $or: [{ projectName: project.name }, { repoFullName: project.fullName }],
  }).sort({ happenedAt: -1 }).limit(25).lean();
  return {
    ...project,
    description: repo?.description || '',
    workstreams: repo?.branchCount || 0,
    owner: repo?.owner || '',
    deployStatus: repo?.deployStatus || 'No deployment yet',
    recent: recent.map((row) => ({ id: String(row._id), headline: row.headline, at: row.happenedAt })),
  };
}

const plainInfra = (title, message) => {
  const text = `${title || ''} ${message || ''}`;
  if (/pm2/i.test(text) && /restart/i.test(text)) return 'App process restarted';
  if (/website/i.test(text) && /down/i.test(text)) return 'Website was unreachable';
  if (/ssl/i.test(text)) return 'Certificate was renewed or needs renewal';
  if (/cpu/i.test(text)) return text.replace(/pm2|docker/ig, '').trim().slice(0, 140) || 'Server load was high';
  if (/resolved/i.test(text)) return 'Issue resolved';
  return String(title || message || '').slice(0, 160);
};

export async function workFeed(tenantId, query) {
  const limit = Math.min(80, Number(query.limit) || 40);
  const since = query.from ? new Date(query.from) : new Date(Date.now() - 2 * 86400000);
  const gh = await GhActivity.find({ tenantId, happenedAt: { $gte: since } }).sort({ happenedAt: -1 }).limit(limit).lean();
  const items = gh.map((row) => ({
    at: row.happenedAt,
    text: row.headline,
    source: 'engineering',
  }));
  try {
    const InfraAlert = mongoose.model('InfraAlert');
    const alerts = await InfraAlert.find({ tenantId, createdAt: { $gte: since } }).sort({ createdAt: -1 }).limit(30).lean();
    for (const alert of alerts) {
      items.push({ at: alert.createdAt, text: plainInfra(alert.title, alert.message), source: 'infrastructure' });
      if (alert.resolved && alert.resolvedAt) items.push({ at: alert.resolvedAt, text: 'Issue resolved', source: 'infrastructure' });
    }
  } catch { /* infra module optional */ }
  try {
    const InfraIncident = mongoose.model('InfraIncident');
    const incidents = await InfraIncident.find({ tenantId, updatedAt: { $gte: since } }).sort({ updatedAt: -1 }).limit(15).lean();
    for (const incident of incidents) {
      const events = incident.timeline?.length ? incident.timeline : [{ at: incident.startedAt, message: incident.title }];
      for (const event of events) {
        const at = event.at || incident.startedAt;
        if (new Date(at) < since) continue;
        items.push({ at, text: plainInfra(incident.title, event.message), source: 'incident' });
      }
    }
  } catch { /* ignore */ }
  try {
    const InfraLog = mongoose.model('InfraLog');
    const logs = await InfraLog.find({
      tenantId,
      createdAt: { $gte: since },
      message: { $regex: /pm2|website|ssl|restart|cpu/i },
    }).sort({ createdAt: -1 }).limit(20).select('message createdAt').lean();
    for (const log of logs) items.push({ at: log.createdAt, text: plainInfra('', log.message), source: 'infrastructure' });
  } catch { /* ignore */ }
  items.sort((a, b) => new Date(b.at) - new Date(a.at));
  return items.slice(0, limit).map((item) => ({
    ...item,
    clock: new Date(item.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  }));
}
