import { SUPABASE_URL, SUPABASE_KEY } from '../data/config.js';
import { getToken } from './auth.js';
import { loadDeviceCode } from './deviceLock.js';
import { versionCode } from './versionCode.js';

let device = null;
export const getDevice = () => (device ??= loadDeviceCode().then((d) => d.code));

export class OfflineError extends Error {
  constructor() {
    super('offline');
    this.name = 'OfflineError';
  }
}

// قيود الخادم: wait (انتظار) | captcha_required | blocked_version
export class LimitError extends Error {
  constructor(status, data = {}) {
    super(status);
    this.name = 'LimitError';
    this.status = status;
    this.retryAfter = data.retry_after ?? 0;
  }
}

async function send(url, headers, body) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new OfflineError();
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 15000);
  try {
    return await fetch(url, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: abort.signal });
  } catch (e) {
    if (e instanceof TypeError || e.name === 'AbortError') throw new OfflineError();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// دالة عامة بلا أسرار (فحص الإصدار)
export async function rpc(name, params = {}) {
  const res = await send(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {}, params);
  if (!res.ok) throw new Error('server ' + res.status);
  return res.json();
}

// البوابة الوحيدة: Edge Function باسم api. action=catalog لا تحتاج جلسة
export async function call(action, params = {}) {
  const base = { action, ver: versionCode(), ...params };
  const url = `${SUPABASE_URL}/functions/v1/api`;
  if (action === 'catalog') {
    const r = await send(url, {}, base);
    if (!r.ok) throw new Error('server ' + r.status);
    return r.json();
  }
  base.device = await getDevice();
  let res;
  for (let tries = 0; tries < 2; tries += 1) {
    const token = await getToken(tries > 0);
    res = await send(url, { Authorization: `Bearer ${token}` }, base);
    if (res.status !== 401) break;
  }
  if (!res.ok) throw new Error('server ' + res.status);
  const r = await res.json();
  if (r.status === 'wait' || r.status === 'captcha_required' || r.status === 'blocked_version') throw new LimitError(r.status, r);
  return r;
}
