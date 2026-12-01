import api from '../../../services/api';

const q = (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  });
  const s = search.toString();
  return s ? `?${s}` : '';
};

export const githubApi = {
  access: () => api.get('/github/access').then((r) => r.data),
  executive: (params) => api.get(`/github/executive${q(params)}`).then((r) => r.data),
  team: (params) => api.get(`/github/team${q(params)}`).then((r) => r.data),
  people: () => api.get('/github/people').then((r) => r.data),
  person: (login) => api.get(`/github/people/${encodeURIComponent(login)}`).then((r) => r.data),
  repositories: () => api.get('/github/repositories').then((r) => r.data),
  summary: (params) => api.get(`/github/summary${q(params)}`).then((r) => r.data),
  productivity: (params) => api.get(`/github/productivity${q(params)}`).then((r) => r.data),
  timeline: (params) => api.get(`/github/timeline${q(params)}`).then((r) => r.data),
  projects: (params) => api.get(`/github/projects${q(params)}`).then((r) => r.data),
  notices: (params) => api.get(`/github/notices${q(params)}`).then((r) => r.data),
  readNotice: (id) => api.patch(`/github/notices/${id}/read`).then((r) => r.data),
  briefing: () => api.get('/github/briefing').then((r) => r.data),
  scorecards: (month) => api.get(`/github/scorecards${month ? `?month=${month}` : ''}`).then((r) => r.data),
  projectHealth: () => api.get('/github/project-health').then((r) => r.data),
  feed: (params) => api.get(`/github/feed${q(params)}`).then((r) => r.data),
  record: (name) => api.get(`/github/record?name=${encodeURIComponent(name)}`).then((r) => r.data),
  search: (params) => api.get(`/github/search${q(params)}`).then((r) => r.data),
  detail: (id) => api.get(`/github/activity/${id}`).then((r) => r.data),
  reportUrl: (kind, params) => `/github/reports/${kind}${q(params)}`,
  downloadReport: (kind, params) =>
    api.get(`/github/reports/${kind}${q(params)}`, { responseType: 'blob' }).then((r) => r.data),
  settings: () => api.get('/github/settings').then((r) => r.data),
  saveSettings: (body) => api.put('/github/settings', body).then((r) => r.data),
  test: () => api.post('/github/settings/test').then((r) => r.data),
  orgs: () => api.get('/github/remote/orgs').then((r) => r.data),
  remoteRepos: () => api.get('/github/remote/repos').then((r) => r.data),
  sync: () => api.post('/github/sync').then((r) => r.data),
  syncLogs: () => api.get('/github/sync-logs').then((r) => r.data),
};
