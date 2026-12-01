import mongoose from 'mongoose';
import GhActivity from '../models/GhActivity.js';
import GhItem from '../models/GhItem.js';
import GhRepo from '../models/GhRepo.js';
import GhNotice from '../models/GhNotice.js';
import GhSettings from '../models/GhSettings.js';
import LeaveRequest from '../../models/LeaveRequest.js';
import { cacheGet, cacheSet } from '../utils/cache.js';
import { healthLabel, workPhrase, firstName, repoLabel } from '../utils/language.js';
import { contributionOutOfTen, workLines } from './outcomesService.js';

const tid = (tenantId) =>
  mongoose.isValidObjectId(tenantId) ? new mongoose.Types.ObjectId(String(tenantId)) : tenantId;

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export function rangeFromQuery(query) {
  const now = new Date();
  const preset = query.range || 'today';
  let from;
  let to = new Date();
  if (query.from && query.to) {
    from = new Date(query.from);
    to = new Date(query.to);
    to.setHours(23, 59, 59, 999);
  } else if (preset === 'yesterday') {
    from = startOfDay(now);
    from.setDate(from.getDate() - 1);
    to = startOfDay(now);
  } else if (preset === 'week') {
    from = startOfDay(now);
    from.setDate(from.getDate() - 6);
  } else if (preset === 'month') {
    from = startOfDay(now);
    from.setDate(from.getDate() - 29);
  } else {
    from = startOfDay(now);
  }
  return { from, to, preset };
}

function baseFilter(tenantId, { from, to }, query, scope) {
  const filter = { tenantId, happenedAt: { $gte: from, $lt: to } };
  if (query.developer) filter.personLogin = String(query.developer);
  if (query.repo) filter.repoFullName = String(query.repo);
  if (query.project) filter.projectName = String(query.project);
  if (scope?.login) filter.personLogin = scope.login;
  return filter;
}

function hoursActive(times) {
  const sorted = [...times].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  let minutes = 0;
  let blockStart = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] - prev > 90 * 60 * 1000) {
      minutes += Math.max(15, (prev - blockStart) / 60000);
      blockStart = sorted[i];
    }
    prev = sorted[i];
  }
  minutes += Math.max(15, (prev - blockStart) / 60000);
  return Math.round((minutes / 60) * 10) / 10;
}

function scoreOf(counts, days = 1) {
  const daySpan = Math.max(1, days);
  const consistency = Math.min(1, (counts.activeDays || (counts.updates + counts.fixes + counts.reviews + counts.features ? 1 : 0)) / daySpan);
  return Math.round(
    contributionOutOfTen({
      features: counts.features || 0,
      bugs: counts.fixes || 0,
      reviews: counts.reviews || 0,
      deploys: counts.deploys || 0,
      consistency,
      updates: counts.updates || 0,
      days: daySpan,
    }) * 10
  );
}

async function leaveNames(tenantId, day) {
  const key = day.toISOString().slice(0, 10);
  const rows = await LeaveRequest.find({ tenantId, status: 'Approved', startDate: { $lte: key }, endDate: { $gte: key } })
    .select('employeeName')
    .lean();
  return new Set(rows.map((r) => String(r.employeeName || '').toLowerCase()));
}

function statusFor(name, login, counts, leaves, openAssigned) {
  if (leaves.has(String(name || '').toLowerCase())) return 'Leave';
  if (openAssigned.has(login)) return 'Blocked';
  if ((counts.updates || 0) + (counts.changes || 0) + (counts.reviews || 0) + (counts.fixes || 0) > 0) return 'Working';
  return 'Idle';
}

async function loadActivities(filter) {
  return GhActivity.find(filter).sort({ happenedAt: -1 }).limit(2000).lean();
}

