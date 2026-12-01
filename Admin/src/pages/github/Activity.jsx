import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

export default function Activity() {
  const { id } = useParams();
  const [state, setState] = useState({ loading: true, error: '', data: null });
  useEffect(() => {
    let live = true;
    githubApi.detail(id)
      .then((data) => { if (live) setState({ loading: false, error: '', data }); })
      .catch((err) => { if (live) setState({ loading: false, error: err.response?.data?.message || 'Could not load this update', data: null }); });
    return () => { live = false; };
  }, [id]);
  const row = state.data;
  return (
    <PageShell title="Update" description="What changed, in plain language.">
      {state.loading && <p className="text-[13px] text-muted">Loading…</p>}
      {state.error && <p className="text-[13px] text-red-600">{state.error}</p>}
      {row && (
        <article className="rounded border border-line bg-surface p-4 text-[13px]">
          <h2 className="text-[15px] font-semibold">{row.headline}</h2>
          <p className="mt-2 text-ink">{row.detail}</p>
          <p className="mt-3 text-muted">{row.person} · {row.project}</p>
          <p className="mt-1 text-muted">{row.when ? new Date(row.when).toLocaleString() : ''}</p>
          <p className="mt-3">Files touched {row.filesChanged}. Lines added {row.linesAdded}. Lines removed {row.linesRemoved}.</p>
        </article>
      )}
    </PageShell>
  );
}
