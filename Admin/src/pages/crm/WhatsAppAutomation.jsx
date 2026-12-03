import { useEffect, useState } from 'react';
import { FiDownload, FiPlus, FiTrash2 } from 'react-icons/fi';
import PageShell from '../../components/PageShell';
import Modal from '../../components/Modal';
import api from '../../services/api';

const TABS = [
  { id: 'chat', label: 'Chat' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'history', label: 'Chat history' },
  { id: 'leads', label: 'Leads' },
  { id: 'keywords', label: 'Keywords' },
  { id: 'flow', label: 'Flow' },
  { id: 'settings', label: 'Settings' },
];

const DAYS = [
  { id: 0, label: 'Sun' },
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
];

const emptyKeyword = { keyword: '', replyMessage: '', priority: 0, enabled: true };

export default function WhatsAppAutomation() {
  const [tab, setTab] = useState('chat');

  return (
    <PageShell
      title="WhatsApp Automation"
      description="Predefined replies, lead capture, and conversation steps for WhatsApp"
    >
      <div className="mb-4 flex flex-wrap gap-1 border-b border-line">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3 py-2 text-[13px] ${tab === item.id ? 'border-b-2 border-ink font-medium text-ink' : 'text-muted'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'chat' && <Chat />}
      {tab === 'dashboard' && <Dashboard />}
      {tab === 'history' && <History />}
      {tab === 'leads' && <Leads />}
      {tab === 'keywords' && <Keywords />}
      {tab === 'flow' && <Flow />}
      {tab === 'settings' && <Settings />}
    </PageShell>
  );
}

function Chat() {
  const [rows, setRows] = useState([]);
  const [phone, setPhone] = useState('');
  const [active, setActive] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const load = async () => {
    const res = await api.get('/whatsapp-automation/messages');
    setRows(res.data || []);
  };

  useEffect(() => {
    load().catch(() => setError('Could not load chats'));
    const timer = setInterval(() => load().catch(() => {}), 5000);
    return () => clearInterval(timer);
  }, []);

  const threads = [...rows].reverse().reduce((acc, row) => {
    if (!acc.includes(row.phone)) acc.push(row.phone);
    return acc;
  }, []);
  const selected = active || threads[0] || '';
  const thread = rows.filter((row) => row.phone === selected).slice().reverse();

  const openNumber = (event) => {
    event.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 8) {
      setError('Enter the number with country code, for example 9198XXXXXX');
      return;
    }
    setError('');
    setActive(`+${digits}`);
    setPhone('');
  };

  const send = async (event) => {
    event.preventDefault();
    if (!selected || !text.trim()) return;
    setSending(true);
    setError('');
    try {
      await api.post('/whatsapp-automation/messages', { phone: selected, text: text.trim() });
      setText('');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'WhatsApp did not accept the message');
      await load();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid min-h-[520px] overflow-hidden rounded border border-line bg-surface md:grid-cols-[240px_1fr]">
      <div className="border-b border-line md:border-b-0 md:border-r">
        <form onSubmit={openNumber} className="flex gap-1 border-b border-line p-2">
          <input className="app-input h-8 min-w-0 flex-1 text-[12px]" placeholder="91XXXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <button type="submit" className="btn-primary h-8 px-2 text-[12px]">Open</button>
        </form>
        <div className="max-h-[460px] overflow-y-auto">
          {selected && !threads.includes(selected) && (
            <button type="button" onClick={() => setActive(selected)} className="block w-full bg-soft px-3 py-2 text-left text-[13px] text-ink">{selected}</button>
          )}
          {threads.map((number) => (
            <button key={number} type="button" onClick={() => setActive(number)} className={`block w-full px-3 py-2 text-left text-[13px] ${number === selected ? 'bg-soft font-medium text-ink' : 'text-muted'}`}>
              {number}
            </button>
          ))}
          {threads.length === 0 && !selected && <p className="px-3 py-6 text-[12px] text-muted">No chats yet. Open a number to send the first message.</p>}
        </div>
      </div>
      <div className="flex min-h-[420px] flex-col">
        <div className="border-b border-line px-4 py-2 text-[13px] font-medium text-ink">{selected || 'Select a chat'}</div>
        <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
          {thread.map((row) => (
            <div key={row._id} className={`max-w-[80%] whitespace-pre-wrap rounded px-3 py-2 text-[13px] ${row.direction === 'outbound' ? 'ml-auto bg-soft text-ink' : 'bg-surface text-ink ring-1 ring-line'}`}>
              <p>{row.body}</p>
              <p className="mt-1 text-[11px] text-muted">{new Date(row.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {row.status}</p>
            </div>
          ))}
          {selected && thread.length === 0 && <p className="text-[13px] text-muted">No messages with this number yet.</p>}
        </div>
        <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
          <input className="app-input h-9 flex-1 text-[13px]" placeholder={selected ? 'Write a reply' : 'Open a number first'} value={text} onChange={(e) => setText(e.target.value)} disabled={!selected || sending} />
          <button type="submit" className="btn-primary h-9 px-3 text-[13px]" disabled={!selected || sending || !text.trim()}>{sending ? 'Sending' : 'Send'}</button>
        </form>
        {error && <p className="px-3 pb-3 text-[12px] text-danger">{error}</p>}
      </div>
    </div>
  );
}

function Dashboard() {
  const [stats, setStats] = useState(null);
  useEffect(() => {
    api.get('/whatsapp-automation/dashboard').then((res) => setStats(res.data)).catch(() => setStats(null));
  }, []);
  const cards = [
    ['Today’s leads', stats?.todayLeads],
    ['Qualified leads', stats?.qualifiedLeads],
    ['Pending replies', stats?.pendingReplies],
    ['Total conversations', stats?.totalConversations],
    ['Conversion rate', stats ? `${stats.conversionRate}%` : '—'],
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map(([label, value]) => (
        <div key={label} className="rounded border border-line bg-surface px-4 py-3">
          <p className="text-[12px] text-muted">{label}</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{value ?? '—'}</p>
        </div>
      ))}
    </div>
  );
}

