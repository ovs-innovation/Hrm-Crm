import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

function Stat({ label, value }) {
  return (
    <div className="rounded border border-line bg-surface p-3">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="text-[18px] font-semibold text-ink">{value ?? '—'}</p>
    </div>
  );
}

export default function Summary() {
  const [data, setData] = useState(null);
  useEffect(() => {
    githubApi.briefing().then(setData).catch((err) => toast.error(err.response?.data?.message || 'Could not load the summary'));
  }, []);
  const today = data?.todaySoFar;
  const night = data?.nightly;
  const week = data?.weekly;
  return (
    <PageShell title="Daily summary" description="Saved every night at 8:00 PM IST. This page also shows how today is going so far. The weekly note is saved Monday at 8:00 AM.">
      {!data ? <p className="text-[13px] text-muted">Loading…</p> : (
        <div className="space-y-6">
          <section>
            <h2 className="mb-2 text-[13px] font-semibold">Today so far</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Developers who worked" value={today.developersWorked} />
              <Stat label="Updates completed" value={today.updatesCompleted} />
              <Stat label="Bugs fixed" value={today.bugsFixed} />
              <Stat label="Features completed" value={today.featuresCompleted} />
              <Stat label="Deployments completed" value={today.deploymentsCompleted} />
              <Stat label="Production issues resolved" value={today.productionIssuesResolved} />
              <Stat label="Most active project" value={today.mostActiveProject} />
              <Stat label="Top contributor" value={today.topContributor} />
              <Stat label="Pending reviews" value={today.pendingReviews} />
              <Stat label="Blocked tasks" value={today.blockedTasks} />
            </div>
          </section>
          <section>
            <h2 className="mb-2 text-[13px] font-semibold">Last 8:00 PM summary {night?.day ? `· ${night.day}` : ''}</h2>
            {night ? <p className="text-[13px] text-ink">{night.developersWorked} developers worked. {night.featuresCompleted} features completed. {night.bugsFixed} bugs fixed. {night.deploymentsCompleted} deployments. Top project {night.mostActiveProject}. Top contributor {night.topContributor}.</p> : <p className="text-[13px] text-muted">The first nightly summary is written at 8:00 PM IST after GitHub is connected.</p>}
          </section>
          <section>
            <h2 className="mb-2 text-[13px] font-semibold">This month {data?.monthly?.day ? `· ${data.monthly.day}` : ''}</h2>
            {data?.monthly ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Developers" value={data.monthly.developersWorked} />
                <Stat label="Features completed" value={data.monthly.featuresCompleted} />
                <Stat label="Bugs fixed" value={data.monthly.bugsFixed} />
                <Stat label="Deployments" value={data.monthly.deploymentsCompleted} />
              </div>
            ) : <p className="text-[13px] text-muted">The monthly summary is saved on the first morning of each month.</p>}
          </section>
          <section>
            <h2 className="mb-2 text-[13px] font-semibold">Last week</h2>
            <div className="space-y-3">
              {(week?.projects || []).map((project) => (
                <article key={project.name} className="rounded border border-line bg-surface p-4 text-[13px]">
                  <h3 className="font-semibold">{project.name}</h3>
                  <p>Completed {project.featuresCompleted} features</p>
                  <p>Fixed {project.bugsFixed} bugs</p>
                  <p>Deployment success {project.deploymentSuccess == null ? 'No deployments' : `${project.deploymentSuccess}%`}</p>
                  <p>{project.criticalIncidents ? `${project.criticalIncidents} critical incidents` : 'No critical incident'}</p>
                  <p>Average team activity {project.teamActivity}%</p>
                </article>
              ))}
              {!week?.projects?.length && <p className="text-[13px] text-muted">No project work in the last 7 days.</p>}
            </div>
          </section>
        </div>
      )}
    </PageShell>
  );
}
