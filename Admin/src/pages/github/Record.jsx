import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

export default function Record() {
  const [params] = useSearchParams();
  const name = params.get('name') || '';
  const [state, setState] = useState({ loading: true, error: '', data: null });
  useEffect(() => {
    let live = true;
    if (!name) {
      setState({ loading: false, error: '', data: null });
      return undefined;
    }
    setState({ loading: true, error: '', data: null });
    githubApi.record(name)
      .then((data) => { if (live) setState({ loading: false, error: '', data }); })
      .catch((err) => { if (live) setState({ loading: false, error: err.response?.data?.message || 'Could not load this project', data: null }); });
    return () => { live = false; };
  }, [name]);
  return (
    <PageShell title={state.data?.name || 'Project'} description="Health, open work, and the latest business updates.">
      {state.loading && <p className="text-[13px] text-muted">Loading…</p>}
      {state.error && <p className="text-[13px] text-red-600">{state.error}</p>}
      {!state.loading && !state.error && !state.data && <p className="text-[13px] text-muted">Choose a project from Project health or Repositories.</p>}
      {state.data && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card label="Health" value={`${state.data.health}%`} />
            <Card label="Status" value={state.data.status} />
            <Card label="Developers" value={state.data.developers} />
            <Card label="Open bugs" value={state.data.openBugs} />
            <Card label="Pending reviews" value={state.data.pendingReviews} />
            <Card label="Deployments" value={state.data.deployments} />
            <Card label="Owner" value={state.data.owner || '—'} />
            <Card label="Workstreams" value={state.data.workstreams} />
          </div>
          <p className="text-[13px] text-ink">{state.data.description || state.data.deployStatus}</p>
          <ul className="space-y-2">
            {state.data.recent.map((item) => (
              <li key={item.id} className="text-[13px]">
                <Link to={`/engineering/activity/${item.id}`} className="text-ink">{item.headline}</Link>
              </li>
            ))}
            {!state.data.recent.length && <li className="text-[13px] text-muted">No recent work.</li>}
          </ul>
        </div>
      )}
    </PageShell>
  );
}

function Card({ label, value }) {
  return (
    <div className="rounded border border-line bg-surface p-3">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="text-[16px] font-semibold text-ink">{value}</p>
    </div>
  );
}