function Settings() {
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    api.get('/whatsapp-automation/settings').then((res) => setForm(res.data));
  }, []);

  if (!form) return <p className="text-[13px] text-muted">Loading…</p>;

  const save = async (e) => {
    e.preventDefault();
    setMessage('');
    try {
      const res = await api.put('/whatsapp-automation/settings', {
        enabled: form.enabled,
        companyName: form.companyName,
        welcomeMessage: form.welcomeMessage,
        fallbackMessage: form.fallbackMessage,
        outsideHoursMessage: form.outsideHoursMessage,
        businessHours: form.businessHours,
        typingDelaySec: Number(form.typingDelaySec),
        autoQualify: form.autoQualify,
      });
      setForm(res.data);
      setMessage('Saved');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not save');
    }
  };

  const hours = form.businessHours || {};
  const toggleDay = (id) => {
    const days = hours.days || [];
    const next = days.includes(id) ? days.filter((d) => d !== id) : [...days, id];
    setForm({ ...form, businessHours: { ...hours, days: next } });
  };

  return (
    <form onSubmit={save} className="max-w-2xl space-y-3">
      <label className="flex items-center gap-2 text-[13px] text-ink">
        <input type="checkbox" checked={!!form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
        Enable automation
      </label>
      <Field label="Company name" value={form.companyName} onChange={(v) => setForm({ ...form, companyName: v })} />
      <Area label="Welcome message" value={form.welcomeMessage} onChange={(v) => setForm({ ...form, welcomeMessage: v })} />
      <Area label="Fallback message" value={form.fallbackMessage} onChange={(v) => setForm({ ...form, fallbackMessage: v })} />
      <div className="rounded border border-line p-3">
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={!!hours.enabled} onChange={(e) => setForm({ ...form, businessHours: { ...hours, enabled: e.target.checked } })} />
          Limit replies to business hours
        </label>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Field label="Start" value={hours.start || '10:00'} onChange={(v) => setForm({ ...form, businessHours: { ...hours, start: v } })} />
          <Field label="End" value={hours.end || '19:00'} onChange={(v) => setForm({ ...form, businessHours: { ...hours, end: v } })} />
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {DAYS.map((day) => (
            <button key={day.id} type="button" onClick={() => toggleDay(day.id)} className={`rounded border px-2 py-1 text-xs ${(hours.days || []).includes(day.id) ? 'border-ink bg-soft text-ink' : 'border-line text-muted'}`}>
              {day.label}
            </button>
          ))}
        </div>
      </div>
      <Area label="Outside business hours message" value={form.outsideHoursMessage} onChange={(v) => setForm({ ...form, outsideHoursMessage: v })} />
      <Field label="Typing delay (seconds)" type="number" value={form.typingDelaySec} onChange={(v) => setForm({ ...form, typingDelaySec: v })} />
      <label className="flex items-center gap-2 text-[13px] text-ink">
        <input type="checkbox" checked={!!form.autoQualify} onChange={(e) => setForm({ ...form, autoQualify: e.target.checked })} />
        Mark lead as qualified automatically
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" className="btn-primary h-8 px-3 text-[13px]">Save settings</button>
        {message && <span className="text-[13px] text-muted">{message}</span>}
      </div>
    </form>
  );
}

