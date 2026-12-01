import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

export default function Feed() {
  const [items, setItems] = useState([]);
  const load = () => githubApi.feed().then(setItems).catch((err) => toast.error(err.response?.data?.message || 'Could not load the work feed'));
  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, []);
  return (
    <PageShell
      title="Work feed"
      description="Engineering, deployments, infrastructure, and incidents on one timeline. This view reads saved records. It does not call GitHub."
      actions={<button type="button" className="btn-outline h-8 px-3 text-[12px]" onClick={load}>Refresh</button>}
    >
      <ol className="space-y-3">
        {items.map((item, index) => (
          <li key={`${item.at}-${index}`} className="flex gap-4 text-[13px]">
            <span className="w-16 shrink-0 text-muted">{item.clock}</span>
            <span className="text-ink">{item.text}</span>
          </li>
        ))}
      </ol>
      {!items.length && <p className="text-[13px] text-muted">Nothing recorded in the last two days.</p>}
    </PageShell>
  );
}
