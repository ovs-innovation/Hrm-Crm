import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import Filters, { useEngFilters } from '../../features/github/components/Filters';
import { githubApi } from '../../features/github/services/githubApi';

function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <div key={row.label || row.name}>
          <div className="mb-1 flex justify-between text-[12px] text-muted"><span>{row.label || row.name}</span><span>{row.value}</span></div>
          <div className="h-2 rounded bg-line"><div className="h-2 rounded bg-ink" style={{ width: `${(row.value / max) * 100}%` }} /></div>
        </div>
      ))}
      {!rows.length && <p className="text-[12px] text-muted">No data.</p>}
    </div>
  );
}

export default function Productivity() {
  const { value, set, query } = useEngFilters();
  const [grain, setGrain] = useState('day');
  const [data, setData] = useState(null);
  useEffect(() => {
    githubApi.productivity({ ...query, grain }).then(setData).catch((err) => toast.error(err.response?.data?.message || 'Could not load productivity'));
  }, [JSON.stringify(query), grain]);
  return (
    <PageShell title="Team productivity" description={data?.sentence || 'Compare daily, weekly, and monthly output.'}>
      <Filters value={value} onChange={set} />
      <div className="mb-3 flex gap-2">
        {['day', 'week', 'month'].map((g) => (
          <button key={g} type="button" onClick={() => setGrain(g)} className={`h-8 rounded border px-3 text-[12px] ${grain === g ? 'border-ink bg-ink text-white' : 'border-line'}`}>{g}</button>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded border border-line bg-surface p-4"><h2 className="mb-3 text-[13px] font-semibold">Activity</h2><Bars rows={data?.series || []} /></section>
        <section className="rounded border border-line bg-surface p-4">
          <p className="text-[13px]">Most active: {data?.mostActive?.name || '—'}</p>
          <p className="text-[13px]">Least active: {data?.leastActive?.name || '—'}</p>
          <p className="mt-2 text-[13px]">Average workload: {data?.averageWorkload ?? '—'} updates per person</p>
        </section>
        <section className="rounded border border-line bg-surface p-4"><h2 className="mb-3 text-[13px] font-semibold">Repository activity</h2><Bars rows={data?.repositories || []} /></section>
        <section className="rounded border border-line bg-surface p-4"><h2 className="mb-3 text-[13px] font-semibold">Project activity</h2><Bars rows={data?.projects || []} /></section>
      </div>
    </PageShell>
  );
}
