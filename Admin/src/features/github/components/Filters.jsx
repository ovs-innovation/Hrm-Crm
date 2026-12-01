import { useSearchParams } from 'react-router-dom';

const RANGES = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['week', 'This week'],
  ['month', 'This month'],
];

export function useEngFilters() {
  const [params, setParams] = useSearchParams();
  const value = {
    range: params.get('range') || 'today',
    from: params.get('from') || '',
    to: params.get('to') || '',
    developer: params.get('developer') || '',
    repo: params.get('repo') || '',
    project: params.get('project') || '',
  };
  const set = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([key, val]) => {
      if (!val) next.delete(key);
      else next.set(key, val);
    });
    if (patch.range && patch.range !== 'custom') {
      next.delete('from');
      next.delete('to');
    }
    setParams(next, { replace: true });
  };
  const query = {
    range: value.from && value.to ? undefined : value.range,
    from: value.from,
    to: value.to,
    developer: value.developer,
    repo: value.repo,
    project: value.project,
  };
  return { value, set, query };
}

export default function Filters({ value, onChange }) {
  return (
    <div className="mb-4 flex flex-wrap items-end gap-2">
      {RANGES.map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange({ range: id, from: '', to: '' })}
          className={`h-8 rounded border px-3 text-[12px] ${value.range === id && !value.from ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink'}`}
        >
          {label}
        </button>
      ))}
      <label className="text-[12px] text-muted">
        From
        <input type="date" value={value.from} onChange={(e) => onChange({ range: 'custom', from: e.target.value })} className="ml-1 h-8 rounded border border-line bg-surface px-2 text-ink" />
      </label>
      <label className="text-[12px] text-muted">
        To
        <input type="date" value={value.to} onChange={(e) => onChange({ range: 'custom', to: e.target.value })} className="ml-1 h-8 rounded border border-line bg-surface px-2 text-ink" />
      </label>
      <input
        placeholder="Developer"
        value={value.developer}
        onChange={(e) => onChange({ developer: e.target.value })}
        className="h-8 rounded border border-line bg-surface px-2 text-[12px]"
      />
      <input
        placeholder="Repository"
        value={value.repo}
        onChange={(e) => onChange({ repo: e.target.value })}
        className="h-8 rounded border border-line bg-surface px-2 text-[12px]"
      />
      <input
        placeholder="Project"
        value={value.project}
        onChange={(e) => onChange({ project: e.target.value })}
        className="h-8 rounded border border-line bg-surface px-2 text-[12px]"
      />
    </div>
  );
}

export function EmptyConnect({ connected }) {
  if (connected !== false) return null;
  return (
    <p className="rounded border border-line bg-surface p-4 text-[13px] text-muted">
      GitHub is not connected yet. An owner can connect an organization from Engineering settings. Dashboards stay empty until the first sync finishes.
    </p>
  );
}