export async function executive(tenantId, query, scope) {
  const range = rangeFromQuery(query);
  const cacheKey = `gh:${tenantId}:ex:${JSON.stringify({ ...query, scope })}`;
  const hit = cacheGet(cacheKey);
  if (hit) return hit;
  const filter = baseFilter(tenantId, range, query, scope);
  const [rows, repos, openChanges, failed] = await Promise.all([
    loadActivities(filter),
    GhRepo.countDocuments({ tenantId, disconnected: { $ne: true }, ...(query.repo ? { fullName: query.repo } : {}) }),
    GhItem.countDocuments({ tenantId, kind: 'change', state: 'open', ...(query.repo ? { repoFullName: query.repo } : {}) }),
    GhActivity.countDocuments({ ...filter, kind: 'deploy_failed' }),
  ]);
  const people = new Map();
  for (const row of rows) {
    if (!row.personLogin && !row.personName) continue;
    const id = row.personLogin || row.personName;
    if (!people.has(id)) people.set(id, { name: row.personName || row.personLogin, login: row.personLogin, n: 0 });
    people.get(id).n += 1;
  }
  const top = [...people.values()].sort((a, b) => b.n - a.n)[0];
  const known = await GhActivity.distinct('personLogin', { tenantId, personLogin: { $ne: '' } });
  const activeLogins = new Set(rows.map((r) => r.personLogin).filter(Boolean));
  const inactive = known.filter((login) => !activeLogins.has(login)).length;
  const updates = rows.filter((r) => r.kind === 'update').length;
  const merged = rows.filter((r) => r.kind === 'change_merged').length;
  const fixes = rows.filter((r) => r.kind === 'problem_closed').length;
  const deploys = rows.filter((r) => r.kind === 'deploy_ok').length;
  const scores = [];
  for (const person of people.values()) {
    const mine = rows.filter((r) => (r.personLogin || r.personName) === (person.login || person.name));
    scores.push(
      scoreOf(
        {
          updates: mine.filter((r) => r.kind === 'update').length,
          features: mine.filter((r) => r.kind === 'change_merged').length,
          reviews: mine.filter((r) => r.kind === 'review').length,
          fixes: mine.filter((r) => r.kind === 'problem_closed').length,
          deploys: mine.filter((r) => r.kind === 'deploy_ok').length,
          activeDays: new Set(
            mine.map((r) => new Date(r.happenedAt).toISOString().slice(0, 10))
          ).size,
        },
        Math.max(1, Math.round((range.to - range.from) / 86400000))
      )
    );
  }
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const payload = {
    range,
    cards: {
      todaysWork: rows.length,
      developersWorking: people.size,
      repositories: repos,
      commitsToday: updates,
      pullRequestsOpen: openChanges,
      mergedToday: merged,
      issuesClosed: fixes,
      buildFailures: failed,
      deployments: deploys,
      averageProductivity: avg,
      topContributor: top ? top.name : '—',
      inactiveDevelopers: inactive,
    },
    sentences: [
      people.size
        ? `${people.size === 1 ? 'Only 1 developer was' : `${people.size} developers were`} active in this period.`
        : 'No developers were active in this period.',
      top ? `${firstName(top.name, top.login)} led the team with ${top.n} updates.` : 'No lead contributor yet.',
      updates ? `The team shipped ${updates} updates.` : 'No project updates in this period.',
    ],
    timeline: rows.slice(0, 40).map(presentActivity),
    connected: Boolean(await GhSettings.exists({ tenantId, connected: true })),
  };
  cacheSet(cacheKey, payload);
  return payload;
}

function presentActivity(row) {
  return {
    id: String(row._id),
    time: row.happenedAt,
    headline: row.headline,
    detail: row.detail,
    personName: row.personName,
    personLogin: row.personLogin,
    avatarUrl: row.avatarUrl,
    project: row.projectName,
    repository: row.repoFullName,
    kind: row.kind,
  };
}

