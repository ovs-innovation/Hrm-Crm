import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

export default function Projects() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    githubApi.projectHealth().then(setRows).catch((err) => toast.error(err.response?.data?.message || 'Could not load project health'));
  }, []);
  return (
    <PageShell title="Project health" description="Each repository is shown as a project a founder can read.">
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((project) => (
          <article key={project.fullName} className="rounded border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold">
                <Link to={`/engineering/project?name=${encodeURIComponent(project.fullName)}`}>{project.name}</Link>
              </h2>
              <span className="text-[12px]">{project.status}</span>
            </div>
            <p className="mt-2 text-[22px] font-semibold">{project.health}%</p>
            <div className="mt-2 h-2 rounded bg-line"><div className="h-2 rounded bg-ink" style={{ width: `${project.health}%` }} /></div>
            <div className="mt-3 grid grid-cols-2 gap-1 text-[13px]">
              <p>Developers {project.developers}</p>
              <p>Open bugs {project.openBugs}</p>
              <p>Pending reviews {project.pendingReviews}</p>
              <p>Deployments {project.deployments}</p>
              <p className="col-span-2">Last update {project.lastUpdate ? new Date(project.lastUpdate).toLocaleString() : '—'}</p>
            </div>
          </article>
        ))}
        {!rows.length && <p className="text-[13px] text-muted">No projects synced yet.</p>}
      </div>
    </PageShell>
  );
}
