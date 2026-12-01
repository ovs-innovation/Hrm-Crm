import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import Filters, { useEngFilters } from '../../features/github/components/Filters';
import { githubApi } from '../../features/github/services/githubApi';

export default function Timeline() {
  const { value, set, query } = useEngFilters();
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0 });
  const [detail, setDetail] = useState(null);
  useEffect(() => { setPage(1); }, [JSON.stringify(query)]);
  useEffect(() => {
    githubApi.timeline({ ...query, page, limit: 30 }).then(setData).catch((err) => toast.error(err.response?.data?.message || 'Could not load the timeline'));
  }, [JSON.stringify(query), page]);
  return (
    <PageShell title="Timeline" description="What happened, in the order it happened.">
      <Filters value={value} onChange={set} />
      <ol className="space-y-3 border-l border-line pl-4">
        {data.items.map((item) => (
          <li key={item.id}>
            <button type="button" className="text-left" onClick={() => githubApi.detail(item.id).then(setDetail).catch(() => toast.error('Could not open details'))}>
              <p className="text-[12px] text-muted">{item.clock}</p>
              <p className="text-[13px] text-ink">{item.headline}</p>
            </button>
          </li>
        ))}
      </ol>
      {!data.items.length && <p className="text-[13px] text-muted">No events in this period.</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" className="btn-outline h-8 px-3 text-[12px]" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
        <button type="button" className="btn-outline h-8 px-3 text-[12px]" disabled={page * 30 >= data.total} onClick={() => setPage((p) => p + 1)}>Next</button>
      </div>
      {detail && (
        <div className="mt-4 rounded border border-line bg-surface p-4 text-[13px]">
          <p className="font-medium">{detail.headline}</p>
          <p className="mt-1 text-muted">{detail.detail}</p>
          <p className="mt-2">Files touched {detail.filesChanged}. Lines added {detail.linesAdded}. Lines removed {detail.linesRemoved}.</p>
          <button type="button" className="mt-2 text-[12px] text-muted" onClick={() => setDetail(null)}>Close details</button>
        </div>
      )}
    </PageShell>
  );
}
