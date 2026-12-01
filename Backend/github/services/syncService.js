import GhSettings from '../models/GhSettings.js';
import GhRepo from '../models/GhRepo.js';
import GhActivity from '../models/GhActivity.js';
import GhItem from '../models/GhItem.js';
import GhSyncLog from '../models/GhSyncLog.js';
import GhNotice from '../models/GhNotice.js';
import { decryptSecret } from '../utils/crypto.js';
import { describeActivity, cleanTitle, repoLabel } from '../utils/language.js';
import { gh, ghPages, resolveToken } from './githubClient.js';
import { cacheDelPrefix } from '../utils/cache.js';
import { createNotification } from '../../utils/notify.js';
import Admin from '../../models/Admin.js';

const running = new Set();

const dayKey = (d) => new Date(d).toISOString().slice(0, 10);

async function notifyAdmins(tenantId, { title, message, link, dedupeKey, severity = 'info' }) {
  try {
    await GhNotice.updateOne(
      { tenantId, dedupeKey },
      { $setOnInsert: { tenantId, dedupeKey, title, message, link, severity, read: false } },
      { upsert: true }
    );
  } catch {
    /* duplicate notice */
  }
  const admins = await Admin.find({ tenantId }).select('_id').limit(30).lean();
  for (const admin of admins) {
    await createNotification({
      userId: admin._id,
      userType: 'Admin',
      title,
      message,
      link: link || '/engineering/notices',
      module: 'github',
      category: 'system',
    });
  }
}

async function upsertActivity(tenantId, doc) {
  const headline = doc.headline || describeActivity(doc);
  await GhActivity.updateOne(
    { tenantId, sourceKey: doc.sourceKey },
    {
      $set: {
        tenantId,
        ...doc,
        headline,
        detail: cleanTitle(doc.detail || doc.title || ''),
        projectName: doc.projectName || repoLabel(doc.repoFullName),
      },
    },
    { upsert: true }
  );
}

async function upsertItem(tenantId, doc) {
  await GhItem.updateOne(
    { tenantId, sourceKey: doc.sourceKey },
    { $set: { tenantId, ...doc, projectName: doc.projectName || repoLabel(doc.repoFullName), title: cleanTitle(doc.title) } },
    { upsert: true }
  );
}

function authorOf(entity) {
  const u = entity?.author || entity?.user || entity?.sender || {};
  return {
    personName: u.name || u.login || entity?.commit?.author?.name || '',
    personLogin: u.login || '',
    avatarUrl: u.avatar_url || '',
  };
}

export async function recordCommit(tenantId, repoFullName, commit, { largeChangeLines, productionNames, critical }) {
  const sha = commit.sha || commit.id;
  if (!sha) return;
  const msg = commit.commit?.message || commit.message || '';
  const personName = commit.commit?.author?.name || commit.author?.login || commit.author?.name || '';
  const personLogin = commit.author?.login || '';
  const avatarUrl = commit.author?.avatar_url || '';
  const when = new Date(commit.commit?.author?.date || commit.timestamp || commit.commit?.committer?.date || Date.now());
  let filesChanged = Array.isArray(commit.files) ? commit.files.length : 0;
  let additions = commit.stats?.additions || 0;
  let deletions = commit.stats?.deletions || 0;
  const area = commit._workArea || '';
  const onProduction = (productionNames || []).some((n) => String(area).toLowerCase() === String(n).toLowerCase());
  const large = additions + deletions >= largeChangeLines || filesChanged >= 40;
  await upsertActivity(tenantId, {
    sourceKey: `update:${repoFullName}:${sha}`,
    kind: 'update',
    personName,
    personLogin,
    avatarUrl,
    repoFullName,
    title: msg,
    happenedAt: when,
    filesChanged,
    additions,
    deletions,
    large,
    critical: Boolean(critical || onProduction),
    internalRef: sha,
  });
  return { large, onProduction, personName, when };
}

