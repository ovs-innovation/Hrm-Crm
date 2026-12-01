import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

export default function Notices() {
  const [data, setData] = useState({ items: [] });
  const load = () => githubApi.notices().then(setData).catch((err) => toast.error(err.response?.data?.message || 'Could not load notices'));
  useEffect(() => { load(); }, []);
  return (
    <PageShell title="Notices" description="Quiet days, failed deployments, large updates, and disconnected repositories.">
      <ul className="space-y-2">
        {data.items.map((item) => (
          <li key={item.id} className="rounded border border-line bg-surface p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[13px] font-medium text-ink">{item.title}</p>
                <p className="text-[12px] text-muted">{item.message}</p>
                <p className="mt-1 text-[11px] text-muted">{new Date(item.createdAt).toLocaleString()}</p>
              </div>
              {!item.read && (
                <button type="button" className="text-[12px] text-ink" onClick={() => githubApi.readNotice(item.id).then(load)}>Mark read</button>
              )}
            </div>
          </li>
        ))}
        {!data.items.length && <li className="text-[13px] text-muted">No notices.</li>}
      </ul>
    </PageShell>
  );
}
