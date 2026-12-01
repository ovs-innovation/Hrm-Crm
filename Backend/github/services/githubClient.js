import crypto from 'crypto';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(token, path, { method = 'GET', query, body, accept } = {}, attempt = 0) {
  const url = new URL(path.startsWith('http') ? path : `https://api.github.com${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
  }
  const headers = {
    Accept: accept || 'application/vnd.github+json',
    'User-Agent': 'Vastora-Engineering',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (attempt < 3) {
      await sleep(400 * 2 ** attempt);
      return request(token, path, { method, query, body, accept }, attempt + 1);
    }
    throw new Error(`GitHub network error: ${err.message}`);
  }
  if (res.status === 429 || res.status >= 500) {
    if (attempt < 3) {
      const wait = Number(res.headers.get('retry-after') || 0) * 1000 || 500 * 2 ** attempt;
      await sleep(wait);
      return request(token, path, { method, query, body, accept }, attempt + 1);
    }
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  const remaining = Number(res.headers.get('x-ratelimit-remaining'));
  const reset = Number(res.headers.get('x-ratelimit-reset'));
  if (Number.isFinite(remaining) && remaining < 2 && Number.isFinite(reset)) {
    const wait = Math.min(20000, Math.max(0, reset * 1000 - Date.now()));
    if (wait) await sleep(wait);
  }
  if (!res.ok) {
    const msg = data?.message || res.statusText || 'GitHub request failed';
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return { data, headers: res.headers };
}

export async function gh(token, path, opts) {
  const { data } = await request(token, path, opts);
  return data;
}

export async function ghPages(token, path, query = {}, { maxPages = 10 } = {}) {
  const all = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const data = await gh(token, path, { query: { per_page: 100, ...query, page } });
    if (!Array.isArray(data) || data.length === 0) break;
    all.push(...data);
    if (data.length < 100) break;
  }
  return all;
}

function b64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export async function installationToken({ appId, privateKey, installationId }) {
  const jwt = (() => {
    const now = Math.floor(Date.now() / 1000);
    const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = b64url(JSON.stringify({ iat: now - 60, exp: now + 540, iss: String(appId) }));
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${header}.${payload}`);
    const sig = signer
      .sign(privateKey)
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    return `${header}.${payload}.${sig}`;
  })();
  const data = await gh(`Bearer ${jwt}`, `/app/installations/${installationId}/access_tokens`, {
    method: 'POST',
    accept: 'application/vnd.github+json',
  });
  if (!data?.token) throw new Error('GitHub App did not return an installation token');
  return data.token;
}

export async function resolveToken(settings, decrypt) {
  if (settings.authMode === 'app') {
    const privateKey = decrypt(settings.privateKeyEnc);
    if (!settings.appId || !settings.installationId || !privateKey) {
      throw new Error('GitHub App is missing an App ID, installation, or private key');
    }
    return installationToken({
      appId: settings.appId,
      privateKey,
      installationId: settings.installationId,
    });
  }
  const token = decrypt(settings.tokenEnc);
  if (!token) throw new Error('Connect a GitHub token before syncing');
  return token;
}
