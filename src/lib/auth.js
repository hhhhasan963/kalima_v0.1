import { SUPABASE_URL, SUPABASE_KEY } from '../data/config.js';

// جلسة مجهولة يصدرها الخادم لكل تثبيت. تُخزَّن محلياً وتتجدد تلقائياً. مسح بيانات التطبيق يعطي هوية جديدة (الربط يعتمد على رمز الجهاز).
const KEY = 'alamati-lite.session.v1';
let cache = null;
let inflight = null;

export class AuthError extends Error {
  constructor(code) {
    super(code);
    this.name = 'AuthError';
    this.code = code;
  }
}

const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
};
const save = (s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
};

async function post(path, body) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new AuthError(res.status === 429 ? 'rate_limited' : res.status === 422 ? 'anonymous_disabled' : 'failed');
  const j = await res.json();
  return { access: j.access_token, refresh: j.refresh_token, exp: j.expires_at ? j.expires_at * 1000 : Date.now() + (j.expires_in ?? 3600) * 1000 };
}

// يرجع توكن صالحاً: الحالي، أو بعد تجديده، أو بحساب مجهول جديد. force = إصدار هوية جديدة (بعد رفض الخادم)
export function getToken(force = false) {
  inflight ??= (async () => {
    let s = force ? null : cache ?? load();
    if (s && s.exp - Date.now() > 60000) {
      cache = s;
      return s.access;
    }
    if (s?.refresh) {
      try {
        s = await post('token?grant_type=refresh_token', { refresh_token: s.refresh });
      } catch (e) {
        if (e instanceof TypeError) throw e;
        s = null;
      }
    } else s = null;
    s ??= await post('signup', {});
    cache = s;
    save(s);
    return s.access;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}
