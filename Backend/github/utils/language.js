/** Business wording. Summaries never include hashes, branch ids, or diff text. */

const firstName = (name, login) => {
  const n = String(name || login || 'A teammate').trim();
  return n.split(/\s+/)[0];
};

const repoLabel = (fullName) => {
  const s = String(fullName || 'a project');
  const parts = s.split('/');
  return parts[parts.length - 1] || s;
};

const cleanTitle = (text) => {
  let s = String(text || '').split('\n')[0].trim();
  s = s.replace(/\b[0-9a-f]{7,40}\b/gi, '').replace(/\s+/g, ' ').trim();
  if (!s) return 'an update';
  return s.length > 140 ? `${s.slice(0, 137)}…` : s;
};

export const personLabel = (name, login) => String(name || login || 'Teammate');

export const describeActivity = ({ kind, personName, personLogin, repoFullName, title, environment }) => {
  const who = firstName(personName, personLogin);
  const project = repoLabel(repoFullName);
  const subject = cleanTitle(title);
  switch (kind) {
    case 'work_started':
      return `${who} started work`;
    case 'update':
      return `${who} updated ${project}`;
    case 'change_opened':
      return `${who} opened a change on ${project}`;
    case 'change_merged':
      return `${who} approved changes on ${project}`;
    case 'problem_opened':
      return `${who} reported an issue on ${project}`;
    case 'problem_closed':
      return `${who} fixed an issue on ${project}`;
    case 'review':
      return `${who} reviewed work on ${project}`;
    case 'release':
      return `${project} published an update`;
    case 'deploy_ok':
      return environment
        ? `${project} went live on ${environment}`
        : `Production deployment completed successfully`;
    case 'deploy_failed':
      return `${project} deployment did not complete`;
    case 'repo_connected':
      return `${project} was connected`;
    case 'member':
      return `${who} joined ${project}`;
    default:
      return subject ? `${who}: ${subject}` : `${who} worked on ${project}`;
  }
};

export const workPhrase = (kind, title) => {
  const subject = cleanTitle(title);
  if (kind === 'problem_closed' || kind === 'change_merged') return { verb: 'Completed', subject };
  if (kind === 'problem_opened') return { verb: 'Reported', subject };
  if (kind === 'change_opened') return { verb: 'Started', subject };
  if (kind === 'review') return { verb: 'Reviewed', subject };
  if (kind === 'deploy_ok') return { verb: 'Released', subject: subject === 'an update' ? 'a live update' : subject };
  if (kind === 'deploy_failed') return { verb: 'Needs attention', subject };
  return { verb: 'Improved', subject };
};

export const healthLabel = (score) => {
  if (score >= 80) return 'Healthy';
  if (score >= 55) return 'Needs attention';
  return 'At risk';
};

export const productivitySentence = (name, score) =>
  `${personLabel(name)} completed work scored at ${score} today.`;

export { repoLabel, cleanTitle, firstName };