export async function recordChange(tenantId, repoFullName, pr) {
  const who = authorOf(pr);
  const merged = Boolean(pr.merged_at);
  const state = merged ? 'merged' : pr.state === 'closed' ? 'closed' : 'open';
  await upsertItem(tenantId, {
    sourceKey: `change:${repoFullName}:${pr.number}`,
    kind: 'change',
    state,
    title: pr.title,
    ...who,
    assigneeLogin: pr.assignee?.login || pr.user?.login || '',
    assigneeName: pr.assignee?.login || '',
    repoFullName,
    number: pr.number,
    openedAt: pr.created_at ? new Date(pr.created_at) : null,
    updatedAtGh: pr.updated_at ? new Date(pr.updated_at) : new Date(),
    closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
  });
  const kind = merged ? 'change_merged' : pr.state === 'closed' ? 'change_merged' : 'change_opened';
  await upsertActivity(tenantId, {
    sourceKey: `change-event:${repoFullName}:${pr.number}:${kind}`,
    kind: merged || pr.state === 'closed' ? 'change_merged' : 'change_opened',
    ...who,
    repoFullName,
    title: pr.title,
    happenedAt: new Date(pr.merged_at || pr.closed_at || pr.updated_at || pr.created_at),
    itemNumber: pr.number,
    filesChanged: pr.changed_files || 0,
    additions: pr.additions || 0,
    deletions: pr.deletions || 0,
  });
}

export async function recordProblem(tenantId, repoFullName, issue) {
  if (issue.pull_request) return;
  const who = authorOf(issue);
  const state = issue.state === 'closed' ? 'closed' : 'open';
  await upsertItem(tenantId, {
    sourceKey: `problem:${repoFullName}:${issue.number}`,
    kind: 'problem',
    state,
    title: issue.title,
    ...who,
    assigneeLogin: issue.assignee?.login || '',
    assigneeName: issue.assignee?.login || '',
    repoFullName,
    number: issue.number,
    openedAt: issue.created_at ? new Date(issue.created_at) : null,
    updatedAtGh: issue.updated_at ? new Date(issue.updated_at) : new Date(),
    closedAt: issue.closed_at ? new Date(issue.closed_at) : null,
  });
  await upsertActivity(tenantId, {
    sourceKey: `problem-event:${repoFullName}:${issue.number}:${state}`,
    kind: state === 'closed' ? 'problem_closed' : 'problem_opened',
    ...who,
    repoFullName,
    title: issue.title,
    happenedAt: new Date(issue.closed_at || issue.updated_at || issue.created_at),
    itemNumber: issue.number,
  });
}

export async function recordReview(tenantId, repoFullName, review, number) {
  const who = authorOf(review);
  await upsertActivity(tenantId, {
    sourceKey: `review:${repoFullName}:${review.id}`,
    kind: 'review',
    ...who,
    repoFullName,
    title: review.body || 'Reviewed a change',
    happenedAt: new Date(review.submitted_at || Date.now()),
    itemNumber: number || null,
  });
}

export async function recordRelease(tenantId, repoFullName, release) {
  await upsertActivity(tenantId, {
    sourceKey: `release:${repoFullName}:${release.id}`,
    kind: 'release',
    personName: release.author?.login || '',
    personLogin: release.author?.login || '',
    avatarUrl: release.author?.avatar_url || '',
    repoFullName,
    title: release.name || release.tag_name || 'Update',
    happenedAt: new Date(release.published_at || release.created_at || Date.now()),
  });
  await GhRepo.updateOne(
    { tenantId, fullName: repoFullName },
    { $set: { latestRelease: release.name || release.tag_name || 'Latest update' } }
  );
}

export async function recordDeployment(tenantId, repoFullName, deployment, status) {
  const failed = status && ['failure', 'error'].includes(status.state);
  const ok = status && ['success'].includes(status.state);
  if (status && !failed && !ok) return;
  const env = deployment.environment || status?.environment || '';
  await upsertActivity(tenantId, {
    sourceKey: `deploy:${repoFullName}:${deployment.id}:${status?.id || 'created'}`,
    kind: failed ? 'deploy_failed' : 'deploy_ok',
    personName: deployment.creator?.login || '',
    personLogin: deployment.creator?.login || '',
    avatarUrl: deployment.creator?.avatar_url || '',
    repoFullName,
    title: env ? `Update to ${env}` : 'Deployment',
    environment: env,
    happenedAt: new Date(status?.created_at || deployment.created_at || Date.now()),
    critical: /prod/i.test(env),
  });
  await GhRepo.updateOne(
    { tenantId, fullName: repoFullName },
    { $set: { deployStatus: failed ? 'Deployment needs attention' : 'Live update completed' } }
  );
}

