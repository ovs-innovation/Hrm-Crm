import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

export default function People() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    githubApi.people().then(setRows).catch((err) => toast.error(err.response?.data?.message || 'Could not load people'));
  }, []);
  return (
    <PageShell title="People" description="Everyone who has recorded work in the connected repositories.">
      <div className="grid gap-2">
        {rows.map((person) => (
          <Link key={person.login} to={`/engineering/people/${encodeURIComponent(person.login)}`} className="flex items-center gap-3 rounded border border-line bg-surface p-3">
            {person.photo ? <img src={person.photo} alt="" className="h-8 w-8 rounded-full" /> : <div className="h-8 w-8 rounded-full bg-line" />}
            <div>
              <p className="text-[13px] font-medium text-ink">{person.name}</p>
              <p className="text-[12px] text-muted">Last active {person.lastActive ? new Date(person.lastActive).toLocaleString() : '—'}</p>
            </div>
          </Link>
        ))}
        {!rows.length && <p className="text-[13px] text-muted">No people yet.</p>}
      </div>
    </PageShell>
  );
}
