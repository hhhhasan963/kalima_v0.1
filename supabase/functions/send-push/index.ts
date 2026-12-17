// إرسال إشعارات عبر Firebase (FCM HTTP v1). للمعلمين فقط.
// السر المطلوب: FCM_SERVICE_ACCOUNT = محتوى ملف حساب الخدمة (JSON)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));

async function accessToken(sa: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${b64url(sig)}` }),
  });
  if (!res.ok) throw new Error('google auth failed');
  return (await res.json()).access_token as string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
    const { data: auth } = await db.auth.getUser(jwt);
    if (!auth?.user) return reply({ error: 'unauthorized' }, 401);
    const { data: teacher } = await db.from('teachers').select('user_id').eq('user_id', auth.user.id).maybeSingle();
    if (!teacher) return reply({ error: 'forbidden' }, 403);

    const { title, body, userIds } = await req.json();
    if (typeof title !== 'string' || typeof body !== 'string' || !title || !body || title.length > 60 || body.length > 200)
      return reply({ error: 'bad request' }, 400);
    if (userIds !== null && !(Array.isArray(userIds) && userIds.length)) return reply({ error: 'bad request' }, 400);

    const { data: staff } = await db.from('teachers').select('user_id');
    const skip = new Set((staff || []).map((t) => t.user_id));
    const wanted = userIds ? new Set(userIds) : null;
    const tokens: string[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from('push_tokens').select('token,user_id').order('token').range(from, from + 999);
      if (error) throw error;
      data.forEach((r) => {
        if (wanted ? wanted.has(r.user_id) : !skip.has(r.user_id)) tokens.push(r.token);
      });
      if (data.length < 1000) break;
    }
    if (!tokens.length) return reply({ sent: 0, total: 0 });

    const sa = JSON.parse(Deno.env.get('FCM_SERVICE_ACCOUNT')!);
    const bearer = await accessToken(sa);
    let sent = 0;
    for (let i = 0; i < tokens.length; i += 50) {
      await Promise.all(
        tokens.slice(i, i + 50).map(async (token) => {
          const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: { token, notification: { title, body }, android: { priority: 'high' } } }),
          });
          if (res.ok) sent++;
          else if (res.status === 404) await db.from('push_tokens').delete().eq('token', token); // تطبيق محذوف
        })
      );
    }
    return reply({ sent, total: tokens.length });
  } catch (e) {
    console.error(e);
    return reply({ error: 'server error' }, 500);
  }
});