async function syncRepo(tenantId, token, settings, fullName) {
  const [owner, repo] = fullName.split('/');
  const cursor = settings.repoCursors?.[fullName];
  const since = cursor || null;
  const meta = await gh(token, `/repos/${owner}/${repo}`);
  const critical = settings.repositories.includes(fullName) && /prod|infra|api|backend|core/i.test(fullName);
  await GhRepo.updateOne(
    { tenantId, fullName },
    {
      $set: {
        tenantId,
        fullName,
        name: meta.name,
        owner: meta.owner?.login || owner,
        description: (meta.description || '').slice(0, 280),
        private: Boolean(meta.private),
        defaultArea: '',
        critical,
        pushedAt: meta.pushed_at ? new Date(meta.pushed_at) : null,
        disconnected: false,
      },
    },
    { upsert: true }
  );

  const repoDoc = await GhRepo.findOne({ tenantId, fullName });
  if (!repoDoc.languagesAt || Date.now() - new Date(repoDoc.languagesAt).getTime() > 86400000) {
    try {
      const languages = await gh(token, `/repos/${owner}/${repo}/languages`);
      repoDoc.languages = languages || {};
      repoDoc.languagesAt = new Date();
      await repoDoc.save();
    } catch {
      /* languages are optional */
    }
  }

  const commitQuery = since ? { since } : {};
  const commits = await ghPages(token, `/repos/${owner}/${repo}/commits`, commitQuery, { maxPages: since ? 3 : 8 });
  let newest = since ? new Date(since) : null;
  const detailBudget = since ? 15 : 25;
  let detailed = 0;
  for (const commit of commits) {
    let enriched = commit;
    if (detailed < detailBudget && commit.sha) {
      try {
        enriched = await gh(token, `/repos/${owner}/${repo}/commits/${commit.sha}`);
        detailed += 1;
      } catch {
        enriched = commit;
      }
    }
    const flags = await recordCommit(tenantId, fullName, enriched, {
      largeChangeLines: settings.largeChangeLines || 500,
      productionNames: settings.productionNames || [],
      critical,
    });
    const when = new Date(commit.commit?.author?.date || Date.now());
    if (!newest || when > newest) newest = when;
    if (flags?.large && settings.notifications?.largeChange) {
      await notifyAdmins(tenantId, {
        title: 'Large update',
        message: `${repoLabel(fullName)} received a large update.`,
        dedupeKey: `large:${fullName}:${dayKey(when)}`,
        severity: 'warn',
        link: '/engineering/repositories',
      });
    }
  }

  const pulls = await ghPages(
    token,
    `/repos/${owner}/${repo}/pulls`,
    { state: 'all', sort: 'updated', direction: 'desc' },
    { maxPages: since ? 2 : 4 }
  );
  for (const pr of pulls) {
    if (since && pr.updated_at && new Date(pr.updated_at) < new Date(since)) break;
    await recordChange(tenantId, fullName, pr);
    if (!since || new Date(pr.updated_at) >= new Date(since)) {
      try {
        const reviews = await ghPages(token, `/repos/${owner}/${repo}/pulls/${pr.number}/reviews`, {}, { maxPages: 1 });
        for (const review of reviews) {
          if (since && review.submitted_at && new Date(review.submitted_at) < new Date(since)) continue;
          await recordReview(tenantId, fullName, review, pr.number);
        }
      } catch {
        /* reviews can be unavailable */
      }
    }
  }

  const issues = await ghPages(
    token,
    `/repos/${owner}/${repo}/issues`,
    { state: 'all', sort: 'updated', direction: 'desc', since: since || undefined },
    { maxPages: since ? 2 : 4 }
  );
  for (const issue of issues) {
    if (since && issue.updated_at && new Date(issue.updated_at) < new Date(since)) continue;
    await recordProblem(tenantId, fullName, issue);
  }

  try {
    const releases = await ghPages(token, `/repos/${owner}/${repo}/releases`, {}, { maxPages: 1 });
    for (const release of releases) {
      if (since && release.published_at && new Date(release.published_at) < new Date(since)) continue;
      await recordRelease(tenantId, fullName, release);
    }
  } catch {
    /* releases optional */
  }

  try {
    const deployments = await ghPages(token, `/repos/${owner}/${repo}/deployments`, {}, { maxPages: 1 });
    for (const deployment of deployments) {
      if (since && deployment.created_at && new Date(deployment.created_at) < new Date(since)) continue;
      const statuses = await gh(token, `/repos/${owner}/${repo}/deployments/${deployment.id}/statuses`);
      const latest = Array.isArray(statuses) ? statuses[0] : null;
      await recordDeployment(tenantId, fullName, deployment, latest);
    }
  } catch {
    /* deployments optional */
  }

  let branchCount = 0;
  try {
    const branches = await gh(token, `/repos/${owner}/${repo}/branches`, { query: { per_page: 100 } });
    branchCount = Array.isArray(branches) ? branches.length : 0;
  } catch {
    branchCount = 0;
  }
  const openChanges = await GhItem.countDocuments({ tenantId, repoFullName: fullName, kind: 'change', state: 'open' });
  const openProblems = await GhItem.countDocuments({ tenantId, repoFullName: fullName, kind: 'problem', state: 'open' });
  await GhRepo.updateOne({ tenantId, fullName }, { $set: { openChanges, openProblems, branchCount } });

  return { cursor: (newest || new Date()).toISOString(), fetched: commits.length + pulls.length + issues.length };
}