function Keywords() {
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyKeyword);
  const [editing, setEditing] = useState(null);

  const load = () => api.get('/whatsapp-automation/keywords').then((res) => setRows(res.data));
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    const payload = { ...form, priority: Number(form.priority) || 0 };
    if (editing) await api.put(`/whatsapp-automation/keywords/${editing}`, payload);
    else await api.post('/whatsapp-automation/keywords', payload);
    setOpen(false);
    setEditing(null);
    setForm(emptyKeyword);
    load();
  };

  const toggle = async (row) => {
    await api.put(`/whatsapp-automation/keywords/${row._id}`, { ...row, enabled: !row.enabled });
    load();
  };

  return (
    <div>
      <div className="mb-3 flex justify-end">
        <button type="button" className="btn-primary inline-flex h-8 items-center gap-1.5 px-3 text-[13px]" onClick={() => { setEditing(null); setForm(emptyKeyword); setOpen(true); }}>
          <FiPlus className="h-3.5 w-3.5" /> Keyword
        </button>
      </div>
      <Table
        headers={['Keyword', 'Reply', 'Priority', 'Enabled', '']}
        rows={rows}
        empty="No keywords yet."
        render={(row) => (
          <tr key={row._id} className="border-b border-line last:border-0">
            <td className="px-4 py-3 font-medium text-ink">{row.keyword}</td>
            <td className="max-w-md whitespace-pre-wrap px-4 py-3 text-muted">{row.replyMessage}</td>
            <td className="px-4 py-3 text-muted">{row.priority}</td>
            <td className="px-4 py-3">
              <button type="button" className="text-[13px] text-ink underline" onClick={() => toggle(row)}>{row.enabled ? 'On' : 'Off'}</button>
            </td>
            <td className="px-4 py-3 text-right">
              <button type="button" className="mr-2 text-[13px] text-muted" onClick={() => { setEditing(row._id); setForm(row); setOpen(true); }}>Edit</button>
              <button type="button" className="text-muted hover:text-danger" onClick={async () => { await api.delete(`/whatsapp-automation/keywords/${row._id}`); load(); }}><FiTrash2 className="inline h-3.5 w-3.5" /></button>
            </td>
          </tr>
        )}
      />
      <Modal isOpen={open} onClose={() => setOpen(false)} title={editing ? 'Edit keyword' : 'New keyword'}>
        <form onSubmit={submit} className="space-y-3">
          <Field label="Keyword" value={form.keyword} onChange={(v) => setForm({ ...form, keyword: v })} />
          <Area label="Reply message" value={form.replyMessage} onChange={(v) => setForm({ ...form, replyMessage: v })} />
          <Field label="Priority" type="number" value={form.priority} onChange={(v) => setForm({ ...form, priority: v })} />
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={form.enabled !== false} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> Enabled</label>
          <button type="submit" className="btn-primary h-8 px-3 text-[13px]">Save</button>
        </form>
      </Modal>
    </div>
  );
}