export async function team(tenantId, query, scope) {
  const range = rangeFromQuery({ ...query, range: query.range || 'today' });
  const filter = baseFilter(tenantId, range, query, scope);
  const rows = await loadActivities(filter);
  const leaves = await leaveNames(tenantId, range.from);
  const blockedItems = await GhItem.find({ tenantId, kind: 'problem', state: 'open', assigneeLogin: { $ne: '' } }).select('assigneeLogin').lean();
  const openAssigned = new Set(blockedItems.map((i) => i.assigneeLogin));
  const map = new Map();
  for (const row of rows) {
    const login = row.personLogin || row.personName;
    if (!login) continue;
    if (!map.has(login)) {
      map.set(login, {
        login: row.personLogin || login,
        name: row.personName || row.personLogin || login,
        avatarUrl: row.avatarUrl || '',
        role: 'Developer',
        projects: new Set(),
        times: [],
        updates: 0,
        changes: 0,
        reviews: 0,
        fixes: 0,
        features: 0,
        deploys: 0,
        files: 0,
        mine: [],
        days: new Set(),
      });
    }
    const p = map.get(login);
    if (row.avatarUrl) p.avatarUrl = row.avatarUrl;
    if (row.projectName) p.projects.add(row.projectName);
    p.times.push(new Date(row.happenedAt).getTime());
    p.mine.push(row);
    p.days.add(new Date(row.happenedAt).toISOString().slice(0, 10));
    if (row.kind === 'update') p.updates += 1;
    if (row.kind.startsWith('change')) p.changes += 1;
    if (row.kind === 'change_merged') p.features += 1;
    if (row.kind === 'review') p.reviews += 1;
    if (row.kind === 'problem_closed') p.fixes += 1;
    if (row.kind === 'deploy_ok') p.deploys += 1;
    p.files += row.filesChanged || 0;
  }
  const daySpan = Math.max(1, Math.round((range.to - range.from) / 86400000));
  const developers = [...map.values()].map((p) => {
    const work = workLines(p.mine);
    const productivity = scoreOf({ ...p, activeDays: p.days.size }, daySpan);
    return {
      login: p.login,
      name: p.name,
      photo: p.avatarUrl,
      role: p.role,
      projects: [...p.projects],
      hoursActive: hoursActive(p.times),
      commits: p.updates,
      pullRequests: p.changes,
      reviews: p.reviews,
      issuesClosed: p.fixes,
      filesChanged: p.files,
      work,
      productivity,
      status: statusFor(p.name, p.login, p, leaves, openAssigned),
    };
  });
  return { range, developers };
}

export async function peopleList(tenantId, scope) {
  const rows = await GhActivity.aggregate([
    { $match: { tenantId: tid(tenantId), ...(scope?.login ? { personLogin: scope.login } : {}) } },
    { $sort: { happenedAt: -1 } },
    {
      $group: {
        _id: { $ifNull: ['$personLogin', '$personName'] },
        name: { $first: '$personName' },
        login: { $first: '$personLogin' },
        avatarUrl: { $first: '$avatarUrl' },
        lastAt: { $first: '$happenedAt' },
      },
    },
    { $sort: { lastAt: -1 } },
    { $limit: 200 },
  ]);
  return rows.map((r) => ({
    login: r.login || r._id,
    name: r.name || r.login || r._id,
    photo: r.avatarUrl || '',
    lastActive: r.lastAt,
  }));
}

