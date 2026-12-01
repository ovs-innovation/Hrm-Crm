import PDFDocument from 'pdfkit';
import { executive, team, repositories, projects, dailySummary, rangeFromQuery } from './dashboardService.js';

function writeLines(doc, lines) {
  for (const line of lines) doc.fontSize(11).text(line, { paragraphGap: 4 });
}

export async function buildReport(tenantId, kind, query, scope) {
  const range = rangeFromQuery(query.range ? query : { ...query, range: kind === 'monthly' ? 'month' : kind === 'weekly' ? 'week' : 'today' });
  const q = { ...query, from: range.from.toISOString(), to: range.to.toISOString() };
  const doc = new PDFDocument({ margin: 48 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const titles = {
    daily: 'Daily engineering report',
    weekly: 'Weekly engineering report',
    monthly: 'Monthly engineering report',
    developer: 'Developer report',
    repository: 'Repository report',
    project: 'Project report',
  };
  doc.fontSize(18).text(titles[kind] || 'Engineering report');
  doc.moveDown(0.4);
  doc.fontSize(10).fillColor('#555').text(`Period: ${range.from.toDateString()} to ${range.to.toDateString()}`);
  doc.fillColor('#000').moveDown();

  if (kind === 'repository') {
    const repos = await repositories(tenantId);
    for (const repo of repos) {
      doc.fontSize(13).text(repo.name);
      writeLines(doc, [
        `Health: ${repo.health}`,
        `Owner: ${repo.owner || '—'}`,
        `Open changes: ${repo.openPullRequests}`,
        `Open issues: ${repo.openIssues}`,
        `Deployment: ${repo.deployStatus}`,
      ]);
      doc.moveDown();
    }
  } else if (kind === 'project') {
    const list = await projects(tenantId, q);
    for (const project of list) {
      doc.fontSize(13).text(project.name);
      writeLines(doc, [
        `Progress: ${project.progress}%`,
        `Completed: ${project.featuresCompleted}`,
        `In progress: ${project.featuresInProgress}`,
        `Pending: ${project.pendingWork}`,
        `Fixes: ${project.bugFixes}`,
        `Deployment: ${project.deploymentStatus}`,
      ]);
      doc.moveDown();
    }
  } else if (kind === 'developer') {
    const board = await team(tenantId, q, scope);
    for (const person of board.developers) {
      doc.fontSize(13).text(person.name);
      writeLines(doc, [
        `Status: ${person.status}`,
        `Hours active: ${person.hoursActive}`,
        `Updates: ${person.commits}`,
        `Changes: ${person.pullRequests}`,
        `Reviews: ${person.reviews}`,
        `Issues closed: ${person.issuesClosed}`,
        `Productivity: ${person.productivity}`,
      ]);
      doc.moveDown();
    }
  } else {
    const dash = await executive(tenantId, q, scope);
    const summary = await dailySummary(tenantId, q, scope);
    const cards = dash.cards;
    writeLines(doc, [
      `Developers working: ${cards.developersWorking}`,
      `Updates: ${cards.commitsToday}`,
      `Open changes: ${cards.pullRequestsOpen}`,
      `Approved changes: ${cards.mergedToday}`,
      `Issues closed: ${cards.issuesClosed}`,
      `Deployments: ${cards.deployments}`,
      `Average productivity: ${cards.averageProductivity}`,
      `Top contributor: ${cards.topContributor}`,
    ]);
    doc.moveDown();
    for (const block of summary.summaries) {
      doc.fontSize(12).text(block.name);
      doc.fontSize(11).text(block.text);
      doc.moveDown(0.5);
    }
  }

  doc.end();
  const buffer = await done;
  return { buffer, filename: `engineering-${kind}.pdf`, contentType: 'application/pdf' };
}

function csvEscape(value) {
  const text = String(value ?? '');
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export async function buildCsv(tenantId, kind, query, scope) {
  const range = rangeFromQuery(query.range ? query : { ...query, range: kind === 'monthly' ? 'month' : kind === 'weekly' ? 'week' : 'today' });
  const q = { ...query, from: range.from.toISOString(), to: range.to.toISOString() };
  const lines = [['Section', 'Name', 'Detail']];
  if (kind === 'repository') {
    for (const repo of await repositories(tenantId)) {
      lines.push(['Repository', repo.name, `${repo.health}; open issues ${repo.openIssues}; ${repo.deployStatus}`]);
    }
  } else if (kind === 'project') {
    for (const project of await projects(tenantId, q)) {
      lines.push(['Project', project.name, `${project.progress}% complete; ${project.featuresCompleted} finished; ${project.pendingWork} pending`]);
    }
  } else if (kind === 'developer') {
    const board = await team(tenantId, q, scope);
    for (const person of board.developers) {
      lines.push(['Developer', person.name, `${person.status}; features ${person.work?.featuresCompleted || 0}; reviews ${person.reviews}; contribution ${person.productivity}`]);
    }
  } else {
    const dash = await executive(tenantId, q, scope);
    const cards = dash.cards;
    lines.push(['Summary', 'Developers working', cards.developersWorking]);
    lines.push(['Summary', 'Updates', cards.commitsToday]);
    lines.push(['Summary', 'Issues closed', cards.issuesClosed]);
    lines.push(['Summary', 'Deployments', cards.deployments]);
    lines.push(['Summary', 'Top contributor', cards.topContributor]);
  }
  const buffer = Buffer.from(lines.map((row) => row.map(csvEscape).join(',')).join('\n'), 'utf8');
  return { buffer, filename: `engineering-${kind}.csv`, contentType: 'text/csv' };
}