async function syncDirectory(tenantId, token, settings) {
  let memberCount = 0;
  const teamNames = [];
  for (const org of settings.organizations || []) {
    try {
      const members = await ghPages(token, `/orgs/${org}/members`, {}, { maxPages: 3 });
      memberCount += members.length;
    } catch {
      /* membership may be private */
    }
    try {
      const teams = await ghPages(token, `/orgs/${org}/teams`, {}, { maxPages: 2 });
      for (const team of teams) {
        if (team.name) teamNames.push(team.name);
      }
    } catch {
      /* teams are optional */
    }
  }
  settings.memberCount = memberCount;
  settings.teamNames = [...new Set(teamNames)].slice(0, 40);
}

export async function syncTenant(tenantId, { reason = 'schedule' } = {}) {
  const key = String(tenantId);
  if (running.has(key)) return { skipped: true };
  running.add(key);
  const started = new Date();
  try {
    const settings = await GhSettings.findOne({ tenantId, singleton: 'default' }).select(
      '+tokenEnc +privateKeyEnc +webhookSecretEnc'
    );
    if (!settings || !settings.connected) return { skipped: true, reason: 'not_connected' };
    const token = await resolveToken(settings, decryptSecret);
    await syncDirectory(tenantId, token, settings);
    const selected = settings.repositories || [];
    if (!selected.length) {
      settings.lastSyncAt = new Date();
      settings.lastSyncStatus = 'idle';
      settings.lastSyncError = 'Choose at least one repository';
      await settings.save();
      return { ok: true, repos: 0 };
    }
    const cursors = { ...(settings.repoCursors || {}) };
    let fetched = 0;
    for (const fullName of selected) {
      try {
        const result = await syncRepo(tenantId, token, settings, fullName);
        cursors[fullName] = result.cursor;
        fetched += result.fetched;
        await GhSyncLog.create({
          tenantId,
          kind: reason,
          status: 'ok',
          message: `Updated ${repoLabel(fullName)}`,
          repoFullName: fullName,
          startedAt: started,
          finishedAt: new Date(),
          fetched: result.fetched,
        });
      } catch (err) {
        await GhSyncLog.create({
          tenantId,
          kind: reason,
          status: 'error',
          message: err.message,
          repoFullName: fullName,
          startedAt: started,
          finishedAt: new Date(),
        });
        if (err.status === 404 || err.status === 401) {
          await GhRepo.updateOne({ tenantId, fullName }, { $set: { disconnected: true } });
          if (settings.notifications?.disconnected) {
            await notifyAdmins(tenantId, {
              title: 'Repository disconnected',
              message: `${repoLabel(fullName)} could not be reached.`,
              dedupeKey: `disc:${fullName}:${dayKey(new Date())}`,
              severity: 'warn',
              link: '/engineering/settings',
            });
          }
        }
      }
    }
    settings.repoCursors = cursors;
    settings.initialSyncDone = true;
    settings.lastSyncAt = new Date();
    settings.lastSyncStatus = 'ok';
    settings.lastSyncError = '';
    settings.markModified('repoCursors');
    await settings.save();
    await scanNotices(tenantId, settings);
    cacheDelPrefix(`gh:${tenantId}:`);
    return { ok: true, fetched };
  } catch (err) {
    await GhSettings.updateOne(
      { tenantId, singleton: 'default' },
      { $set: { lastSyncAt: new Date(), lastSyncStatus: 'error', lastSyncError: err.message } }
    );
    await GhSyncLog.create({
      tenantId,
      kind: reason,
      status: 'error',
      message: err.message,
      startedAt: started,
      finishedAt: new Date(),
    });
    throw err;
  } finally {
    running.delete(key);
  }
}

