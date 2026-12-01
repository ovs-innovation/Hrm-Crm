import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import PageShell from '../../components/PageShell';
import { githubApi } from '../../features/github/services/githubApi';

const empty = {
  authMode: 'pat',
  token: '',
  appId: '',
  installationId: '',
  privateKey: '',
  webhookSecret: '',
  organizations: [],
  repositories: [],
  syncIntervalMinutes: 5,
  largeChangeLines: 500,
  productionNames: 'main, master, production',
  notifications: {
    idleDay: true,
    criticalRepo: true,
    productionUpdated: true,
    deployFailed: true,
    largeChange: true,
    disconnected: true,
  },
  accountLinksText: '',
};

export default function Settings() {
  const [form, setForm] = useState(empty);
  const [meta, setMeta] = useState(null);
  const [orgChoices, setOrgChoices] = useState([]);
  const [repoChoices, setRepoChoices] = useState([]);
  const [logs, setLogs] = useState([]);
  const [locked, setLocked] = useState(false);

  const load = async () => {
    const data = await githubApi.settings();
    if (data.level && data.level !== 'executive') {
      setLocked(true);
      setMeta(data);
      return;
    }
    setMeta(data);
    setForm((prev) => ({
      ...prev,
      ...data,
      token: '',
      privateKey: '',
      webhookSecret: '',
      productionNames: (data.productionNames || []).join(', '),
      accountLinksText: (data.accountLinks || []).map((row) => `${row.email}, ${row.login}`).join('\n'),
    }));
  };

  useEffect(() => {
    load().catch((err) => toast.error(err.response?.data?.message || 'Could not load settings'));
  }, []);

  const save = async (event) => {
    event.preventDefault();
    try {
      const accountLinks = form.accountLinksText.split('\n').map((line) => {
        const [email, login, name] = line.split(',').map((x) => (x || '').trim());
        return { email, login, name };
      }).filter((row) => row.email && row.login);
      await githubApi.saveSettings({
        authMode: form.authMode,
        token: form.token,
        appId: form.appId,
        installationId: form.installationId,
        privateKey: form.privateKey,
        webhookSecret: form.webhookSecret,
        organizations: form.organizations,
        repositories: form.repositories,
        syncIntervalMinutes: Number(form.syncIntervalMinutes) || 5,
        largeChangeLines: Number(form.largeChangeLines) || 500,
        productionNames: String(form.productionNames).split(',').map((x) => x.trim()).filter(Boolean),
        notifications: form.notifications,
        accountLinks,
      });
      toast.success('Saved');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save');
    }
  };

  const toggle = (key, value) => {
    setForm((prev) => {
      const has = prev[key].includes(value);
      return { ...prev, [key]: has ? prev[key].filter((x) => x !== value) : [...prev[key], value] };
    });
  };

  if (locked) {
    return (
      <PageShell title="Engineering settings">
        <p className="text-[13px] text-muted">Only an owner or admin can connect GitHub. Status: {meta?.connected ? 'connected' : 'not connected'}.</p>
      </PageShell>
    );
  }

  return (
    <PageShell title="Engineering settings" description="Connect organizations, choose repositories, and decide what should notify you. Tokens stay on the server.">
      <form onSubmit={save} className="max-w-3xl space-y-4">
        <p className="text-[12px] text-muted">
          {meta?.connected ? 'Connected' : 'Not connected'}
          {meta?.tokenLast4 ? ` · token ending ${meta.tokenLast4}` : ''}
          {meta?.lastSyncAt ? ` · last sync ${new Date(meta.lastSyncAt).toLocaleString()} (${meta.lastSyncStatus})` : ''}
        </p>
        {meta?.lastSyncError && <p className="text-[12px] text-red-600">{meta.lastSyncError}</p>}
        <label className="block text-[13px]">Connection
          <select value={form.authMode} onChange={(e) => setForm({ ...form, authMode: e.target.value })} className="mt-1 h-9 w-full rounded border border-line px-2">
            <option value="pat">Personal access token</option>
            <option value="app">GitHub App</option>
          </select>
        </label>
        {form.authMode === 'pat' ? (
          <label className="block text-[13px]">Token
            <input type="password" value={form.token} autoComplete="off" placeholder={meta?.hasToken ? 'Saved. Enter a new token to replace it.' : 'Paste token'} onChange={(e) => setForm({ ...form, token: e.target.value })} className="mt-1 h-9 w-full rounded border border-line px-2" />
          </label>
        ) : (
          <>
            <label className="block text-[13px]">App ID
              <input value={form.appId || ''} onChange={(e) => setForm({ ...form, appId: e.target.value })} className="mt-1 h-9 w-full rounded border border-line px-2" />
            </label>
            <label className="block text-[13px]">Installation ID
              <input value={form.installationId || ''} onChange={(e) => setForm({ ...form, installationId: e.target.value })} className="mt-1 h-9 w-full rounded border border-line px-2" />
            </label>
            <label className="block text-[13px]">Private key
              <textarea value={form.privateKey} placeholder={meta?.hasPrivateKey ? 'A key is already saved' : 'Paste PEM'} onChange={(e) => setForm({ ...form, privateKey: e.target.value })} className="mt-1 h-28 w-full rounded border border-line p-2 font-mono text-[12px]" />
            </label>
          </>
        )}
        <label className="block text-[13px]">Webhook secret
          <input type="password" value={form.webhookSecret} placeholder={meta?.webhookSecretLast4 ? `Saved · ${meta.webhookSecretLast4}` : 'Shared secret'} onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })} className="mt-1 h-9 w-full rounded border border-line px-2" />
        </label>
        <p className="text-[12px] text-muted">Webhook URL: /api/github/webhooks. Events: push, pull request, issue, review, release, deployment, repository, member.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-outline h-8 px-3 text-[12px]" onClick={async () => {
            try { setOrgChoices(await githubApi.orgs()); } catch (err) { toast.error(err.response?.data?.message || 'Could not list organizations'); }
          }}>Load organizations</button>
          <button type="button" className="btn-outline h-8 px-3 text-[12px]" onClick={async () => {
            try { setRepoChoices(await githubApi.remoteRepos()); } catch (err) { toast.error(err.response?.data?.message || 'Could not list repositories'); }
          }}>Load repositories</button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {orgChoices.map((org) => (
            <label key={org.login} className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={form.organizations.includes(org.login)} onChange={() => toggle('organizations', org.login)} />
              {org.login}
            </label>
          ))}
        </div>
        <div className="grid max-h-64 gap-2 overflow-auto sm:grid-cols-2">
          {repoChoices.map((repo) => (
            <label key={repo.fullName} className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={form.repositories.includes(repo.fullName)} onChange={() => toggle('repositories', repo.fullName)} />
              {repo.fullName}
            </label>
          ))}
        </div>
        <label className="block text-[13px]">Sync interval (minutes, minimum 5)
          <input type="number" min="5" value={form.syncIntervalMinutes} onChange={(e) => setForm({ ...form, syncIntervalMinutes: e.target.value })} className="mt-1 h-9 w-32 rounded border border-line px-2" />
        </label>
        <label className="block text-[13px]">Large change threshold (lines)
          <input type="number" min="50" value={form.largeChangeLines} onChange={(e) => setForm({ ...form, largeChangeLines: e.target.value })} className="mt-1 h-9 w-32 rounded border border-line px-2" />
        </label>
        <label className="block text-[13px]">Important areas (comma separated names)
          <input value={form.productionNames} onChange={(e) => setForm({ ...form, productionNames: e.target.value })} className="mt-1 h-9 w-full rounded border border-line px-2" />
        </label>
        <fieldset className="grid gap-1 text-[13px]">
          <legend className="mb-1 font-medium">Notifications</legend>
          {Object.entries({
            idleDay: 'No activity for a day',
            criticalRepo: 'Important repository changed',
            productionUpdated: 'Production area updated',
            deployFailed: 'Deployment failed',
            largeChange: 'Large update',
            disconnected: 'Repository disconnected',
          }).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(form.notifications?.[key])} onChange={(e) => setForm({ ...form, notifications: { ...form.notifications, [key]: e.target.checked } })} />
              {label}
            </label>
          ))}
        </fieldset>
        <label className="block text-[13px]">Link staff email to GitHub login (one per line: email, login)
          <textarea value={form.accountLinksText} onChange={(e) => setForm({ ...form, accountLinksText: e.target.value })} className="mt-1 h-24 w-full rounded border border-line p-2 text-[12px]" />
        </label>
        <div className="flex gap-2">
          <button type="submit" className="btn-outline h-9 px-3 text-[13px]">Save</button>
          <button type="button" className="btn-outline h-9 px-3 text-[13px]" onClick={async () => {
            try {
              const result = await githubApi.test();
              toast.success(`Connected as ${result.account}`);
              await load();
            } catch (err) { toast.error(err.response?.data?.message || 'Connection failed'); }
          }}>Test connection</button>
          <button type="button" className="btn-outline h-9 px-3 text-[13px]" onClick={async () => {
            try {
              await githubApi.sync();
              toast.success('Sync finished');
              setLogs(await githubApi.syncLogs());
              await load();
            } catch (err) { toast.error(err.response?.data?.message || 'Sync failed'); }
          }}>Sync now</button>
          <button type="button" className="btn-outline h-9 px-3 text-[13px]" onClick={() => githubApi.syncLogs().then(setLogs).catch(() => toast.error('Could not load sync history'))}>Sync history</button>
        </div>
        <ul className="space-y-1 text-[12px] text-muted">
          {logs.map((row) => <li key={row.id}>{row.status}: {row.message}</li>)}
        </ul>
      </form>
    </PageShell>
  );
}
