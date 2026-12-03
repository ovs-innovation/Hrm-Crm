export const DEFAULT_FALLBACK = `Hi 👋 Thanks for contacting Vastora Tech.

Please tell us what service you're looking for.

• Website
• Mobile App
• CRM
• Digital Marketing
• Other

Our team will assist you shortly.`;

export const DEFAULT_KEYWORDS = [
  {
    keyword: 'website',
    priority: 10,
    enabled: true,
    replyMessage: `Hi 👋 Thanks for contacting Vastora Tech.
Please share:
• Business Name
• Website Type
• Budget`,
  },
  {
    keyword: 'app',
    priority: 10,
    enabled: true,
    replyMessage: `Great 😊 Please share:
• Android / iOS / Both
• Brief Requirement
• Budget`,
  },
  {
    keyword: 'crm',
    priority: 10,
    enabled: true,
    replyMessage: 'Sure.\nPlease tell us about your business and number of employees.',
  },
  {
    keyword: 'pricing',
    priority: 5,
    enabled: true,
    replyMessage: 'Our pricing depends on your requirement.\nPlease tell us your project details.',
  },
];

export const DEFAULT_STEPS = [
  { key: 'business', label: 'Business name', field: 'business', prompt: 'What is your business name?' },
  { key: 'requirement', label: 'Requirement', field: 'requirement', prompt: 'Please describe your requirement.' },
  { key: 'budget', label: 'Budget', field: 'budget', prompt: 'What budget do you have in mind?' },
  { key: 'timeline', label: 'Timeline', field: 'timeline', prompt: 'What is your expected timeline?' },
  { key: 'city', label: 'City', field: 'city', prompt: 'Which city are you based in?' },
  { key: 'finish', label: 'Finish', field: '', prompt: 'Thank you. Our team will assist you shortly.' },
];

export function normalizePhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return '';
  return `+${digits}`;
}

export function isWithinBusinessHours(hours, now = new Date()) {
  if (!hours?.enabled) return true;
  const days = Array.isArray(hours.days) && hours.days.length ? hours.days : [1, 2, 3, 4, 5, 6];
  let weekday = now.getDay();
  let minutes = now.getHours() * 60 + now.getMinutes();
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: hours.timezone || 'Asia/Kolkata',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const dayIndex = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(map.weekday);
    if (dayIndex >= 0) weekday = dayIndex;
    minutes = Number(map.hour) * 60 + Number(map.minute);
  } catch {
    /* use server local time */
  }
  if (!days.map(Number).includes(weekday)) return false;
  const [sh, sm] = String(hours.start || '10:00').split(':').map((n) => Number(n) || 0);
  const [eh, em] = String(hours.end || '19:00').split(':').map((n) => Number(n) || 0);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (end <= start) return minutes >= start || minutes < end;
  return minutes >= start && minutes < end;
}

export const SERVICE_OPTIONS = [
  { id: 'service_website', title: 'Website', requirement: 'Website', aliases: ['website'] },
  { id: 'service_app', title: 'Mobile App', requirement: 'Mobile App', aliases: ['mobile app', 'app'] },
  { id: 'service_crm', title: 'CRM', requirement: 'CRM', aliases: ['crm'] },
  { id: 'service_marketing', title: 'Marketing', requirement: 'Digital Marketing', aliases: ['digital marketing', 'marketing'] },
];

export function matchService(text, selectionId = '') {
  const id = String(selectionId || '').trim().toLowerCase();
  if (id) {
    const byId = SERVICE_OPTIONS.find((option) => option.id === id);
    if (byId) return byId;
  }
  const value = String(text || '').trim().toLowerCase();
  return SERVICE_OPTIONS.find((option) => option.aliases.includes(value) || option.title.toLowerCase() === value || option.requirement.toLowerCase() === value) || null;
}

export function matchKeyword(text, keywords) {
  const hay = String(text || '').toLowerCase();
  const sorted = [...keywords]
    .filter((k) => k.enabled && k.keyword)
    .sort((a, b) => (b.priority || 0) - (a.priority || 0) || String(b.keyword).length - String(a.keyword).length);
  return sorted.find((k) => hay.includes(String(k.keyword).toLowerCase())) || null;
}
