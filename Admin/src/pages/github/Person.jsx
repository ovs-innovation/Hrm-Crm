import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

function Block({ title, rows }) {
  return (
    <div className="rounded border border-line bg-surface p-4">
      <h2 className="mb-2 text-[13px] font-semibold text-ink">{title}</h2>
      <ul className="space-y-1">
        {(rows || []).slice(0, 12).map((row) => (
          <li key={row.id} className="text-[13px] text-ink">{row.headline}</li>
        ))}
        {!rows?.length && <li className="text-[12px] text-muted">Nothing recorded.</li>}
      </ul>
    </div>
  );
}

function Count({ label, pack }) {
  return (
    <div className="rounded border border-line bg-surface p-3 text-[12px] text-ink">
      <p className="font-medium">{label}</p>
      <p>Updates {pack?.updates || 0}</p>
      <p>Changes {pack?.changes || 0}</p>
      <p>Reviews {pack?.reviews || 0}</p>
      <p>Fixes {pack?.fixes || 0}</p>
    </div>
  );
}

export default function Person() {
  const { login } = useParams();
  const [data, setData] = useState(null);
  useEffect(() => {
    githubApi.person(login).then(setData).catch((err) => toast.error(err.response?.data?.message || 'Could not load this person'));
  }, [login]);
  if (!data) return <PageShell title="Developer"><p className="text-[13px] text-muted">Loading…</p></PageShell>;
  const max = Math.max(1, ...data.graph.map((g) => g.count));
  return (
    <PageShell title={data.person.name} description={`${data.person.role} · about ${data.averageDaily} updates on a typical active day`}>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          {data.person.photo ? <img src={data.person.photo} alt="" className="h-12 w-12 rounded-full" /> : null}
          <p className="text-[13px] text-muted">Repositories: {data.repositories.join(', ') || '—'}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Count label="Today" pack={data.today} />
          <Count label="This week" pack={data.week} />
          <Count label="This month" pack={data.month} />
        </div>
        <div className="rounded border border-line bg-surface p-4">
          <h2 className="mb-2 text-[13px] font-semibold text-ink">Contribution</h2>
          <div className="flex items-end gap-px overflow-x-auto">
            {data.graph.map((g) => (
              <div key={g.date} title={`${g.date}: ${g.count}`} className="w-1.5 bg-emerald-600" style={{ height: `${Math.max(2, (g.count / max) * 48)}px`, opacity: g.count ? 1 : 0.2 }} />
            ))}
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded border border-line bg-surface p-4">
            <h2 className="mb-2 text-[13px] font-semibold">Top languages</h2>
            {data.topLanguages.map((l) => <p key={l.name} className="text-[13px]">{l.name}</p>)}
            {!data.topLanguages.length && <p className="text-[12px] text-muted">Not synced yet.</p>}
          </div>
          <div className="rounded border border-line bg-surface p-4">
            <h2 className="mb-2 text-[13px] font-semibold">Top projects</h2>
            {data.topProjects.map((p) => <p key={p.name} className="text-[13px]">{p.name} · {p.count} updates</p>)}
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Block title="Update history" rows={data.commits} />
          <Block title="Change history" rows={data.pullRequests} />
          <Block title="Issue history" rows={data.issues} />
          <Block title="Review history" rows={data.reviews} />
          <Block title="Deployment history" rows={data.deployments} />
        </div>
      </div>
    </PageShell>
  );
}