export async function profile(tenantId, login, scope) {
  if (scope?.login && scope.login !== login) {
    const err = new Error('You can only view your own work');
    err.status = 403;
    throw err;
  }
  const now = new Date();
  const today = startOfDay(now);
  const week = new Date(today);
  week.setDate(week.getDate() - 6);
  const month = new Date(today);
  month.setDate(month.getDate() - 29);
  const match = { tenantId, $or: [{ personLogin: login }, { personName: login }] };
  const [all, repos] = await Promise.all([
    GhActivity.find(match).sort({ happenedAt: -1 }).limit(500).lean(),
    GhActivity.distinct('repoFullName', match),
  ]);
  const inRange = (from) => all.filter((r) => new Date(r.happenedAt) >= from);
  const pack = (list) => ({
    updates: list.filter((r) => r.kind === 'update').length,
    changes: list.filter((r) => r.kind.startsWith('change')).length,
    reviews: list.filter((r) => r.kind === 'review').length,
    fixes: list.filter((r) => r.kind === 'problem_closed').length,
  });
  const languages = {};
  const repoDocs = await GhRepo.find({ tenantId, fullName: { $in: repos } }).select('languages fullName').lean();
  for (const repo of repoDocs) {
    for (const [lang, bytes] of Object.entries(repo.languages || {})) {
      languages[lang] = (languages[lang] || 0) + bytes;
    }
  }
  const topLanguages = Object.entries(languages)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, weight]) => ({ name, weight }));
  const projectCounts = {};
  for (const row of all) {
    if (!row.projectName) continue;
    projectCounts[row.projectName] = (projectCounts[row.projectName] || 0) + 1;
  }
  const graph = [];
  for (let i = 83; i >= 0; i -= 1) {
    const d = startOfDay(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const count = all.filter((r) => new Date(r.happenedAt).toISOString().slice(0, 10) === key).length;
    graph.push({ date: key, count });
  }
  const daysActive = new Set(all.map((r) => new Date(r.happenedAt).toISOString().slice(0, 10))).size || 1;
  const sample = all[0];
  return {
    person: {
      name: sample?.personName || login,
      login,
      photo: sample?.avatarUrl || '',
      role: 'Developer',
    },
    repositories: repos,
    today: pack(inRange(today)),
    week: pack(inRange(week)),
    month: pack(inRange(month)),
    commits: all.filter((r) => r.kind === 'update').slice(0, 50).map(presentActivity),
    pullRequests: all.filter((r) => r.kind.startsWith('change')).slice(0, 50).map(presentActivity),
    issues: all.filter((r) => r.kind.startsWith('problem')).slice(0, 50).map(presentActivity),
    reviews: all.filter((r) => r.kind === 'review').slice(0, 50).map(presentActivity),
    deployments: all.filter((r) => r.kind.startsWith('deploy') || r.kind === 'release').slice(0, 30).map(presentActivity),
    graph,
    topLanguages,
    topProjects: Object.entries(projectCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count })),
    averageDaily: Math.round((all.length / daysActive) * 10) / 10,
  };
}

export async function repositories(tenantId) {
  const repos = await GhRepo.find({ tenantId }).sort({ pushedAt: -1 }).lean();
  const out = [];
  for (const repo of repos) {
    const [contributors, merged, latest] = await Promise.all([
      GhActivity.distinct('personLogin', { tenantId, repoFullName: repo.fullName, personLogin: { $ne: '' } }),
      GhItem.countDocuments({ tenantId, repoFullName: repo.fullName, kind: 'change', state: 'merged' }),
      GhActivity.find({ tenantId, repoFullName: repo.fullName }).sort({ happenedAt: -1 }).limit(6).lean(),
    ]);
    let score = 100;
    score -= Math.min(40, (repo.openProblems || 0) * 5);
    score -= Math.min(20, (repo.openChanges || 0) > 10 ? 10 : 0);
    if (repo.deployStatus?.includes('attention')) score -= 30;
    if (repo.disconnected) score -= 40;
    if (repo.pushedAt && Date.now() - new Date(repo.pushedAt).getTime() > 14 * 86400000) score -= 15;
    score = Math.max(0, score);
    out.push({
      id: String(repo._id),
      name: repo.name,
      fullName: repo.fullName,
      owner: repo.owner,
      description: repo.description,
      health: healthLabel(score),
      healthScore: score,
      lastUpdate: repo.pushedAt,
      contributors: contributors.length,
      openPullRequests: repo.openChanges || 0,
      mergedPullRequests: merged,
      openIssues: repo.openProblems || 0,
      deployStatus: repo.deployStatus || 'No deployment yet',
      latestRelease: repo.latestRelease || 'No release yet',
      recent: latest.map(presentActivity),
      disconnected: repo.disconnected,
    });
  }
  return out;
}

export async function dailySummary(tenantId, query, scope) {
  const range = rangeFromQuery({ ...query, range: query.range || 'today' });
  const rows = await loadActivities(baseFilter(tenantId, range, query, scope));
  const byPerson = new Map();
  for (const row of rows) {
    const key = row.personLogin || row.personName || 'team';
    if (!byPerson.has(key)) byPerson.set(key, { name: row.personName || row.personLogin || 'The team', lines: [], projects: new Set(), opened: 0, reviewed: 0 });
    const bucket = byPerson.get(key);
    if (row.projectName) bucket.projects.add(row.projectName);
    if (row.kind === 'change_opened') bucket.opened += 1;
    if (row.kind === 'review') bucket.reviewed += 1;
    const phrase = workPhrase(row.kind, row.detail || row.headline);
    if (bucket.lines.length < 8) bucket.lines.push(phrase);
  }
  const summaries = [...byPerson.values()].map((p) => ({
    name: p.name,
    projects: [...p.projects],
    lines: p.lines,
    opened: p.opened,
    reviewed: p.reviewed,
    text: buildSummaryText(p),
  }));
  return { range, summaries };
}