async function scanNotices(tenantId, settings) {
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const recentPeople = await GhActivity.distinct('personLogin', { tenantId, happenedAt: { $gte: since }, personLogin: { $ne: '' } });
  const known = await GhActivity.distinct('personLogin', { tenantId, personLogin: { $ne: '' } });
  if (settings.notifications?.idleDay && known.length) {
    const idle = known.filter((login) => !recentPeople.includes(login));
    if (idle.length && known.length > 0 && recentPeople.length === 0) {
      await notifyAdmins(tenantId, {
        title: 'No activity for 1 day',
        message: 'Nobody recorded work in the last day.',
        dedupeKey: `idle:${dayKey(new Date())}`,
        severity: 'warn',
      });
    }
  }
  if (settings.notifications?.deployFailed) {
    const failed = await GhActivity.findOne({ tenantId, kind: 'deploy_failed', happenedAt: { $gte: since } }).sort({ happenedAt: -1 });
    if (failed) {
      await notifyAdmins(tenantId, {
        title: 'Deployment needs attention',
        message: failed.headline,
        dedupeKey: `deploy:${failed.sourceKey}`,
        severity: 'critical',
        link: '/engineering/timeline',
      });
    }
  }
  if (settings.notifications?.productionUpdated) {
    const prod = await GhActivity.findOne({
      tenantId,
      kind: 'update',
      critical: true,
      happenedAt: { $gte: new Date(Date.now() - 15 * 60 * 1000) },
    }).sort({ happenedAt: -1 });
    if (prod) {
      await notifyAdmins(tenantId, {
        title: 'Important project updated',
        message: prod.headline,
        dedupeKey: `prod:${prod.sourceKey}`,
        link: '/engineering/timeline',
      });
    }
  }
}

export async function listRemoteOrgs(settings) {
  const token = await resolveToken(settings, decryptSecret);
  const orgs = await ghPages(token, '/user/orgs', {}, { maxPages: 5 });
  return orgs.map((o) => ({ login: o.login, name: o.description || o.login, avatarUrl: o.avatar_url || '' }));
}

export async function listRemoteRepos(settings) {
  const token = await resolveToken(settings, decryptSecret);
  const names = settings.organizations?.length ? settings.organizations : [];
  const repos = [];
  if (!names.length) {
    const mine = await ghPages(token, '/user/repos', { sort: 'updated', affiliation: 'owner,organization_member' }, { maxPages: 3 });
    repos.push(...mine);
  } else {
    for (const org of names) {
      const rows = await ghPages(token, `/orgs/${org}/repos`, { sort: 'updated', type: 'all' }, { maxPages: 5 });
      repos.push(...rows);
    }
  }
  return repos.map((r) => ({
    fullName: r.full_name,
    name: r.name,
    owner: r.owner?.login || '',
    description: r.description || '',
    private: Boolean(r.private),
    updatedAt: r.pushed_at,
  }));
}

