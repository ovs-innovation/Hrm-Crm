import { useState } from 'react';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import Filters, { useEngFilters } from '../../features/github/components/Filters';
import { githubApi } from '../../features/github/services/githubApi';

const KINDS = [
  ['daily', 'pdf', 'Daily PDF'],
  ['weekly', 'pdf', 'Weekly PDF'],
  ['monthly', 'pdf', 'Monthly PDF'],
  ['developer', 'pdf', 'Developer PDF'],
  ['repository', 'pdf', 'Repository PDF'],
  ['project', 'pdf', 'Project PDF'],
  ['daily', 'csv', 'Daily CSV'],
  ['weekly', 'csv', 'Weekly CSV'],
  ['monthly', 'csv', 'Monthly CSV'],
  ['developer', 'csv', 'Developer CSV'],
  ['repository', 'csv', 'Repository CSV'],
  ['project', 'csv', 'Project CSV'],
];

export default function Reports() {
  const { value, set, query } = useEngFilters();
  const [busy, setBusy] = useState('');
  const download = async (kind, format) => {
    const key = `${kind}-${format}`;
    setBusy(key);
    try {
      const blob = await githubApi.downloadReport(kind, { ...query, format: format === 'csv' ? 'csv' : undefined });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `engineering-${kind}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not build the report');
    } finally {
      setBusy('');
    }
  };
  return (
    <PageShell title="Reports" description="Download a PDF or spreadsheet for the period and filters you picked.">
      <Filters value={value} onChange={set} />
      <div className="flex flex-wrap gap-2">
        {KINDS.map(([id, format, label]) => (
          <button key={`${id}-${format}`} type="button" disabled={busy === `${id}-${format}`} onClick={() => download(id, format)} className="btn-outline h-9 px-3 text-[13px]">
            {busy === `${id}-${format}` ? 'Preparing…' : label}
          </button>
        ))}
      </div>
    </PageShell>
  );
}
