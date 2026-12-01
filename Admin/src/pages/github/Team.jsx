import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import Filters, { useEngFilters } from '../../features/github/components/Filters';
import { githubApi } from '../../features/github/services/githubApi';

const tone = {
  Working: 'text-emerald-700',
  Idle: 'text-muted',
  Leave: 'text-sky-700',
  Blocked: 'text-red-600',
};

export default function Team() {
  const { value, set, query } = useEngFilters();
  const [rows, setRows] = useState([]);
  useEffect(() => {
    githubApi.team(query).then((d) => setRows(d.developers || [])).catch((err) => toast.error(err.response?.data?.message || 'Could not load the team'));
  }, [JSON.stringify(query)]);
  return (
    <PageShell title="Work done" description="What each person finished. Counts stay in the background. The list is the work.">
      <Filters value={value} onChange={set} />
      {!rows.length && <p className="text-[13px] text-muted">No developer activity for this filter.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((person) => (
          <Link key={person.login} to={`/engineering/people/${encodeURIComponent(person.login)}`} className="rounded border border-line bg-surface p-4">
            <div className="flex items-center gap-3">
              {person.photo ? <img src={person.photo} alt="" className="h-10 w-10 rounded-full" /> : <div className="h-10 w-10 rounded-full bg-line" />}
              <div>
                <p className="text-[14px] font-semibold text-ink">{person.name}</p>
                <p className="text-[12px] text-muted">{person.role}</p>
              </div>
              <span className={`ml-auto text-[12px] font-medium ${tone[person.status] || ''}`}>{person.status}</span>
            </div>
            <p className="mt-3 text-[12px] text-muted">{person.projects.join(', ') || 'No project tagged'}</p>
            <ul className="mt-3 space-y-1 text-[13px] text-ink">
              {(person.work?.done || []).map((line) => <li key={line.text}>Done · {line.text}</li>)}
              {(person.work?.review || []).map((line) => <li key={line.text} className="text-amber-700">In review · {line.text}</li>)}
              {!person.work?.done?.length && !person.work?.review?.length && <li className="text-muted">No finished work described for this period.</li>}
            </ul>
            <p className="mt-3 text-[12px] text-muted">
              {person.work?.featuresCompleted || 0} features completed · {person.work?.inReview || 0} in review · contribution {person.productivity}/100
            </p>
          </Link>
        ))}
      </div>
    </PageShell>
  );
}
