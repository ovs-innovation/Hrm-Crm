import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

export default function Repositories() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    githubApi.repositories().then(setRows).catch((err) => toast.error(err.response?.data?.message || 'Could not load repositories'));
  }, []);
  return (
    <PageShell title="Repositories" description="Health, ownership, and recent business activity for each connected repository.">
      <div className="space-y-3">
        {rows.map((repo) => (
          <article key={repo.id} className="rounded border border-line bg-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-semibold text-ink">
                  <Link to={`/engineering/repository?name=${encodeURIComponent(repo.fullName)}`}>{repo.name}</Link>
                </h2>
                <p className="text-[12px] text-muted">{repo.description || repo.fullName}</p>
              </div>
              <span className="text-[12px] font-medium text-ink">{repo.health}</span>
            </div>
            <div className="mt-3 grid gap-2 text-[12px] text-ink sm:grid-cols-3">
              <p>Owner {repo.owner || '—'}</p>
              <p>Last update {repo.lastUpdate ? new Date(repo.lastUpdate).toLocaleString() : '—'}</p>
              <p>Contributors {repo.contributors}</p>
              <p>Open changes {repo.openPullRequests}</p>
              <p>Approved changes {repo.mergedPullRequests}</p>
              <p>Open issues {repo.openIssues}</p>
              <p>Deployment {repo.deployStatus}</p>
              <p>Latest release {repo.latestRelease}</p>
            </div>
            <ul className="mt-3 space-y-1">
              {repo.recent.map((item) => <li key={item.id} className="text-[12px] text-muted">{item.headline}</li>)}
            </ul>
          </article>
        ))}
        {!rows.length && <p className="text-[13px] text-muted">No repositories synced yet.</p>}
      </div>
    </PageShell>
  );
}
