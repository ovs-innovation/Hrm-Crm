import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

export default function Search() {
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [data, setData] = useState(null);
  const run = async (event) => {
    event.preventDefault();
    try {
      setData(await githubApi.search({ q, type }));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Search failed');
    }
  };
  return (
    <PageShell title="Search" description="Find a developer, repository, project, issue, or change.">
      <form onSubmit={run} className="mb-4 flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-9 min-w-[220px] rounded border border-line px-3 text-[13px]" />
        <select value={type} onChange={(e) => setType(e.target.value)} className="h-9 rounded border border-line px-2 text-[13px]">
          <option value="all">Everything</option>
          <option value="developer">Developer</option>
          <option value="repository">Repository</option>
          <option value="project">Project</option>
          <option value="issue">Issue</option>
          <option value="pr">Change</option>
          <option value="date">Activity</option>
        </select>
        <button type="submit" className="btn-outline h-9 px-3 text-[13px]">Search</button>
      </form>
      {data && (
        <div className="space-y-3 text-[13px]">
          {data.people?.map((p) => <p key={p.login}><Link to={`/engineering/people/${encodeURIComponent(p.login)}`}>{p.name}</Link></p>)}
          {data.repositories?.map((r) => <p key={r.fullName}>{r.name}</p>)}
          {data.items?.map((item) => <p key={`${item.kind}-${item.title}`}>{item.kind}: {item.title} · {item.state}</p>)}
          {data.activity?.map((row) => <p key={row.id}>{row.headline}</p>)}
          {!data.people?.length && !data.repositories?.length && !data.items?.length && !data.activity?.length && <p className="text-muted">No matches.</p>}
        </div>
      )}
    </PageShell>
  );
}
