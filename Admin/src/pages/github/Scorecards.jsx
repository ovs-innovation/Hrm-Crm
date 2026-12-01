import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

export default function Scorecards() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [data, setData] = useState(null);
  useEffect(() => {
    githubApi.scorecards(month).then(setData).catch((err) => toast.error(err.response?.data?.message || 'Could not load scorecards'));
  }, [month]);
  return (
    <PageShell title="Employee scorecards" description="Monthly contribution for appraisal. Finished work, reviews, and releases count. Raw update volume is only a small signal. Attendance comes from HR records when the name matches.">
      <label className="mb-4 block text-[12px] text-muted">
        Month
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="ml-2 h-8 rounded border border-line px-2" />
      </label>
      <div className="grid gap-3 md:grid-cols-2">
        {(data?.cards || []).map((card) => (
          <article key={card.login} className="rounded border border-line bg-surface p-4">
            <h2 className="text-[15px] font-semibold">{card.name}</h2>
            <div className="mt-3 grid grid-cols-2 gap-y-1 text-[13px]">
              <p>Projects {card.projects}</p>
              <p>Features completed {card.featuresCompleted}</p>
              <p>Bug fixes {card.bugFixes}</p>
              <p>Reviews {card.reviews}</p>
              <p>Deployments {card.deployments}</p>
              <p>Average activity {card.averageActivity}</p>
              <p>Attendance {card.attendance == null ? 'Not in HR records' : `${card.attendance}%`}</p>
              <p>Overall contribution {card.overall}/10</p>
            </div>
          </article>
        ))}
        {data && !data.cards.length && <p className="text-[13px] text-muted">No work recorded for this month.</p>}
      </div>
    </PageShell>
  );
}