export async function applyWebhook(tenantId, event, payload) {
  const settings = await GhSettings.findOne({ tenantId, singleton: 'default' });
  if (!settings) return;
  const repoFullName = payload.repository?.full_name;
  if (repoFullName && settings.repositories?.length && !settings.repositories.includes(repoFullName)) return;
  const largeChangeLines = settings.largeChangeLines || 500;
  if (event === 'push' && repoFullName) {
    const area = String(payload.ref || '').split('/').pop();
    const production = (settings.productionNames || []).some((n) => n.toLowerCase() === String(area).toLowerCase());
    for (const commit of payload.commits || []) {
      await recordCommit(tenantId, repoFullName, {
        ...commit,
        _workArea: area,
        author: { login: commit.author?.username, name: commit.author?.name },
      }, {
        largeChangeLines,
        productionNames: settings.productionNames || [],
        critical: production,
      });
    }
    if (production && settings.notifications?.productionUpdated) {
      await notifyAdmins(tenantId, {
        title: 'Production work updated',
        message: `${repoLabel(repoFullName)} received a live-area update.`,
        dedupeKey: `push-prod:${payload.after || Date.now()}`,
        link: '/engineering/timeline',
      });
    }
  } else if (event === 'pull_request' && payload.pull_request) {
    await recordChange(tenantId, repoFullName, payload.pull_request);
  } else if (event === 'issues' && payload.issue) {
    await recordProblem(tenantId, repoFullName, payload.issue);
  } else if (event === 'pull_request_review' && payload.review) {
    await recordReview(tenantId, repoFullName, payload.review, payload.pull_request?.number);
  } else if (event === 'release' && payload.release) {
    await recordRelease(tenantId, repoFullName, payload.release);
  } else if ((event === 'deployment' || event === 'deployment_status') && payload.deployment) {
    await recordDeployment(tenantId, repoFullName, payload.deployment, payload.deployment_status);
    if (payload.deployment_status && ['failure', 'error'].includes(payload.deployment_status.state) && settings.notifications?.deployFailed) {
      await notifyAdmins(tenantId, {
        title: 'Deployment failed',
        message: `${repoLabel(repoFullName)} deployment did not complete.`,
        dedupeKey: `wh-deploy:${payload.deployment.id}:${payload.deployment_status.id}`,
        severity: 'critical',
      });
    }
  } else if (event === 'repository' && repoFullName) {
    await upsertActivity(tenantId, {
      sourceKey: `repo:${repoFullName}:${payload.action}:${Date.now()}`,
      kind: 'repo_connected',
      repoFullName,
      personLogin: payload.sender?.login || '',
      personName: payload.sender?.login || '',
      happenedAt: new Date(),
      title: payload.action || 'updated',
    });
  } else if ((event === 'member' || event === 'membership') && payload.member) {
    await upsertActivity(tenantId, {
      sourceKey: `member:${repoFullName}:${payload.member.login}:${payload.action}`,
      kind: 'member',
      personLogin: payload.member.login,
      personName: payload.member.login,
      avatarUrl: payload.member.avatar_url || '',
      repoFullName: repoFullName || payload.organization?.login || '',
      happenedAt: new Date(),
      title: 'Team membership',
    });
  }
  if (repoFullName) {
    const cursors = { ...(settings.repoCursors || {}) };
    cursors[repoFullName] = new Date().toISOString();
    settings.repoCursors = cursors;
    settings.markModified('repoCursors');
    settings.lastSyncAt = new Date();
    await settings.save();
  }
  await GhSyncLog.create({
    tenantId,
    kind: `webhook:${event}`,
    status: 'ok',
    message: `Instant update for ${event}`,
    repoFullName: repoFullName || '',
    startedAt: new Date(),
    finishedAt: new Date(),
    fetched: 1,
  });
  cacheDelPrefix(`gh:${tenantId}:`);
}

export { notifyAdmins };