function buildSummaryText(p) {
  const projects = p.projects.length ? p.projects.join(', ') : 'general work';
  const bits = [`Today ${firstName(p.name)} worked on ${projects}.`];
  for (const line of p.lines.slice(0, 4)) bits.push(`${line.verb} ${line.subject}.`);
  if (p.opened) bits.push(`Opened ${p.opened} change${p.opened === 1 ? '' : 's'}.`);
  if (p.reviewed) bits.push(`Reviewed ${p.reviewed} change${p.reviewed === 1 ? '' : 's'}.`);
  return bits.join(' ');
}

export async function productivity(tenantId, query, scope) {
  const grain = query.grain === 'month' || query.grain === 'week' ? query.grain : 'day';
  const range = rangeFromQuery({ ...query, range: query.range || (grain === 'month' ? 'month' : 'week') });
  const rows = await loadActivities(baseFilter(tenantId, range, query, scope));
  const buckets = new Map();
  const people = new Map();
  const repos = new Map();
  const projects = new Map();
  for (const row of rows) {
    const d = new Date(row.happenedAt);
    let key;
    if (grain === 'month') key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    else if (grain === 'week') {
      const start = startOfDay(d);
      start.setDate(start.getDate() - start.getDay());
      key = start.toISOString().slice(0, 10);
    } else key = d.toISOString().slice(0, 10);
    buckets.set(key, (buckets.get(key) || 0) + 1);
    const person = row.personName || row.personLogin;
    if (person) people.set(person, (people.get(person) || 0) + 1);
    if (row.repoFullName) {
      const label = repoLabel(row.repoFullName);
      repos.set(label, (repos.get(label) || 0) + 1);
    }
    if (row.projectName) projects.set(row.projectName, (projects.get(row.projectName) || 0) + 1);
  }
  const ranked = [...people.entries()].sort((a, b) => b[1] - a[1]);
  const series = [...buckets.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([label, value]) => ({ label, value }));
  const total = rows.length;
  const avgWorkload = ranked.length ? Math.round(total / ranked.length) : 0;
  return {
    grain,
    series,
    mostActive: ranked[0] ? { name: ranked[0][0], count: ranked[0][1] } : null,
    leastActive: ranked.length ? { name: ranked[ranked.length - 1][0], count: ranked[ranked.length - 1][1] } : null,
    repositories: [...repos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, value]) => ({ name, value })),
    projects: [...projects.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, value]) => ({ name, value })),
    averageWorkload: avgWorkload,
    sentence: ranked[0]
      ? `${ranked[0][0]} was the most active. Average workload was ${avgWorkload} updates per person.`
      : 'No activity in this period.',
  };
}