function Flow() {
  const [flow, setFlow] = useState(null);
  const [message, setMessage] = useState('');
  useEffect(() => { api.get('/whatsapp-automation/flow').then((res) => setFlow(res.data)); }, []);
  if (!flow) return <p className="text-[13px] text-muted">Loading…</p>;

  const updateStep = (index, patch) => {
    const steps = flow.steps.map((step, i) => (i === index ? { ...step, ...patch } : step));
    setFlow({ ...flow, steps });
  };

  const save = async () => {
    setMessage('');
    try {
      const res = await api.put('/whatsapp-automation/flow', flow);
      setFlow(res.data);
      setMessage('Saved');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not save');
    }
  };

  return (
    <div className="max-w-2xl space-y-3">
      {flow.steps.map((step, index) => (
        <div key={`${step.key}-${index}`} className="rounded border border-line bg-surface p-3">
          <p className="mb-2 text-[12px] text-muted">Step {index + 1}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Label" value={step.label} onChange={(v) => updateStep(index, { label: v })} />
            <Field label="Saves to" value={step.field} onChange={(v) => updateStep(index, { field: v })} />
          </div>
          <div className="mt-2">
            <Area label="Question" value={step.prompt} onChange={(v) => updateStep(index, { prompt: v })} />
          </div>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <button type="button" className="btn-primary h-8 px-3 text-[13px]" onClick={save}>Save flow</button>
        {message && <span className="text-[13px] text-muted">{message}</span>}
      </div>
    </div>
  );
}

function Leads() {
  const [rows, setRows] = useState([]);
  const [filters, setFilters] = useState({ phone: '', requirement: '', from: '', to: '' });

  const load = async (next = filters) => {
    const res = await api.get('/whatsapp-automation/leads', { params: next });
    setRows(res.data);
  };
  useEffect(() => { load(); }, []);

  const exportCsv = async () => {
    const res = await api.get('/whatsapp-automation/leads/export', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'whatsapp-leads.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <Field label="Phone" value={filters.phone} onChange={(v) => setFilters({ ...filters, phone: v })} />
        <Field label="Requirement" value={filters.requirement} onChange={(v) => setFilters({ ...filters, requirement: v })} />
        <Field label="From" type="date" value={filters.from} onChange={(v) => setFilters({ ...filters, from: v })} />
        <Field label="To" type="date" value={filters.to} onChange={(v) => setFilters({ ...filters, to: v })} />
        <button type="button" className="btn-primary h-9 px-3 text-[13px]" onClick={() => load(filters)}>Search</button>
        <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded border border-line px-3 text-[13px]" onClick={exportCsv}><FiDownload /> Export CSV</button>
      </div>
      <Table
        headers={['Name', 'Phone', 'Business', 'Requirement', 'Budget', 'Timeline', 'City', 'Status', 'Assigned', '']}
        rows={rows}
        empty="No WhatsApp leads yet."
        render={(row) => (
          <tr key={row._id} className="border-b border-line last:border-0">
            <td className="px-3 py-2 text-ink">{row.name || '—'}</td>
            <td className="px-3 py-2 text-muted">{row.phone}</td>
            <td className="px-3 py-2 text-muted">{row.business || '—'}</td>
            <td className="px-3 py-2 text-muted">{row.requirement || '—'}</td>
            <td className="px-3 py-2 text-muted">{row.budget || '—'}</td>
            <td className="px-3 py-2 text-muted">{row.timeline || '—'}</td>
            <td className="px-3 py-2 text-muted">{row.city || '—'}</td>
            <td className="px-3 py-2 text-muted">{row.status}</td>
            <td className="px-3 py-2">
              <input
                className="app-input h-8 w-28 text-[12px]"
                defaultValue={row.assignedTo || ''}
                onBlur={async (e) => {
                  if (e.target.value !== (row.assignedTo || '')) {
                    await api.patch(`/whatsapp-automation/leads/${row._id}/assign`, { assignedTo: e.target.value });
                  }
                }}
              />
            </td>
            <td className="px-3 py-2 text-right">
              <button type="button" className="text-muted hover:text-danger" onClick={async () => { await api.delete(`/whatsapp-automation/leads/${row._id}`); load(); }}><FiTrash2 className="h-3.5 w-3.5" /></button>
            </td>
          </tr>
        )}
      />
    </div>
  );
}

function History() {
  const [phone, setPhone] = useState('');
  const [rows, setRows] = useState([]);
  const load = async (value = phone) => {
    const res = await api.get('/whatsapp-automation/messages', { params: value ? { phone: value } : {} });
    setRows(res.data);
  };
  useEffect(() => { load(''); }, []);

  const grouped = rows.reduce((acc, row) => {
    const key = row.phone;
    acc[key] = acc[key] || [];
    acc[key].push(row);
    return acc;
  }, {});

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <Field label="Search by number" value={phone} onChange={setPhone} />
        <button type="button" className="btn-primary h-9 px-3 text-[13px]" onClick={() => load(phone)}>Search</button>
      </div>
      {Object.keys(grouped).length === 0 && <p className="text-[13px] text-muted">No messages yet.</p>}
      <div className="space-y-4">
        {Object.entries(grouped).map(([number, messages]) => (
          <div key={number} className="overflow-hidden rounded border border-line bg-surface">
            <div className="flex items-center justify-between border-b border-line px-4 py-2">
              <p className="text-[13px] font-medium text-ink">{number}</p>
              <button
                type="button"
                className="text-[12px] text-muted hover:text-danger"
                onClick={async () => {
                  await api.delete(`/whatsapp-automation/conversations/${encodeURIComponent(number)}`);
                  load(phone);
                }}
              >
                Delete conversation
              </button>
            </div>
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-line bg-soft text-muted">
                  <th className="px-4 py-2 font-medium">Time</th>
                  <th className="px-4 py-2 font-medium">Customer message</th>
                  <th className="px-4 py-2 font-medium">System reply</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {[...messages].reverse().filter((m) => m.direction === 'inbound').map((inbound) => {
                  const reply = messages.find((m) => m.direction === 'outbound' && new Date(m.createdAt) >= new Date(inbound.createdAt));
                  return (
                    <tr key={inbound._id} className="border-b border-line last:border-0">
                      <td className="px-4 py-2 text-muted">{new Date(inbound.createdAt).toLocaleString('en-IN')}</td>
                      <td className="whitespace-pre-wrap px-4 py-2 text-ink">{inbound.body}</td>
                      <td className="whitespace-pre-wrap px-4 py-2 text-muted">{reply?.body || '—'}</td>
                      <td className="px-4 py-2 text-muted">{inbound.status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}

function Table({ headers, rows, empty, render }) {
  return (
    <div className="overflow-x-auto rounded border border-line bg-surface">
      <table className="w-full min-w-[720px] text-left text-[13px]">
        <thead>
          <tr className="border-b border-line bg-soft text-muted">
            {headers.map((header) => <th key={header} className="px-4 py-2.5 font-medium">{header}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={headers.length} className="px-4 py-10 text-center text-muted">{empty}</td></tr>
          ) : rows.map(render)}
        </tbody>
      </table>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text' }) {
  return (
    <label className="block text-[13px]">
      <span className="app-label mb-1 block">{label}</span>
      <input className="app-input h-9 w-full text-[13px]" type={type} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Area({ label, value, onChange }) {
  return (
    <label className="block text-[13px]">
      <span className="app-label mb-1 block">{label}</span>
      <textarea className="app-input min-h-24 w-full py-2 text-[13px]" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
