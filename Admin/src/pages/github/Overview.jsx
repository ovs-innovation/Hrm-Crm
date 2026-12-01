import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import Filters, { EmptyConnect, useEngFilters } from '../../features/github/components/Filters';
import { githubApi } from '../../features/github/services/githubApi';

const CARDS = [
  ['todaysWork', "Today's work"],
  ['developersWorking', 'Developers working'],
  ['repositories', 'Repositories'],
  ['commitsToday', 'Updates today'],
  ['pullRequestsOpen', 'Changes open'],
  ['mergedToday', 'Approved today'],
  ['issuesClosed', 'Issues closed'],
  ['buildFailures', 'Failed deployments'],
  ['deployments', 'Deployments'],
  ['averageProductivity', 'Average productivity'],
  ['topContributor', 'Top contributor'],
  ['inactiveDevelopers', 'Inactive developers'],
];

export default function Overview() {
  const { value, set, query } = useEngFilters();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    setLoading(true);
    githubApi.executive(query)
      .then((d) => { if (live) setData(d); })
      .catch((err) => toast.error(err.response?.data?.message || 'Could not load the overview'))
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [JSON.stringify(query)]);

  const cards = data?.cards || {};
  return (
    <PageShell title="Engineering overview" description="A plain-language view of who worked, what moved, and what needs attention.">
      <Filters value={value} onChange={set} />
      {loading && !data ? <p className="text-[13px] text-muted">Loading…</p> : (
        <div className="space-y-4">
          <EmptyConnect connected={data?.connected} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CARDS.map(([key, label]) => (
              <div key={key} className="rounded border border-line bg-surface p-3">
                <p className="text-[12px] text-muted">{label}</p>
                <p className="mt-1 text-[18px] font-semibold text-ink">{cards[key] ?? '—'}</p>
              </div>
            ))}
          </div>
          <div className="rounded border border-line bg-surface p-4">
            {(data?.sentences || []).map((line) => <p key={line} className="text-[13px] text-ink">{line}</p>)}
          </div>
          <div className="rounded border border-line bg-surface p-4">
            <h2 className="mb-3 text-[13px] font-semibold text-ink">Recent activity</h2>
            <ul className="space-y-2">
              {(data?.timeline || []).map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 text-[13px]">
                  <span className="text-ink">{item.headline}</span>
                  <Link to={`/engineering/timeline?focus=${item.id}`} className="shrink-0 text-[12px] text-muted">
                    {item.time ? new Date(item.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                  </Link>
                </li>
              ))}
              {!data?.timeline?.length && <li className="text-[13px] text-muted">No activity in this period.</li>}
            </ul>
          </div>
        </div>
      )}
    </PageShell>
  );
}