export async function timeline(tenantId, query, scope) {
  const range = rangeFromQuery(query);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(10, Number(query.limit) || 30));
  const filter = baseFilter(tenantId, range, query, scope);
  const [rows, total] = await Promise.all([
    GhActivity.find(filter).sort({ happenedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    GhActivity.countDocuments(filter),
  ]);
  return {
    page,
    limit,
    total,
    items: rows.map((row) => ({
      ...presentActivity(row),
      clock: new Date(row.happenedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    })),
  };
}

export async function projects(tenantId, query) {
  const repos = await GhRepo.find({ tenantId, ...(query.repo ? { fullName: query.repo } : {}) }).lean();
  const list = [];
  for (const repo of repos) {
    if (query.project && repo.name !== query.project) continue;
    const [done, progress, pending, fixes, waiting] = await Promise.all([
      GhItem.countDocuments({ tenantId, repoFullName: repo.fullName, kind: 'change', state: 'merged' }),
      GhItem.countDocuments({ tenantId, repoFullName: repo.fullName, kind: 'change', state: 'open' }),
      GhItem.countDocuments({ tenantId, repoFullName: repo.fullName, kind: 'problem', state: 'open' }),
      GhItem.countDocuments({ tenantId, repoFullName: repo.fullName, kind: 'problem', state: 'closed' }),
      GhItem.countDocuments({ tenantId, repoFullName: repo.fullName, kind: 'change', state: 'open' }),
    ]);
    const denom = done + progress + pending;
    list.push({
      name: repo.name,
      fullName: repo.fullName,
      featuresCompleted: done,
      featuresInProgress: progress,
      pendingWork: pending,
      bugFixes: fixes,
      changesWaiting: waiting,
      deploymentStatus: repo.deployStatus || 'No deployment yet',
      progress: denom ? Math.round((done / denom) * 100) : 0,
    });
  }
  return list;
}

export async function notices(tenantId, query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = 30;
  const [rows, total] = await Promise.all([
    GhNotice.find({ tenantId }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    GhNotice.countDocuments({ tenantId }),
  ]);
  return {
    page,
    total,
    items: rows.map((n) => ({
      id: String(n._id),
      title: n.title,
      message: n.message,
      severity: n.severity,
      read: n.read,
      createdAt: n.createdAt,
    })),
  };
}

export async function searchAll(tenantId, query, scope) {
  const q = String(query.q || '').trim();
  const type = query.type || 'all';
  if (q.length < 2) return { people: [], repositories: [], projects: [], items: [], activity: [] };
  const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const personFilter = scope?.login ? { personLogin: scope.login } : {};
  const [people, repositories, items, activity] = await Promise.all([
    type === 'all' || type === 'developer'
      ? GhActivity.aggregate([
          { $match: { tenantId: tid(tenantId), ...personFilter, $or: [{ personName: rx }, { personLogin: rx }] } },
          { $group: { _id: '$personLogin', name: { $first: '$personName' }, login: { $first: '$personLogin' } } },
          { $limit: 10 },
        ])
      : [],
    type === 'all' || type === 'repository' || type === 'project'
      ? GhRepo.find({ tenantId, $or: [{ name: rx }, { fullName: rx }, { description: rx }] }).limit(10).lean()
      : [],
    type === 'all' || type === 'issue' || type === 'pr'
      ? GhItem.find({
          tenantId,
          ...personFilter,
          title: rx,
          ...(type === 'issue' ? { kind: 'problem' } : {}),
          ...(type === 'pr' ? { kind: 'change' } : {}),
        })
          .sort({ updatedAtGh: -1 })
          .limit(20)
          .lean()
      : [],
    type === 'all' || type === 'date'
      ? GhActivity.find({ tenantId, ...personFilter, $or: [{ headline: rx }, { detail: rx }, { projectName: rx }] })
          .sort({ happenedAt: -1 })
          .limit(20)
          .lean()
      : [],
  ]);
  return {
    people: people.map((p) => ({ name: p.name, login: p.login || p._id })),
    repositories: repositories.map((r) => ({ name: r.name, fullName: r.fullName })),
    projects: repositories.map((r) => ({ name: r.name })),
    items: items.map((i) => ({
      kind: i.kind === 'change' ? 'Change' : 'Issue',
      title: i.title,
      state: i.state,
      project: i.projectName,
      when: i.updatedAtGh,
    })),
    activity: activity.map(presentActivity),
  };
}

export async function activityDetails(tenantId, id, scope) {
  const row = await GhActivity.findOne({ _id: id, tenantId }).select('+internalRef').lean();
  if (!row) return null;
  if (scope?.login && row.personLogin && row.personLogin !== scope.login) {
    const err = new Error('You can only view your own work');
    err.status = 403;
    throw err;
  }
  return {
    headline: row.headline,
    detail: row.detail,
    when: row.happenedAt,
    person: row.personName,
    project: row.projectName,
    filesChanged: row.filesChanged,
    linesAdded: row.additions,
    linesRemoved: row.deletions,
    reference: row.internalRef ? 'Stored for sync only' : '',
  };
}
